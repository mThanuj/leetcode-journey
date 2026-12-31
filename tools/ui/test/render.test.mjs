import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml, renderOverview, renderProgress, renderReviewQueue, statusSummary,
} from '../public/render.mjs';

const STATUS_OK = { ok: true, status: 'ok', backfillComplete: true, lastPollAt: 'x', lastPollAgeSec: 31, lastErrorKind: null, pending: 0 };
const NO_ALERTS = { ok: true, alerts: [] };

function overview(patch = {}) {
  return {
    generatedAt: '2026-12-31T12:00:00.000Z',
    today: '2026-12-31',
    status: STATUS_OK,
    alerts: NO_ALERTS,
    progress: {
      ok: true,
      progress: {
        savedAt: '2026-12-31',
        goal: 'g',
        topics: [
          {
            id: '3942', slug: 's', title: 'Min Ops', target: 4,
            subskills: [{ name: 'A', level: 4, note: 'independent' }, { name: 'B', level: 2, note: null }],
            evidence: ['e1'], misconceptions: ['m1'],
          },
        ],
        reviewQueue: [
          { due: '2027-01-03', topic: '1', item: 'future item' },
          { due: null, topic: null, item: 'undated item' },
          { due: '2026-12-30', topic: '3942', item: 'late item' },
        ],
      },
    },
    journey: { ok: true, entries: [{ heading: 'h', date: '2026-12-31', title: 'Session title', outcome: 'Did things.' }] },
    recent: {
      ok: true,
      skipped: 0,
      items: [
        { id: '1', slug: 'two-sum', title: 'Two Sum', verdict: 'Accepted', passed: 66, total: 66, runtimeDisplay: '2 ms', at: '2026-12-31T10:22:00.000Z' },
        { id: '2', slug: 'x', title: 'X', verdict: 'Wrong Answer', passed: 607, total: 1001, runtimeDisplay: 'N/A', at: '2026-12-31T12:52:00.000Z' },
      ],
    },
    ...patch,
  };
}

test('escapeHtml escapes the five special characters and treats null as empty', () => {
  assert.equal(escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  assert.equal(escapeHtml(null), '');
});

test('statusSummary: a healthy poller is ok', () => {
  assert.deepEqual(statusSummary(STATUS_OK, NO_ALERTS, true), {
    tone: 'ok', symbol: '●', text: 'sync ok · last poll 31 s ago · 0 pending', announce: 'sync ok · 0 pending',
  });
});

test('statusSummary warns for a stale poll, a recent error, an alert or a dropped stream', () => {
  assert.equal(statusSummary({ ...STATUS_OK, lastPollAgeSec: 400 }, NO_ALERTS, true).tone, 'warn');
  assert.equal(statusSummary({ ...STATUS_OK, lastPollAgeSec: null }, NO_ALERTS, true).tone, 'warn');
  assert.equal(statusSummary({ ...STATUS_OK, lastErrorKind: 'network' }, NO_ALERTS, true).tone, 'warn');
  const alert = { ok: true, alerts: [{ at: 'a', type: 'BRAIN_ERROR', detail: 'd' }] };
  assert.equal(statusSummary(STATUS_OK, alert, true).tone, 'warn');
  const paused = statusSummary(STATUS_OK, NO_ALERTS, false);
  assert.equal(paused.tone, 'warn');
  assert.match(paused.text, /live updates paused/);
});

test('statusSummary is bad when the poller is not ok or the state cannot be read', () => {
  assert.equal(statusSummary({ ...STATUS_OK, status: 'auth_expired' }, NO_ALERTS, true).tone, 'bad');
  const unreadable = statusSummary({ ok: false, reason: 'file not found' }, NO_ALERTS, true);
  assert.equal(unreadable.tone, 'bad');
  assert.match(unreadable.text, /file not found/);
});

test('renderProgress flags a weakest subskill only when it is below the target', () => {
  const html = renderProgress(overview().progress);
  assert.equal(html.split('weakest').length - 1, 1);
  assert.match(html, /3942\. Min Ops/);
  assert.match(html, /60% overall/);
  const allMet = overview().progress;
  allMet.progress.topics[0].subskills = [{ name: 'A', level: 4, note: null }, { name: 'B', level: 4, note: null }];
  assert.doesNotMatch(renderProgress(allMet), /weakest/);
});

test('renderReviewQueue sorts by date, puts undated last and marks overdue items', () => {
  const html = renderReviewQueue(overview().progress, '2026-12-31');
  assert.ok(html.indexOf('late item') < html.indexOf('future item'));
  assert.ok(html.indexOf('future item') < html.indexOf('undated item'));
  assert.equal(html.split('overdue').length - 1, 2);
  assert.match(html, /no date/);
});

test('renderOverview escapes untrusted text from every panel', () => {
  const evil = '<script>alert(1)</script>';
  const o = overview();
  o.progress.progress.topics[0].title = evil;
  o.progress.progress.topics[0].evidence = [evil];
  o.journey.entries[0].title = evil;
  o.journey.entries[0].outcome = evil;
  o.recent.items[0].title = evil;
  o.recent.items[0].verdict = evil;
  o.alerts = { ok: true, alerts: [{ at: 'a', type: 'BRAIN_ERROR', detail: evil }] };
  const html = renderOverview(o);
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /&lt;script&gt;/);
});

test('a failing panel shows its own message while the others still render', () => {
  const o = overview({ journey: { ok: false, reason: 'file not found' } });
  const html = renderOverview(o);
  assert.match(html, /Couldn't read JOURNEY\.md: file not found/);
  assert.match(html, /Min Ops/);
  assert.match(html, /Two Sum/);
});

test('a missing progress.json shows the reason and the escaped skill-map text', () => {
  const o = overview({ progress: { ok: false, reason: 'progress.json has not been written yet', fallbackText: '# Skill <map>' } });
  const html = renderOverview(o);
  assert.match(html, /progress\.json has not been written yet/);
  assert.match(html, /# Skill &lt;map&gt;/);
});

test('the page has no inline styles or event-handler attributes, and verdicts carry text and a symbol', () => {
  const html = renderOverview(overview());
  assert.doesNotMatch(html, /\sstyle=/);
  assert.doesNotMatch(html, /\son[a-z]+=/i);
  assert.match(html, /✔<\/span> Accepted/);
  assert.match(html, /✖<\/span> Wrong Answer/);
});

test('renderOverview(null) tells the user the server is unreachable', () => {
  assert.match(renderOverview(null), /Could not reach the server/);
});
