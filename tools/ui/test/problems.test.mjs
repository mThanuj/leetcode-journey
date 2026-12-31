import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeJourney } from './support/journey-fixture.mjs';
import { readProblem, readProblems, readSubmission, solvedSlugs } from '../lib/problems.mjs';

function sub(id, slug, patch = {}) {
  return {
    id, titleSlug: slug, statusDisplay: 'Accepted', timestamp: '1800000000', lang: 'java',
    runtimeDisplay: '2 ms', memoryDisplay: '40 MB', statusCode: 10, compileError: null, runtimeError: null,
    lastTestcase: null, codeOutput: null, expectedOutput: null, totalCorrect: 66, totalTestcases: 66,
    code: `// code ${id}`, ...patch,
  };
}

function fixture() {
  const j = makeJourney();
  j.put('data/problems/two-sum.json', {
    frontendId: '1', title: 'Two Sum', titleSlug: 'two-sum', difficulty: 'Easy',
    topicTags: [{ name: 'Array', slug: 'array' }, { name: 'Hash Table', slug: 'hash-table' }],
  });
  j.put('data/problems/min-ops.json', {
    frontendId: '3942', title: 'Min Ops', titleSlug: 'min-ops', difficulty: 'Medium', topicTags: [{ name: 'Array', slug: 'array' }],
  });
  j.put('data/problems/never-tried.json', { frontendId: '7', title: 'Never Tried', titleSlug: 'never-tried', difficulty: 'Hard', topicTags: [] });
  j.put('data/submissions/100.json', sub('100', 'two-sum', {
    statusDisplay: 'Compile Error', statusCode: 20, compileError: 'missing return', codeOutput: '{"compile_error": "x"}',
    totalCorrect: null, totalTestcases: 0, runtimeDisplay: 'N/A', timestamp: '1800000100',
  }));
  j.put('data/submissions/101.json', sub('101', 'two-sum', {
    statusDisplay: 'Wrong Answer', statusCode: 11, lastTestcase: '[2,7]\n9', codeOutput: '[-1,-1]', expectedOutput: '[0,1]',
    totalCorrect: 0, timestamp: '1800000200',
  }));
  j.put('data/submissions/102.json', sub('102', 'two-sum', { timestamp: '1800000300' }));
  j.put('data/submissions/200.json', sub('200', 'min-ops', {
    statusDisplay: 'Wrong Answer', totalCorrect: 600, totalTestcases: 1001, lastTestcase: '[1]', codeOutput: '1', expectedOutput: '0',
    timestamp: '1800000400',
  }));
  j.put('arrays/easy/0001-two-sum/NOTES.md', '# 0001. Two Sum\n\n- one pass\n');
  return j;
}

test('readProblems summarises each problem, newest attempt first, never-attempted last', () => {
  const r = readProblems(fixture().root);
  assert.equal(r.ok, true);
  assert.deepEqual(r.items.map((p) => p.slug), ['min-ops', 'two-sum', 'never-tried']);
  const [minOps, twoSum, never] = r.items;
  assert.deepEqual(twoSum, {
    slug: 'two-sum', number: '1', title: 'Two Sum', difficulty: 'Easy', tags: ['Array', 'Hash Table'],
    attempts: 3, solved: true, lastVerdict: 'Accepted', lastAt: '2027-01-15T08:05:00.000Z',
  });
  assert.equal(minOps.solved, false);
  assert.equal(minOps.lastVerdict, 'Wrong Answer');
  assert.deepEqual([never.attempts, never.solved, never.lastVerdict, never.lastAt], [0, false, null, null]);
});

test('readProblems never includes code', () => {
  assert.doesNotMatch(JSON.stringify(readProblems(fixture().root)), /\/\/ code/);
});

test('readProblems counts unreadable and badly named problem files as skipped', () => {
  const j = fixture();
  j.put('data/problems/broken.json', 'not json');
  j.put('data/problems/bad.json', { frontendId: '9', title: 'Bad', titleSlug: 'Bad_Slug', topicTags: [] });
  const r = readProblems(j.root);
  assert.equal(r.skipped, 2);
  assert.equal(r.items.length, 3);
});

