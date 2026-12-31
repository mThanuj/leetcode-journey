import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseJourney, readJourney } from '../lib/journey.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

const SAMPLE = [
  '# LeetCode journey',
  '',
  'Chronological log.',
  '',
  '## 2026-12-31: Two Sum (#1), first tutored session',
  '',
  '**Worked on:** arrays.',
  '',
  '**Outcome:** Accepted on the first real submission',
  '(2228807144, 66/66, 2 ms). A second Accepted followed.',
  '',
  '**What was hard:**',
  '- something',
  '',
  '## 2026-12-31 (second problem): LeetCode 3942, Minimum Operations',
  '',
  '**Outcome:** Five submissions.',
  '',
].join('\n');

test('parseJourney returns the entries newest first, with date, title and outcome', () => {
  const entries = parseJourney(SAMPLE);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0], {
    heading: '2026-12-31 (second problem): LeetCode 3942, Minimum Operations',
    date: '2026-12-31',
    title: '(second problem): LeetCode 3942, Minimum Operations',
    outcome: 'Five submissions.',
  });
  assert.equal(entries[1].title, 'Two Sum (#1), first tutored session');
  assert.equal(
    entries[1].outcome,
    'Accepted on the first real submission (2228807144, 66/66, 2 ms). A second Accepted followed.',
  );
});

test('parseJourney truncates a long outcome and returns null when there is none', () => {
  const long = `## 2026-01-01: A\n\n**Outcome:** ${'x'.repeat(300)}\n\n## 2026-01-02: B\n\nno outcome here\n`;
  const [b, a] = parseJourney(long);
  assert.equal(a.outcome.length, 240);
  assert.ok(a.outcome.endsWith('...'));
  assert.equal(b.outcome, null);
});

test('readJourney reads JOURNEY.md or reports why it cannot', () => {
  const { root, put } = makeJourney();
  assert.deepEqual(readJourney(root), { ok: false, reason: 'file not found' });
  put('JOURNEY.md', SAMPLE);
  assert.equal(readJourney(root).entries.length, 2);
});
