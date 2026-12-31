import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readStatus } from '../lib/status.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

const STATE = {
  status: 'ok',
  backfill: { complete: true, cursor: 0 },
  pending: [{ id: '1' }],
  lastPollAt: '2026-12-31T10:00:00.000Z',
  lastError: null,
};

test('readStatus summarises state.json', () => {
  const { root, put } = makeJourney();
  put('data/state.json', STATE);
  const now = Date.parse('2026-12-31T10:00:31.000Z');
  assert.deepEqual(readStatus(root, now), {
    ok: true,
    status: 'ok',
    backfillComplete: true,
    lastPollAt: '2026-12-31T10:00:00.000Z',
    lastPollAgeSec: 31,
    lastErrorKind: null,
    pending: 1,
  });
});

test('readStatus reports the last error kind and a null age before the first poll', () => {
  const { root, put } = makeJourney();
  put('data/state.json', { ...STATE, lastPollAt: null, lastError: { kind: 'network' } });
  const s = readStatus(root, Date.now());
  assert.equal(s.lastErrorKind, 'network');
  assert.equal(s.lastPollAgeSec, null);
});

test('readStatus reports a missing state.json as not ok', () => {
  const { root } = makeJourney();
  assert.deepEqual(readStatus(root), { ok: false, reason: 'file not found' });
});
