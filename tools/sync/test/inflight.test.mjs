import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dedupeById, ingestItems } from '../ingest.mjs';
import { runWatchOnce } from '../watch.mjs';
import { defaultState, readState, writeState } from '../store.mjs';
import { finalDetail, listItem, noSleep, QUESTION, tmpData } from './support/common.mjs';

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
// `state.list` is read on every call, so a test can change what the list reports between polls.
function fakeClient(state) {
  const calls = { detail: [] };
  return {
    calls,
    async request(_path, { body } = {}) {
      const { query, variables } = body;
      if (query.includes('submissionList')) {
        return { data: { submissionList: { hasNext: false, submissions: state.list } } };
      }
      if (query.includes('submissionDetails(')) {
        const id = String(variables.submissionId);
        calls.detail.push(id);
        return { data: { submissionDetails: state.details[id] } };
      }
      if (query.includes('question(')) return { data: { question: QUESTION } };
      throw new Error(`unexpected query: ${query.slice(0, 40)}`);
    },
  };
}

const events = (data) => (existsSync(join(data, 'events.log')) ? readFileSync(join(data, 'events.log'), 'utf8') : '');
const savedJson = (data, id) => JSON.parse(readFileSync(join(data, 'submissions', `${id}.json`), 'utf8'));
const seen = (data, id) => existsSync(join(data, 'submissions', `${id}.json`));

test('a list entry with an empty verdict is not final, even if detail has a numeric statusCode', async () => {
  const data = tmpData();
  const client = fakeClient({ details: { 3: INFLIGHT_DETAIL } });
  const item = { ...listItem('3'), statusDisplay: '' };

  const { saved, pending } = await ingestItems({ client, dataDir: data, items: [item] });

  assert.deepEqual(saved, []);
  assert.deepEqual(pending, [{ id: '3', titleSlug: 'two-sum' }]);
  assert.equal(seen(data, '3'), false);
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
  assert.deepEqual(readState(data).pending, [{ id: '3', titleSlug: 'two-sum' }]);
  assert.equal(seen(data, '3'), false);
  assert.doesNotMatch(events(data), /SUBMISSION/);

  // Poll 2: judging finished. The record keeps the verdict from the fresh list entry.
  state.list = [listItem('3')];
  state.details = { 3: finalDetail('3') };
  const saved = await runWatchOnce({ client, dataDir: data, sleep: noSleep });

  assert.deepEqual(saved.map((s) => s.id), ['3']);
  assert.equal(savedJson(data, '3').statusDisplay, 'Accepted');
  assert.equal(savedJson(data, '3').statusCode, 10);
  const lines = events(data).split('\n').filter((l) => l.includes('\tSUBMISSION\t'));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /\t3\ttwo-sum\tAccepted$/);
  assert.deepEqual(readState(data).pending, []);
});
