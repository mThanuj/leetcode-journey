import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runBackfill } from '../backfill.mjs';
import { dedupeById, ingestItems } from '../ingest.mjs';
import { runWatchOnce } from '../watch.mjs';
import { defaultState, readState, writeState } from '../store.mjs';
import {
  finalDetail, listItem, makeDetails, makeSubmissions, noSleep, PENDING_DETAIL, QUESTION, tmpData,
} from './support/common.mjs';

// A submission still being judged, as saved live on 2026-12-31 (id 2228814467, caught 1.2 s after
// it was submitted): numeric statusCode 16, null runtime and memory, and an empty verdict in the list.
const INFLIGHT_DETAIL = {
  code: 'class Solution { /* in flight */ }',
  lang: { name: 'java' },
  runtime: null,
  runtimeDisplay: 'N/A',
  runtimePercentile: null,
  memory: null,
  memoryDisplay: 'N/A',
  memoryPercentile: null,
  statusCode: 16,
  runtimeError: null,
  compileError: null,
  lastTestcase: null,
  codeOutput: null,
  expectedOutput: null,
  totalCorrect: null,
  totalTestcases: 0,
};

// In-process stand-in for the HTTP client (the sandbox blocks the fake HTTP server).
// `state.list` and `state.details` are read on every call, so a test can change them between polls.
// A details value is either one body or an array of bodies returned in order (the last one repeats).
function fakeClient(state) {
  const calls = { detail: [] };
  const served = {};
  return {
    calls,
    async request(_path, { body } = {}) {
      const { query, variables = {} } = body;
      if (query.includes('submissionList')) {
        const { offset = 0, limit = 20 } = variables;
        const submissions = state.list.slice(offset, offset + limit);
        return { data: { submissionList: { hasNext: offset + limit < state.list.length, submissions } } };
      }
      if (query.includes('submissionDetails(')) {
        const id = String(variables.submissionId);
        calls.detail.push(id);
        const value = state.details[id];
        const seq = Array.isArray(value) ? value : [value];
        const n = served[id] ?? 0;
        served[id] = n + 1;
        return { data: { submissionDetails: seq[Math.min(n, seq.length - 1)] } };
      }
      if (query.includes('question(')) return { data: { question: QUESTION } };
      throw new Error(`unexpected query: ${query.slice(0, 40)}`);
    },
  };
}

// listSubmissions adds lang (null when the list has none), so a list entry as stored looks like this.
const asListed = (item) => ({ ...item, lang: null });
const events = (data) => (existsSync(join(data, 'events.log')) ? readFileSync(join(data, 'events.log'), 'utf8') : '');
const savedJson = (data, id) => JSON.parse(readFileSync(join(data, 'submissions', `${id}.json`), 'utf8'));
const seen = (data, id) => existsSync(join(data, 'submissions', `${id}.json`));
const submissionLines = (data) => events(data).split('\n').filter((l) => l.includes('\tSUBMISSION\t'));

test('a list entry with an empty verdict is not final, even if detail has a numeric statusCode', async () => {
  const data = tmpData();
  const client = fakeClient({ list: [], details: { 3: INFLIGHT_DETAIL } });
  const item = { ...listItem('3'), statusDisplay: '' };

  const { saved, pending } = await ingestItems({ client, dataDir: data, items: [item] });

  assert.deepEqual(saved, []);
  assert.deepEqual(pending, [item]);
  assert.equal(seen(data, '3'), false);
  assert.deepEqual(client.calls.detail, []);
});

test('a fresh list entry overrides the stale pending stub for the same id', () => {
  const stub = { id: '3', titleSlug: 'two-sum' };
  const fresh = listItem('3');
  assert.deepEqual(dedupeById([stub, fresh]), [fresh]);
});

test('dedupeById keeps one entry per id, in first-seen order', () => {
  const out = dedupeById([listItem('1'), listItem('2'), { id: '1', titleSlug: 'two-sum', statusDisplay: 'Wrong Answer' }]);
  assert.deepEqual(out.map((s) => s.id), ['1', '2']);
  assert.equal(out[0].statusDisplay, 'Wrong Answer');
});

