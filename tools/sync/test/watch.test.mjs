import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runBackfill } from '../backfill.mjs';
import { runWatch, runWatchOnce } from '../watch.mjs';
import { readState } from '../store.mjs';
import { startFakeLeetCode } from './support/fake-leetcode.mjs';
import {
  clientFor, finalDetail, listItem, makeDetails, makeSubmissions, noSleep, PENDING_DETAIL, QUESTION, tmpData,
} from './support/common.mjs';

const questions = { 'two-sum': QUESTION };

async function backfilled(n) {
  const submissions = makeSubmissions(n);
  const details = makeDetails(n);
  const fake = await startFakeLeetCode({ submissions, details, questions });
  const data = tmpData();
  await runBackfill({ client: clientFor(fake), dataDir: data, sleep: noSleep });
  return { fake, data, submissions, details };
}

const events = (data) => readFileSync(join(data, 'events.log'), 'utf8');

test('watch refuses to run before the backfill is complete', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(2), details: makeDetails(2), questions });
  try {
    await assert.rejects(runWatchOnce({ client: clientFor(fake), dataDir: tmpData(), sleep: noSleep }), /finished backfill/);
  } finally {
    await fake.close();
  }
});

test('a new final submission produces exactly one SUBMISSION event', async () => {
  const { fake, data, submissions, details } = await backfilled(2);
  try {
    submissions.unshift(listItem('3'));
    details['3'] = [finalDetail('3')];
    const saved = await runWatchOnce({ client: clientFor(fake), dataDir: data, sleep: noSleep });
    assert.deepEqual(saved.map((s) => s.id), ['3']);
    const lines = events(data).split('\n').filter((l) => l.includes('\tSUBMISSION\t'));
    assert.equal(lines.length, 1);
    assert.match(lines[0], /\tSUBMISSION\t3\ttwo-sum\tAccepted$/);
  } finally {
    await fake.close();
  }
});

test('a pending submission is kept and emitted only once it is final', async () => {
  const { fake, data, submissions, details } = await backfilled(2);
  try {
    submissions.unshift(listItem('3'));
    details['3'] = [PENDING_DETAIL, finalDetail('3')];
    const client = clientFor(fake);

    assert.deepEqual(await runWatchOnce({ client, dataDir: data, sleep: noSleep }), []);
    assert.deepEqual(readState(data).pending, [{ id: '3', titleSlug: 'two-sum' }]);
    assert.doesNotMatch(events(data), /SUBMISSION/);

    const saved = await runWatchOnce({ client, dataDir: data, sleep: noSleep });
    assert.deepEqual(saved.map((s) => s.id), ['3']);
    assert.equal((events(data).match(/\tSUBMISSION\t/g) ?? []).length, 1);
    assert.deepEqual(readState(data).pending, []);
  } finally {
    await fake.close();
  }
});

test('the poll interval is 90 s plus up to 20% jitter', async () => {
  const { fake, data } = await backfilled(2);
  try {
    const randoms = [0, 0.999];
    const sleeps = [];
    await runWatch({
      client: clientFor(fake),
      dataDir: data,
      sleep: async (ms) => sleeps.push(ms),
      random: () => randoms.shift(),
      maxPolls: 2,
    });
    assert.deepEqual(sleeps, [90000, 107982]);
  } finally {
    await fake.close();
  }
});

test('an expired cookie stops the watch loop with auth_expired', async () => {
  const { fake, data } = await backfilled(2);
  try {
    const stale = clientFor(fake, { LEETCODE_SESSION: 'stale', CSRFTOKEN: 'x' });
    const outcome = await runWatch({ client: stale, dataDir: data, sleep: noSleep, maxPolls: 3 });
    assert.equal(outcome, 'auth_expired');
    assert.equal(readState(data).status, 'auth_expired');
  } finally {
    await fake.close();
  }
});
