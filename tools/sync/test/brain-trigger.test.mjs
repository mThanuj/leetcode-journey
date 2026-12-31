import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildBrain } from '../brain/build-brain.mjs';
import { LeetCodeError } from '../client.mjs';
import { ingestItems } from '../ingest.mjs';
import { runWatch, runWatchOnce } from '../watch.mjs';
import { defaultState, readState, writeState } from '../store.mjs';
import { fakeClient } from './support/inprocess-client.mjs';
import { finalDetail, listItem, noSleep, tmpData } from './support/common.mjs';

const watching = (data) => writeState(data, { ...defaultState(), backfill: { complete: true, cursor: 0 } });
const events = (data) => (existsSync(join(data, 'events.log')) ? readFileSync(join(data, 'events.log'), 'utf8') : '');

test('ingestItems reports each problem it saves for the first time through onNewProblem', async () => {
  const data = tmpData();
  const client = fakeClient({ list: [], details: { 1: finalDetail('1'), 2: finalDetail('2') } });
  const slugs = [];
  const onNewProblem = (slug) => slugs.push(slug);

  await ingestItems({ client, dataDir: data, items: [listItem('1')], onNewProblem });
  assert.deepEqual(slugs, ['two-sum']);

  await ingestItems({ client, dataDir: data, items: [listItem('2')], onNewProblem });
  assert.deepEqual(slugs, ['two-sum']); // the problem already exists
});

test('a rate limit part-way through a poll does not lose the new-problem signal', async () => {
  const data = tmpData();
  watching(data);
  const state = { list: [listItem('5'), listItem('4')], details: { 5: finalDetail('5'), 4: finalDetail('4') } };
  const base = fakeClient(state);
  let limited = false;
  const client = {
    async request(path, opts) {
      if (!limited && opts.body.query.includes('submissionDetails(') && opts.body.variables.submissionId === 4) {
        limited = true;
        throw new LeetCodeError('rate_limit', 'HTTP 429');
      }
      return base.request(path, opts);
    },
  };
  const calls = [];

  // Submission 5 is saved first (and its problem with it). The 429 on 4 re-runs the whole ingest, which
  // skips 5 as already seen, so only an accumulator that outlives the retry still knows about the problem.
  const saved = await runWatchOnce({ client, dataDir: data, sleep: noSleep, onNewProblems: (s) => calls.push(s) });

  assert.equal(limited, true);
  assert.deepEqual(saved.map((s) => s.id), ['4']);
  assert.deepEqual(calls, [['two-sum']]);
});

test('watch calls onNewProblems when it syncs a problem for the first time, and only then', async () => {
  const data = tmpData();
  watching(data);
  const state = { list: [listItem('3')], details: { 3: finalDetail('3'), 4: finalDetail('4') } };
  const client = fakeClient(state);
  const calls = [];
  const onNewProblems = (slugs) => calls.push(slugs);

  await runWatchOnce({ client, dataDir: data, sleep: noSleep, onNewProblems });
  assert.deepEqual(calls, [['two-sum']]);

  state.list = [listItem('4'), listItem('3')]; // a second submission to the same problem
  await runWatchOnce({ client, dataDir: data, sleep: noSleep, onNewProblems });
  await runWatchOnce({ client, dataDir: data, sleep: noSleep, onNewProblems }); // and a poll with nothing new
  assert.deepEqual(calls, [['two-sum']]);
});

test('a failing brain rebuild is recorded and does not fail the poll', async () => {
  const data = tmpData();
  watching(data);
  const client = fakeClient({ list: [listItem('3')], details: { 3: finalDetail('3') } });
  const onNewProblems = () => {
    throw new Error('disk full');
  };

  const saved = await runWatchOnce({ client, dataDir: data, sleep: noSleep, onNewProblems });

  assert.deepEqual(saved.map((s) => s.id), ['3']);
  const state = readState(data);
  assert.equal(state.status, 'ok');
  assert.equal(state.lastError, null);
  assert.notEqual(state.lastPollAt, null);
  assert.match(events(data), /\tBRAIN_ERROR\t-\t-\tbrain rebuild failed: disk full\n/);
  assert.match(events(data), /\tSUBMISSION\t3\ttwo-sum\tAccepted\n/);
});

test('with the real builder, the first sync of a problem writes brain/', async () => {
  const data = tmpData();
  const root = dirname(data);
  watching(data);
  const client = fakeClient({ list: [listItem('3')], details: { 3: finalDetail('3') } });

  await runWatchOnce({
    client,
    dataDir: data,
    sleep: noSleep,
    onNewProblems: () => buildBrain({ journeyRoot: root, dataDir: data }),
  });

  const graph = JSON.parse(readFileSync(join(root, 'brain', 'graph.json'), 'utf8'));
  assert.ok(graph.nodes.some((n) => n.id === 'problem:two-sum'));
  assert.equal(existsSync(join(root, 'brain', 'patterns', 'array.md')), true);
});

test('runWatch passes onNewProblems through to its polls', async () => {
  const data = tmpData();
  watching(data);
  const client = fakeClient({ list: [listItem('3')], details: { 3: finalDetail('3') } });
  const calls = [];

  await runWatch({
    client,
    dataDir: data,
    sleep: noSleep,
    random: () => 0,
    maxPolls: 1,
    onNewProblems: (slugs) => calls.push(slugs),
  });

  assert.deepEqual(calls, [['two-sum']]);
});
