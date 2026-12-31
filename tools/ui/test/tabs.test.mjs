import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderFrame, renderOverview, renderTabs } from '../public/render.mjs';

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

test('the tab bar is a labelled nav and marks exactly one tab as the current page', () => {
  const html = renderTabs('progress');
  assert.match(html, /^<nav aria-label="Views">/);
  assert.equal(html.split('aria-current="page"').length - 1, 1);
  assert.match(html, /<a href="#\/" aria-current="page">Progress<\/a>/);
  assert.match(html, /<a href="#\/problems">Problems<\/a>/);
});

test('a single problem belongs to the Problems tab', () => {
  assert.match(renderTabs('problem'), /<a href="#\/problems" aria-current="page">Problems<\/a>/);
  assert.match(renderTabs('problems'), /<a href="#\/problems" aria-current="page">Problems<\/a>/);
});

test('the Progress page carries the tab bar between the strip and main', () => {
  const html = renderOverview(OVERVIEW);
  assert.ok(html.indexOf('</header>') < html.indexOf('<nav aria-label="Views">'));
  assert.ok(html.indexOf('<nav aria-label="Views">') < html.indexOf('<main'));
});

test('renderFrame wraps a body in the strip, tabs and one main with one h1', () => {
  const html = renderFrame({ overview: OVERVIEW, live: true, view: 'problems', body: '<p>BODY</p>' });
  assert.equal(html.split('<h1').length - 1, 1);
  assert.equal(html.split('<main').length - 1, 1);
  assert.ok(html.indexOf('<main') < html.indexOf('<p>BODY</p>'));
  assert.ok(html.indexOf('<p>BODY</p>') < html.indexOf('</main>'));
});

test('renderFrame without an overview shows the unreachable message inside main under the h1', () => {
  const html = renderFrame({ overview: null, live: true, view: 'problems', body: '<p>BODY</p>' });
  assert.match(html, /^<main id="main" tabindex="-1"><h1>LeetCode journey<\/h1>/);
  assert.match(html, /Could not reach the server/);
  assert.doesNotMatch(html, /BODY/);
});
