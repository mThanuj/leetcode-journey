import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runBackfill } from '../backfill.mjs';
import { readState, registerSecret, writeState } from '../store.mjs';
import { startFakeLeetCode } from './support/fake-leetcode.mjs';
import {
  clientFor, countJson, finalDetail, makeDetails, makeSubmissions, noSleep, PENDING_DETAIL, QUESTION, readAll, tmpData,
} from './support/common.mjs';

const questions = { 'two-sum': QUESTION };

test('backfill pages to the end and saves every final submission', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(45), details: makeDetails(45), questions });
  const data = tmpData();
  try {
    const state = await runBackfill({ client: clientFor(fake), dataDir: data, sleep: noSleep });
    assert.equal(state.backfill.complete, true);
    assert.equal(countJson(join(data, 'submissions')), 45);
    assert.equal(existsSync(join(data, 'problems', 'two-sum.json')), true);
    const log = readFileSync(join(data, 'events.log'), 'utf8');
    assert.match(log, /BACKFILL_DONE/);
    assert.doesNotMatch(log, /SUBMISSION/);
  } finally {
    await fake.close();
  }
});

test('running a full pass again creates no duplicates and refetches nothing', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(45), details: makeDetails(45), questions });
  const data = tmpData();
  try {
    const client = clientFor(fake);
    await runBackfill({ client, dataDir: data, sleep: noSleep });
    const detailsBefore = fake.detailRequests();
    const s = readState(data);
    writeState(data, { ...s, backfill: { complete: false, cursor: 0 } });
    await runBackfill({ client, dataDir: data, sleep: noSleep });
    assert.equal(fake.detailRequests(), detailsBefore);
    assert.equal(countJson(join(data, 'submissions')), 45);
  } finally {
    await fake.close();
  }
});

test('a mid-run crash resumes from the saved cursor without refetching page one', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(45), details: makeDetails(45), questions });
  const data = tmpData();
  try {
    const real = clientFor(fake);
    let listCalls = 0;
    const crashing = {
      request: async (path, opts) => {
        if (path === '/graphql' && opts?.body?.query.includes('submissionList')) {
          listCalls += 1;
          if (listCalls === 2) throw new Error('simulated crash');
        }
        return real.request(path, opts);
      },
    };
    await assert.rejects(runBackfill({ client: crashing, dataDir: data, sleep: noSleep }), /simulated crash/);
    assert.equal(readState(data).backfill.cursor, 20);

    const state = await runBackfill({ client: real, dataDir: data, sleep: noSleep });
    assert.equal(state.backfill.complete, true);
    assert.equal(countJson(join(data, 'submissions')), 45);
    assert.equal(fake.detailRequests(), 45);
  } finally {
    await fake.close();
  }
});

test('a 429 is retried with backoff, then the run succeeds', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(3), details: makeDetails(3), questions });
  const data = tmpData();
  try {
    fake.failNext.push(429, 429);
    const sleeps = [];
    await runBackfill({ client: clientFor(fake), dataDir: data, sleep: async (ms) => sleeps.push(ms) });
    assert.deepEqual(sleeps, [90000, 180000]);
    assert.equal(countJson(join(data, 'submissions')), 3);
  } finally {
    await fake.close();
  }
});

test('an expired cookie stops the run and records AUTH_EXPIRED', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(3), details: makeDetails(3), questions });
  const data = tmpData();
  try {
    const stale = clientFor(fake, { LEETCODE_SESSION: 'stale', CSRFTOKEN: 'x' });
    await assert.rejects(runBackfill({ client: stale, dataDir: data, sleep: noSleep }), (e) => e.kind === 'auth');
    assert.equal(readState(data).status, 'auth_expired');
    assert.match(readFileSync(join(data, 'events.log'), 'utf8'), /AUTH_EXPIRED/);
  } finally {
    await fake.close();
  }
});

test('a malformed list is a shape error: raw saved, SHAPE_ERROR, nothing written', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(3), details: makeDetails(3), questions, brokenList: true });
  const data = tmpData();
  try {
    await assert.rejects(runBackfill({ client: clientFor(fake), dataDir: data, sleep: noSleep }), (e) => e.kind === 'shape');
    assert.match(readFileSync(join(data, 'events.log'), 'utf8'), /SHAPE_ERROR/);
    assert.equal(countJson(join(data, 'errors')), 1);
    assert.equal(countJson(join(data, 'submissions')), 0);
  } finally {
    await fake.close();
  }
});

test('a pending submission is retried on the next page until it is final', async () => {
  const details = { ...makeDetails(25), 25: [PENDING_DETAIL, finalDetail(25)] };
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(25), details, questions });
  const data = tmpData();
  try {
    await runBackfill({ client: clientFor(fake), dataDir: data, sleep: noSleep });
    assert.equal(existsSync(join(data, 'submissions', '25.json')), true);
    assert.deepEqual(readState(data).pending, []);
  } finally {
    await fake.close();
  }
});

test('cookie values never appear in data, state, or error dumps', async () => {
  const secret = 'SECRET-COOKIE-VALUE';
  registerSecret(secret); // the CLI does this at startup; the test does it explicitly
  const fake = await startFakeLeetCode({
    submissions: makeSubmissions(3),
    details: makeDetails(3),
    questions,
    validSession: secret,
    brokenList: true, // forces a SHAPE_ERROR, which writes an errors/ dump
  });
  const data = tmpData();
  try {
    const client = clientFor(fake, { LEETCODE_SESSION: secret, CSRFTOKEN: 'csrf-test' });
    await assert.rejects(runBackfill({ client, dataDir: data, sleep: noSleep }), (e) => e.kind === 'shape');
    assert.equal(countJson(join(data, 'errors')), 1); // the dump exists, so the check below is meaningful
    assert.doesNotMatch(readAll(data), new RegExp(secret));
  } finally {
    await fake.close();
  }
});
