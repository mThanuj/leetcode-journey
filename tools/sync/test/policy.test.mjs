import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LeetCodeError } from '../client.mjs';
import { backoffMs, makeRetryHandler, recordFailure, withRetry } from '../policy.mjs';
import { defaultState } from '../store.mjs';

const tmpData = () => join(mkdtempSync(join(tmpdir(), 'lcj-policy-')), 'data');

test('backoff doubles from 90 s and caps at 15 min', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(backoffMs), [90000, 180000, 360000, 720000, 900000, 900000]);
});

test('withRetry retries rate limits with backoff, then returns the result', async () => {
  let calls = 0;
  const sleeps = [];
  const result = await withRetry(
    async () => {
      calls += 1;
      if (calls <= 2) throw new LeetCodeError('rate_limit', 'HTTP 429');
      return 'ok';
    },
    { sleep: async (ms) => sleeps.push(ms) },
  );
  assert.equal(result, 'ok');
  assert.deepEqual(sleeps, [90000, 180000]);
});

test('withRetry rethrows auth errors at once, without sleeping', async () => {
  const sleeps = [];
  await assert.rejects(
    withRetry(async () => {
      throw new LeetCodeError('auth', 'HTTP 401');
    }, { sleep: async (ms) => sleeps.push(ms) }),
    (e) => e.kind === 'auth',
  );
  assert.deepEqual(sleeps, []);
});

test('POLL_ERROR is emitted on the fifth consecutive failure only', () => {
  const data = tmpData();
  const state = defaultState();
  const onRetry = makeRetryHandler(data, state);
  for (let failures = 1; failures <= 5; failures += 1) {
    onRetry({ kind: 'rate_limit', failures, waitMs: backoffMs(failures), message: 'HTTP 429 on /graphql' });
  }
  const log = readFileSync(join(data, 'events.log'), 'utf8');
  assert.equal((log.match(/POLL_ERROR/g) ?? []).length, 1);
});

test('an expired cookie sets status auth_expired and emits AUTH_EXPIRED', () => {
  const data = tmpData();
  const state = defaultState();
  recordFailure(data, state, new LeetCodeError('auth', 'HTTP 401 on /graphql'));
  assert.equal(state.status, 'auth_expired');
  assert.match(readFileSync(join(data, 'events.log'), 'utf8'), /AUTH_EXPIRED/);
});

test('a shape error saves the raw response and emits SHAPE_ERROR', () => {
  const data = tmpData();
  const state = defaultState();
  recordFailure(data, state, new LeetCodeError('shape', 'submissionList: missing hasNext', { raw: { data: {} } }));
  assert.equal(readdirSync(join(data, 'errors')).length, 1);
  assert.match(readFileSync(join(data, 'events.log'), 'utf8'), /SHAPE_ERROR/);
});