test('readProblems reports a missing problems folder', () => {
  assert.deepEqual(readProblems(makeJourney().root), { ok: false, reason: 'file not found' });
});

test('readProblem lists the attempts oldest first with failure details and no code', () => {
  const r = readProblem(fixture().root, 'two-sum');
  assert.equal(r.ok, true);
  assert.deepEqual(r.problem, {
    slug: 'two-sum', number: '1', title: 'Two Sum', difficulty: 'Easy', tags: ['Array', 'Hash Table'],
    link: 'https://leetcode.com/problems/two-sum/',
  });
  assert.deepEqual(r.attempts.map((a) => [a.id, a.verdict]), [['100', 'Compile Error'], ['101', 'Wrong Answer'], ['102', 'Accepted']]);
  assert.deepEqual(r.attempts[0].failure, { input: null, actual: null, expected: null, error: 'missing return' });
  assert.deepEqual(r.attempts[1].failure, { input: '[2,7]\n9', actual: '[-1,-1]', expected: '[0,1]', error: null });
  assert.equal(r.attempts[2].failure, null);
  assert.deepEqual([r.attempts[1].passed, r.attempts[1].total, r.attempts[2].runtimeDisplay], [0, 66, '2 ms']);
  assert.doesNotMatch(JSON.stringify(r), /\/\/ code/);
});

test('readProblem finds NOTES.md by its exact folder name, padded to four digits', () => {
  const j = fixture();
  j.put('arrays/medium/3942-min-ops/NOTES.md', '# 3942\n');
  const two = readProblem(j.root, 'two-sum').notes;
  assert.deepEqual(two, { ok: true, text: '# 0001. Two Sum\n\n- one pass\n', path: 'arrays/easy/0001-two-sum/NOTES.md' });
  assert.equal(readProblem(j.root, 'min-ops').notes.path, 'arrays/medium/3942-min-ops/NOTES.md');
});

test('readProblem says so when there are no notes, and does not look inside data or brain', () => {
  const j = fixture();
  j.put('data/x/0007-never-tried/NOTES.md', 'hidden');
  j.put('brain/x/0007-never-tried/NOTES.md', 'hidden');
  assert.deepEqual(readProblem(j.root, 'never-tried').notes, { ok: false, reason: 'no NOTES.md yet' });
});

test('readProblem answers notFound for unknown or malformed slugs', () => {
  const j = fixture();
  for (const slug of ['nope', '../etc/passwd', 'Two-Sum', '', undefined]) {
    const r = readProblem(j.root, slug);
    assert.equal(r.ok, false, String(slug));
    assert.equal(r.notFound, true, String(slug));
  }
});

test('readSubmission returns the record with its code', () => {
  const r = readSubmission(fixture().root, '101');
  assert.equal(r.ok, true);
  assert.equal(r.submission.code, '// code 101');
  assert.equal(r.submission.slug, 'two-sum');
  assert.equal(r.submission.verdict, 'Wrong Answer');
  assert.deepEqual(r.submission.failure, { input: '[2,7]\n9', actual: '[-1,-1]', expected: '[0,1]', error: null });
});

test('readSubmission rejects non-digit ids and unknown ids', () => {
  const j = fixture();
  for (const id of ['../x', '10a', '', undefined, '999']) {
    const r = readSubmission(j.root, id);
    assert.equal(r.ok, false, String(id));
    assert.equal(r.notFound, true, String(id));
  }
});

test('long failing-case text is clipped', () => {
  const j = fixture();
  j.put('data/submissions/300.json', sub('300', 'two-sum', { statusDisplay: 'Wrong Answer', lastTestcase: 'x'.repeat(5000), timestamp: '1800000500' }));
  const r = readSubmission(j.root, '300');
  assert.equal(r.submission.failure.input.length, 4001);
  assert.ok(r.submission.failure.input.endsWith('…'));
});

test('solvedSlugs lists the problems with an Accepted submission', () => {
  assert.deepEqual(solvedSlugs(fixture().root), ['two-sum']);
});
