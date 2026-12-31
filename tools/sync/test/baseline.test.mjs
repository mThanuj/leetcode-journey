import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildBaseline, renderBaseline } from '../baseline.mjs';
import { tmpData } from './support/common.mjs';

function seed(data) {
  mkdirSync(join(data, 'submissions'), { recursive: true });
  mkdirSync(join(data, 'problems'), { recursive: true });
  writeFileSync(join(data, 'problems', 'two-sum.json'), JSON.stringify({
    titleSlug: 'two-sum', difficulty: 'Easy', topicTags: [{ slug: 'array' }, { slug: 'hash-table' }],
  }));
  writeFileSync(join(data, 'submissions', '1.json'), JSON.stringify({ id: '1', titleSlug: 'two-sum', statusDisplay: 'Wrong Answer' }));
  writeFileSync(join(data, 'submissions', '2.json'), JSON.stringify({ id: '2', titleSlug: 'two-sum', statusDisplay: 'Accepted' }));
  writeFileSync(join(data, 'submissions', '3.json'), JSON.stringify({ id: '3', titleSlug: 'two-sum', statusDisplay: 'Accepted' }));
}

test('baseline counts submissions, acceptance, solved problems, and verdicts', () => {
  const data = tmpData();
  seed(data);
  const b = buildBaseline(data);
  assert.equal(b.submissions, 3);
  assert.equal(b.accepted, 2);
  assert.equal(b.solvedProblems, 1);
  assert.deepEqual(b.byDifficulty, { Easy: 1 });
  assert.deepEqual(b.byTopic, { array: 1 });
  assert.deepEqual(b.verdicts, { 'Wrong Answer': 1, Accepted: 2 });
  assert.match(renderBaseline(b), /Acceptance: 66\.7%/);
});