test('an in-flight submission is recorded once, with its verdict, after it is judged', async () => {
  const data = tmpData();
  writeState(data, { ...defaultState(), backfill: { complete: true, cursor: 0 } });
  const state = { list: [{ ...listItem('3'), statusDisplay: '' }], details: { 3: INFLIGHT_DETAIL } };
  const client = fakeClient(state);

  // Poll 1: the list shows no verdict yet. Nothing is saved, the id stays pending, no event.
  assert.deepEqual(await runWatchOnce({ client, dataDir: data, sleep: noSleep }), []);
  assert.deepEqual(readState(data).pending, [asListed(state.list[0])]);
  assert.equal(seen(data, '3'), false);
  assert.doesNotMatch(events(data), /SUBMISSION/);

  // Poll 2: judging finished. The record keeps the verdict from the fresh list entry.
  state.list = [listItem('3')];
  state.details = { 3: finalDetail('3') };
  const saved = await runWatchOnce({ client, dataDir: data, sleep: noSleep });

  assert.deepEqual(saved.map((s) => s.id), ['3']);
  assert.equal(savedJson(data, '3').statusDisplay, 'Accepted');
  assert.equal(savedJson(data, '3').statusCode, 10);
  const lines = submissionLines(data);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /\t3\ttwo-sum\tAccepted$/);
  assert.deepEqual(readState(data).pending, []);
});

test('backfill never saves a submission that was in flight, however many pages later it is retried', async () => {
  const data = tmpData();
  const list = makeSubmissions(25); // newest first: 25 is on page one, 1-5 on page two
  list[0] = { ...list[0], statusDisplay: '' };
  const client = fakeClient({ list, details: { ...makeDetails(25), 25: INFLIGHT_DETAIL } });

  await runBackfill({ client, dataDir: data, sleep: noSleep });

  const state = readState(data);
  assert.equal(state.backfill.complete, true);
  assert.equal(seen(data, '25'), false);
  assert.equal(seen(data, '24'), true);
  assert.equal(seen(data, '1'), true);
  assert.deepEqual(state.pending, [asListed(list[0])]);
  assert.equal(client.calls.detail.includes('25'), false);
});

test('backfill keeps the list verdict of a submission whose detail was not ready on the first try', async () => {
  const data = tmpData();
  const list = makeSubmissions(25);
  const client = fakeClient({ list, details: { ...makeDetails(25), 25: [PENDING_DETAIL, finalDetail('25')] } });

  await runBackfill({ client, dataDir: data, sleep: noSleep });

  assert.equal(seen(data, '25'), true);
  assert.equal(savedJson(data, '25').statusDisplay, 'Accepted');
  assert.equal(savedJson(data, '25').timestamp, list[0].timestamp);
  assert.deepEqual(readState(data).pending, []);
});

test('a submission in flight during backfill is recorded, with its verdict, by the first watch poll', async () => {
  const data = tmpData();
  const list = makeSubmissions(25);
  list[0] = { ...list[0], statusDisplay: '' };
  const state = { list, details: { ...makeDetails(25), 25: INFLIGHT_DETAIL } };
  const client = fakeClient(state);
  await runBackfill({ client, dataDir: data, sleep: noSleep });
  assert.equal(seen(data, '25'), false);

  state.list = makeSubmissions(25); // judging finished: 25 now shows Accepted
  state.details = { ...makeDetails(25), 25: finalDetail('25') };
  const saved = await runWatchOnce({ client, dataDir: data, sleep: noSleep });

  assert.deepEqual(saved.map((s) => s.id), ['25']);
  assert.equal(savedJson(data, '25').statusDisplay, 'Accepted');
  const lines = submissionLines(data);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /\t25\ttwo-sum\tAccepted$/);
  assert.deepEqual(readState(data).pending, []);
});
