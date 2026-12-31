import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageTitle, renderPage } from '../public/page.mjs';

const STATUS_OK = { ok: true, status: 'ok', backfillComplete: true, lastPollAt: 'x', lastPollAgeSec: 31, lastErrorKind: null, pending: 0 };
const overview = {
  generatedAt: '2026-12-31T12:00:00.000Z',
  today: '2026-12-31',
  status: STATUS_OK,
  alerts: { ok: true, alerts: [] },
  progress: { ok: true, progress: { topics: [], reviewQueue: [] } },
  journey: { ok: true, entries: [] },
  recent: { ok: true, items: [] },
};
const detail = {
  ok: true,
  problem: { slug: 'two-sum', number: '1', title: 'Two Sum', difficulty: 'Easy', tags: [], link: 'https://leetcode.com/problems/two-sum/' },
  attempts: [],
  notes: { ok: false, reason: 'no NOTES.md yet' },
};

test('each view renders its own page', () => {
  const state = { overview, problems: { ok: true, items: [] }, detail, selected: null, previous: null };
  assert.match(renderPage(state, { view: 'progress' }), /<h2 id="h-progress">Progress<\/h2>/);
  assert.match(renderPage(state, { view: 'problems' }), /<h2 id="h-problems">Problems<\/h2>/);
  assert.match(renderPage(state, { view: 'problem', slug: 'two-sum', attempt: null }), /<h2 id="h-problem">1\. Two Sum<\/h2>/);
});

test('a problem page never shows the data of another problem', () => {
  const state = { overview, problems: null, detail, selected: null, previous: null };
  const html = renderPage(state, { view: 'problem', slug: 'other-problem', attempt: null });
  assert.doesNotMatch(html, /Two Sum/);
  assert.match(html, /Couldn't read this problem/);
});

test('the page title names the view', () => {
  const state = { overview, problems: null, detail, selected: null, previous: null };
  assert.equal(pageTitle({ view: 'progress' }, state), 'LeetCode journey');
  assert.equal(pageTitle({ view: 'problems' }, state), 'Problems · LeetCode journey');
  assert.equal(pageTitle({ view: 'problem', slug: 'two-sum', attempt: null }, state), '1. Two Sum · LeetCode journey');
  assert.equal(pageTitle({ view: 'problem', slug: 'two-sum', attempt: null }, { ...state, detail: null }), 'Problem · LeetCode journey');
});

test('without an overview every view shows the unreachable message', () => {
  const state = { overview: null, problems: null, detail: null, selected: null, previous: null };
  for (const route of [{ view: 'progress' }, { view: 'problems' }, { view: 'problem', slug: 'a', attempt: null }]) {
    assert.match(renderPage(state, route), /Could not reach the server/);
  }
});
