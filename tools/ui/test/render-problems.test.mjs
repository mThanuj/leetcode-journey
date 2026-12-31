import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  codeRows, pickAttempt, renderProblemPage, renderProblemView, renderProblemsPage, renderProblemsTable,
} from '../public/render-problems.mjs';

const STATUS_OK = { ok: true, status: 'ok', backfillComplete: true, lastPollAt: 'x', lastPollAgeSec: 31, lastErrorKind: null, pending: 0 };
const OVERVIEW = {
  generatedAt: '2026-12-31T12:00:00.000Z',
  today: '2026-12-31',
  status: STATUS_OK,
  alerts: { ok: true, alerts: [] },
  progress: { ok: true, progress: { topics: [], reviewQueue: [] } },
  journey: { ok: true, entries: [] },
  recent: { ok: true, items: [] },
};

const problems = {
  ok: true,
  skipped: 0,
  items: [
    { slug: 'two-sum', number: '1', title: 'Two Sum', difficulty: 'Easy', tags: ['Array', 'Hash Table'], attempts: 3, solved: true, lastVerdict: 'Accepted', lastAt: '2026-12-31T10:34:00.000Z' },
    { slug: 'never', number: '7', title: 'Never <b>Tried</b>', difficulty: 'Hard', tags: [], attempts: 0, solved: false, lastVerdict: null, lastAt: null },
  ],
};

const attempt = (id, verdict, extra = {}) => ({
  id, verdict, passed: 66, total: 66, runtimeDisplay: '2 ms', memoryDisplay: '40 MB', lang: 'java', at: '2026-12-31T10:34:00.000Z', failure: null, ...extra,
});
const attempts = [
  attempt('100', 'Compile Error', { passed: null, total: 0, runtimeDisplay: 'N/A', failure: { error: 'missing return', input: null, actual: null, expected: null } }),
  attempt('101', 'Wrong Answer', { passed: 0, failure: { error: null, input: '[2,7]\n9', actual: '[-1,-1]', expected: '[0,1]' } }),
  attempt('102', 'Accepted'),
];
const detail = {
  ok: true,
  problem: { slug: 'two-sum', number: '1', title: 'Two Sum', difficulty: 'Easy', tags: ['Array'], link: 'https://leetcode.com/problems/two-sum/' },
  attempts,
  notes: { ok: true, text: '# Notes\n\n- one pass', path: 'arrays/easy/0001-two-sum/NOTES.md' },
};
const sub = (id, code) => ({ ok: true, submission: { id, slug: 'two-sum', verdict: 'x', code, failure: null } });

test('the problems table links each title, shows the status as text and escapes titles', () => {
  const html = renderProblemsTable(problems);
  assert.match(html, /<a href="#\/problems\/two-sum">Two Sum<\/a>/);
  assert.match(html, /<span aria-hidden="true">✔<\/span> Solved/);
  assert.match(html, /<span aria-hidden="true">–<\/span> Not solved/);
  assert.match(html, /Never &lt;b&gt;Tried&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>/);
  assert.match(html, /<th scope="col">Attempts<\/th>/);
  assert.match(html, /Array, Hash Table/);
});

