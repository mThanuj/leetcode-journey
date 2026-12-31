import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readAlerts } from '../lib/alerts.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

const LOG = [
  '2026-12-31T10:00:00.000Z\tSUBMISSION\t1\ttwo-sum\tAccepted',
  '2026-12-31T11:00:00.000Z\tBRAIN_ERROR\t-\t-\tbrain rebuild failed: disk full',
  '2026-12-29T11:00:00.000Z\tAUTH_EXPIRED\t-\t-\told',
  '',
].join('\n');

test('readAlerts returns recent alert events only, newest first', () => {
  const { root, put } = makeJourney();
  put('data/events.log', LOG);
  const now = Date.parse('2026-12-31T12:00:00.000Z');
  assert.deepEqual(readAlerts(root, now), {
    ok: true,
    alerts: [{ at: '2026-12-31T11:00:00.000Z', type: 'BRAIN_ERROR', detail: 'brain rebuild failed: disk full' }],
  });
});

test('readAlerts keeps at most the limit, newest first', () => {
  const { root, put } = makeJourney();
  const lines = [1, 2, 3].map((n) => `2026-12-31T0${n}:00:00.000Z\tPOLL_ERROR\t-\t-\te${n}`);
  put('data/events.log', lines.join('\n'));
  const now = Date.parse('2026-12-31T12:00:00.000Z');
  assert.deepEqual(readAlerts(root, now, 86400000, 2).alerts.map((a) => a.detail), ['e3', 'e2']);
});

test('readAlerts reports a missing log as not ok', () => {
  const { root } = makeJourney();
  assert.deepEqual(readAlerts(root), { ok: false, reason: 'file not found' });
});
