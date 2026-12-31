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
const brain = {
  graph: { ok: true, nodes: [{ id: 'pattern:array', type: 'pattern', name: 'array' }], edges: [] },
  patterns: { ok: true, skipped: 0, items: [{ name: 'array', text: '# array\n\nhello note' }] },
  prerequisites: { ok: true, approved: [], drafts: [] },
  solved: [],
};

test('the brain route renders the Brain page and the selected pattern note', () => {
  const html = renderPage({ overview, brain }, { view: 'brain', pattern: 'array' });
  assert.match(html, /<h2 id="h-brain">Brain<\/h2>/);
  assert.match(html, /hello note/);
});

test('without a brain payload the Brain page says so instead of throwing', () => {
  assert.match(renderPage({ overview, brain: null }, { view: 'brain', pattern: null }), /Couldn't read the brain: no data/);
  assert.match(renderPage({ overview: null, brain: null }, { view: 'brain', pattern: null }), /Could not reach the server/);
});

test('the page title names the Brain view and the pattern', () => {
  assert.equal(pageTitle({ view: 'brain', pattern: null }, {}), 'Brain · LeetCode journey');
  assert.equal(pageTitle({ view: 'brain', pattern: 'array' }, {}), 'array · Brain · LeetCode journey');
});
