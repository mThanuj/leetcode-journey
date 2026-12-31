import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localDate, readOverview } from '../lib/overview.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

test('readOverview combines every panel, and one failing panel does not break the others', () => {
  const { root, put } = makeJourney();
  put('data/state.json', { status: 'ok', backfill: { complete: true }, pending: [], lastPollAt: '2026-12-31T11:59:30.000Z', lastError: null });
  put('JOURNEY.md', '## 2026-12-31: A\n\n**Outcome:** x.\n');
  const o = readOverview(root, Date.parse('2026-12-31T12:00:00.000Z'));
  assert.equal(o.generatedAt, '2026-12-31T12:00:00.000Z');
  assert.match(o.today, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(o.status.ok, true);
  assert.equal(o.status.lastPollAgeSec, 30);
  assert.equal(o.journey.ok, true);
  assert.equal(o.progress.ok, false); // progress.json not written
  assert.equal(o.recent.ok, false); // no submissions folder
  assert.equal(o.alerts.ok, false); // no events log
});

test('localDate formats the local calendar date', () => {
  assert.equal(localDate(new Date(2026, 11, 31, 23, 59).getTime()), '2026-12-31');
  assert.equal(localDate(new Date(2027, 0, 3, 0, 5).getTime()), '2027-01-03');
});
