import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readRecentSubmissions } from '../lib/recent.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

test('readRecentSubmissions returns summaries newest first and counts unreadable files', () => {
  const { root, put } = makeJourney();
  put('data/problems/two-sum.json', { titleSlug: 'two-sum', title: 'Two Sum' });
  put('data/submissions/10.json', {
    id: '10', titleSlug: 'two-sum', statusDisplay: 'Accepted', timestamp: '1000',
    totalCorrect: 66, totalTestcases: 66, runtimeDisplay: '2 ms', code: 'class Solution {}',
  });
  put('data/submissions/20.json', {
    id: '20', titleSlug: 'two-sum', statusDisplay: 'Wrong Answer', timestamp: '2000',
    totalCorrect: 1, totalTestcases: 66, runtimeDisplay: 'N/A',
  });
  put('data/submissions/30.json', '{ broken');
  put('data/submissions/20.java', 'ignored: not a .json record');

  const r = readRecentSubmissions(root, 10);
  assert.equal(r.ok, true);
  assert.equal(r.skipped, 1);
  assert.deepEqual(r.items[0], {
    id: '20', slug: 'two-sum', title: 'Two Sum', verdict: 'Wrong Answer',
    passed: 1, total: 66, runtimeDisplay: 'N/A', at: '1970-01-01T00:33:20.000Z',
  });
  assert.equal(r.items[1].id, '10');
  assert.ok(!('code' in r.items[1]));
});

test('readRecentSubmissions respects the limit, labels a missing verdict Pending and survives an unknown problem', () => {
  const { root, put } = makeJourney();
  put('data/submissions/1.json', { id: '1', titleSlug: 'mystery', statusDisplay: '', timestamp: '5' });
  put('data/submissions/2.json', { id: '2', titleSlug: 'mystery', statusDisplay: 'Accepted', timestamp: '6' });
  const r = readRecentSubmissions(root, 1);
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].id, '2');
  assert.equal(r.items[0].title, 'mystery');
  const all = readRecentSubmissions(root, 5);
  assert.equal(all.items[1].verdict, 'Pending');
});

test('readRecentSubmissions reports a missing folder as not ok', () => {
  const { root } = makeJourney();
  assert.deepEqual(readRecentSubmissions(root), { ok: false, reason: 'file not found' });
});