test('the problems table explains an empty or unreadable list', () => {
  assert.match(renderProblemsTable({ ok: true, items: [] }), /No problems synced yet/);
  assert.match(renderProblemsTable({ ok: false, reason: 'file not found' }), /Couldn't read the problems: file not found/);
  assert.match(renderProblemsTable(null), /Couldn't read the problems: no data/);
});

test('pickAttempt prefers the wanted id, falls back to the newest, and knows its neighbours', () => {
  assert.equal(pickAttempt(attempts, '101').index, 1);
  assert.equal(pickAttempt(attempts, '101').previous.id, '100');
  assert.equal(pickAttempt(attempts, '101').next.id, '102');
  assert.equal(pickAttempt(attempts, 'nope').attempt.id, '102');
  assert.equal(pickAttempt(attempts, null).next, null);
  assert.equal(pickAttempt(attempts, '100').previous, null);
  assert.equal(pickAttempt([], null), null);
});

test('codeRows is plain without a previous attempt and a diff with one', () => {
  assert.deepEqual(codeRows('a\nb', undefined).map((r) => r.type), ['same', 'same']);
  assert.deepEqual(codeRows('return b;', 'return a;').map((r) => r.type), ['del', 'add']);
});

test('the replay shows one list item per attempt, with only the selected one marked current', () => {
  const html = renderProblemView({ detail, wantedId: '102', selected: sub('102', 'return b;'), previous: sub('101', 'return a;') });
  assert.equal(html.split('<li><a href="#/problems/two-sum/').length - 1, 3);
  assert.equal(html.split('aria-current="true"').length - 1, 1);
  assert.match(html, /<a href="#\/problems\/two-sum\/102" aria-current="true">/);
  assert.match(html, /Attempt 1<\/span> <span class="verdict"><span aria-hidden="true">✖<\/span> Compile Error/);
  assert.match(html, /aria-label="66 of 66 tests passed"/);
  assert.doesNotMatch(html, /aria-label="0 of 0 tests passed"/);
});

test('the selected attempt offers links to its neighbours', () => {
  const html = renderProblemView({ detail, wantedId: '101', selected: sub('101', 'x'), previous: sub('100', 'y') });
  assert.match(html, /<a rel="prev" href="#\/problems\/two-sum\/100">/);
  assert.match(html, /<a rel="next" href="#\/problems\/two-sum\/102">/);
  const first = renderProblemView({ detail, wantedId: '100', selected: sub('100', 'x'), previous: null });
  assert.doesNotMatch(first, /rel="prev"/);
  const last = renderProblemView({ detail, wantedId: '102', selected: sub('102', 'x'), previous: sub('101', 'y') });
  assert.doesNotMatch(last, /rel="next"/);
});

test('the code is a diff against the previous attempt, with a gutter symbol on every changed line', () => {
  const html = renderProblemView({ detail, wantedId: '102', selected: sub('102', 'keep\nreturn b;'), previous: sub('101', 'keep\nreturn a;') });
  assert.match(html, /<span class="line line-same"><span class="gutter"> <\/span>keep<\/span>/);
  assert.match(html, /<span class="line line-del"><span class="gutter">-<\/span>return a;<\/span>/);
  assert.match(html, /<span class="line line-add"><span class="gutter">\+<\/span>return b;<\/span>/);
  assert.match(html, /role="region" aria-label="Code for attempt 3, changes since attempt 2" tabindex="0"/);
});

test('the first attempt shows plain code with no change markers', () => {
  const html = renderProblemView({ detail, wantedId: '100', selected: sub('100', 'a\nb'), previous: null });
  assert.doesNotMatch(html, /line-add|line-del/);
  assert.match(html, /aria-label="Code for attempt 1"/);
});

test('a wrong answer lists the input, your output and the expected output; a compile error lists its message', () => {
  const wrong = renderProblemView({ detail, wantedId: '101', selected: sub('101', 'x'), previous: sub('100', 'y') });
  assert.match(wrong, /<dt>Input<\/dt><dd><pre>\[2,7\]\n9<\/pre><\/dd>/);
  assert.match(wrong, /<dt>Your output<\/dt><dd><pre>\[-1,-1\]<\/pre><\/dd>/);
  assert.match(wrong, /<dt>Expected output<\/dt><dd><pre>\[0,1\]<\/pre><\/dd>/);
  const compile = renderProblemView({ detail, wantedId: '100', selected: sub('100', 'x'), previous: null });
  assert.match(compile, /<dt>Error<\/dt><dd><pre>missing return<\/pre><\/dd>/);
  assert.doesNotMatch(compile, /<dt>Input<\/dt>/);
});

test('code, failing cases, titles and notes from files are escaped', () => {
  const evil = '<script>alert(1)</script>';
  const d = {
    ...detail,
    problem: { ...detail.problem, title: evil, tags: [evil] },
    attempts: [attempt('1', 'Wrong Answer', { failure: { error: evil, input: evil, actual: evil, expected: evil } })],
    notes: { ok: true, text: `${evil}\n\n- ${evil}`, path: 'x' },
  };
  const html = renderProblemView({ detail: d, wantedId: '1', selected: sub('1', evil), previous: null });
  assert.doesNotMatch(html, /<script/i);
  assert.match(html, /&lt;script&gt;/);
});

test('the notes are rendered as markdown under an h3, or explained when missing', () => {
  const html = renderProblemView({ detail, wantedId: '102', selected: sub('102', 'x'), previous: sub('101', 'y') });
  assert.match(html, /<h3 id="h-notes">Notes<\/h3>/);
  assert.match(html, /<div class="notes"><h4>Notes<\/h4><ul><li>one pass<\/li><\/ul><\/div>/);
  const none = renderProblemView({ detail: { ...detail, notes: { ok: false, reason: 'no NOTES.md yet' } }, wantedId: '102', selected: sub('102', 'x'), previous: null });
  assert.match(none, /no NOTES.md yet/);
});

test('the heading order is h2 for the problem, then h3 sections, then h4 for the attempt', () => {
  const html = renderProblemView({ detail, wantedId: '102', selected: sub('102', 'x'), previous: null });
  const levels = [...html.matchAll(/<h([1-6])[ >]/g)].map((m) => Number(m[1]));
  assert.deepEqual(levels.slice(0, 4), [2, 3, 4, 3]);
});

test('a wrong code fetch is not shown as the selected attempt\'s code', () => {
  const html = renderProblemView({ detail, wantedId: '102', selected: sub('101', 'OLD CODE'), previous: null });
  assert.doesNotMatch(html, /OLD CODE/);
  assert.match(html, /Couldn't read the code/);
});

test('an unreadable problem or an empty attempt list is explained, with a way back', () => {
  const bad = renderProblemView({ detail: { ok: false, reason: 'not found', notFound: true }, wantedId: null, selected: null, previous: null });
  assert.match(bad, /Couldn't read this problem: not found/);
  assert.match(bad, /<a href="#\/problems">← All problems<\/a>/);
  const none = renderProblemView({ detail: { ...detail, attempts: [] }, wantedId: null, selected: null, previous: null });
  assert.match(none, /No submissions synced for this problem yet/);
});

test('the page wrappers put the view inside the frame', () => {
  const list = renderProblemsPage({ overview: OVERVIEW, problems, live: true });
  assert.match(list, /<nav aria-label="Views">/);
  assert.match(list, /<h2 id="h-problems">Problems<\/h2>/);
  const one = renderProblemPage({ overview: OVERVIEW, detail, wantedId: '102', selected: sub('102', 'x'), previous: null, live: true });
  assert.equal(one.split('<main').length - 1, 1);
  assert.match(one, /<h2 id="h-problem">1\. Two Sum<\/h2>/);
});
