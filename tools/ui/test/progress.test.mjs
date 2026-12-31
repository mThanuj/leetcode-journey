import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readProgress, validateProgress } from '../lib/progress.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

const VALID = {
  savedAt: '2026-12-31',
  goal: 'pattern mastery',
  topics: [
    {
      id: '1',
      title: 'Two Sum',
      subskills: [{ name: 'Hash-map idea', level: 4 }, { name: 'Overflow', level: 2, note: 'weak' }],
    },
  ],
  reviewQueue: [
    { due: '2027-01-03', topic: '1', item: 'Re-derive it' },
    { due: null, item: 'No date set' },
  ],
};

test('readProgress returns a normalised copy with defaults filled in', () => {
  const { root, put } = makeJourney();
  put('progress.json', VALID);
  const r = readProgress(root);
  assert.equal(r.ok, true);
  const topic = r.progress.topics[0];
  assert.equal(topic.target, 4);
  assert.deepEqual(topic.evidence, []);
  assert.deepEqual(topic.misconceptions, []);
  assert.equal(topic.slug, null);
  assert.deepEqual(topic.subskills[0], { name: 'Hash-map idea', level: 4, note: null });
  assert.deepEqual(r.progress.reviewQueue[1], { due: null, topic: null, item: 'No date set' });
});

test('readProgress falls back to skill-map.md text when progress.json is missing', () => {
  const { root, put } = makeJourney();
  put('skill-map.md', '# Skill map\nlevels here');
  const r = readProgress(root);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'progress.json has not been written yet');
  assert.equal(r.fallbackText, '# Skill map\nlevels here');
});

test('readProgress reports invalid content with a reason and still offers the fallback', () => {
  const { root, put } = makeJourney();
  put('progress.json', { topics: [{ id: '1', title: 'T', subskills: [{ name: 'x', level: 9 }] }] });
  const r = readProgress(root);
  assert.equal(r.ok, false);
  assert.match(r.reason, /level must be an integer 0-5/);
  assert.equal(r.fallbackText, null);
});

test('validateProgress names the first problem it finds', () => {
  assert.equal(validateProgress(VALID), null);
  assert.equal(validateProgress(null), 'not an object');
  assert.equal(validateProgress({}), 'topics must be an array');
  assert.match(validateProgress({ topics: [{ id: 1, title: 'x', subskills: [] }] }), /needs string id and title/);
  assert.match(validateProgress({ topics: [], reviewQueue: [{ item: 'x', due: '3 Jan' }] }), /due must be YYYY-MM-DD or null/);
});
