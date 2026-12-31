import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderFrame, renderOverview, statusSummary } from '../public/render.mjs';

const PUBLIC = new URL('../public/', import.meta.url);
const css = readFileSync(new URL('styles.css', PUBLIC), 'utf8');
const indexHtml = readFileSync(new URL('index.html', PUBLIC), 'utf8');

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Custom properties of the light theme (the first :root block) and the dark theme (inside the media query).
function themeVars(block) {
  return Object.fromEntries([...block.matchAll(/--([a-z]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2]]));
}
const darkStart = css.indexOf('@media (prefers-color-scheme: dark)');
const light = themeVars(css.slice(0, darkStart));
const dark = themeVars(css.slice(darkStart, css.indexOf('* { box-sizing')));

test('both themes parse into the colors the checks below rely on', () => {
  for (const theme of [light, dark]) {
    for (const name of ['bg', 'panel', 'text', 'muted', 'bad']) assert.match(theme[name] ?? '', /^#[0-9a-f]{6}$/i, name);
  }
});

test('text colors reach the enhanced contrast ratio (7:1) on the page and panel backgrounds, in both themes', () => {
  for (const [label, theme] of [['light', light], ['dark', dark]]) {
    for (const fg of ['text', 'muted', 'bad']) {
      for (const bg of ['bg', 'panel']) {
        const ratio = contrast(theme[fg], theme[bg]);
        assert.ok(ratio >= 7, `${label}: --${fg} on --${bg} is ${ratio.toFixed(2)}:1`);
      }
    }
  }
});

test('the page has exactly one h1, before every other heading and inside the main landmark', () => {
  const html = renderOverview({
    generatedAt: '2026-12-31T12:00:00.000Z',
    today: '2026-12-31',
    status: { ok: true, status: 'ok', backfillComplete: true, lastPollAt: 'x', lastPollAgeSec: 31, lastErrorKind: null, pending: 0 },
    alerts: { ok: true, alerts: [] },
    progress: { ok: true, progress: { topics: [], reviewQueue: [] } },
    journey: { ok: true, entries: [] },
    recent: { ok: true, items: [] },
  });
  assert.equal(html.split('<h1').length - 1, 1);
  assert.ok(html.indexOf('<h1') < html.indexOf('<h2'));
  assert.ok(html.indexOf('<main id="main" tabindex="-1">') < html.indexOf('<h1'));
  assert.ok(html.indexOf('<h1') < html.indexOf('</main>'));
});

test('the unreachable-server message still sits in the main landmark under the h1', () => {
  const html = renderOverview(null);
  assert.match(html, /^<main id="main" tabindex="-1"><h1[^>]*>LeetCode journey<\/h1>/);
  assert.match(html, /Could not reach the server/);
});

test('the skip link is the first focusable element, points at main, and shows only when focused', () => {
  const body = indexHtml.slice(indexHtml.indexOf('<body>'));
  const firstFocusable = body.match(/<(a|button|input|select|textarea|summary)\b[^>]*>/);
  assert.ok(firstFocusable, 'no focusable element in the body');
  assert.match(firstFocusable[0], /^<a\b/);
  assert.match(firstFocusable[0], /class="skip-link"/);
  assert.match(firstFocusable[0], /href="#main"/);
  assert.match(css, /\.skip-link:focus/);
});

test('a visitor with JavaScript disabled is told that JavaScript is required', () => {
  assert.match(indexHtml, /<noscript>[^]*JavaScript[^]*<\/noscript>/);
});

const STATUS_OK = { ok: true, status: 'ok', backfillComplete: true, lastPollAt: 'x', lastPollAgeSec: 31, lastErrorKind: null, pending: 0 };
const NO_ALERTS = { ok: true, alerts: [] };
const FULL = {
  generatedAt: '2026-12-31T12:00:00.000Z',
  today: '2026-12-31',
  status: STATUS_OK,
  alerts: NO_ALERTS,
  progress: { ok: true, progress: { topics: [], reviewQueue: [] } },
  journey: { ok: true, entries: [] },
  recent: { ok: true, items: [] },
};

test('the Sections nav links to every section, and every link target exists', () => {
  const html = renderOverview(FULL);
  assert.equal(html.split('<nav').length - 1, 2);
  assert.ok(html.includes('<nav aria-label="Views">'));
  const nav = html.match(/<nav aria-label="Sections">([^]*?)<\/nav>/);
  assert.ok(nav, 'no <nav aria-label="Sections">');
  const hrefs = [...nav[1].matchAll(/<a href="#([a-z-]+)">/g)].map((m) => m[1]);
  assert.deepEqual(hrefs, ['h-progress', 'h-review', 'h-recent', 'h-journey']);
  for (const id of hrefs) assert.ok(html.includes(`id="${id}"`), `no element with id ${id}`);
  assert.ok(html.indexOf('<nav') < html.indexOf('<main'));
  assert.ok(html.indexOf('</nav>') < html.indexOf('<main'));
});

test('the visible status strip is not a live region; one fixed region in index.html announces it', () => {
  const html = renderOverview(FULL);
  assert.doesNotMatch(html, /role="status"|aria-live/);
  const announcer = indexHtml.match(/<div id="status-announce"([^>]*)><\/div>/);
  assert.ok(announcer, 'no #status-announce element');
  for (const attr of ['role="status"', 'aria-live="polite"', 'aria-atomic="true"', 'class="sr-only"']) {
    assert.ok(announcer[1].includes(attr), `missing ${attr}`);
  }
  assert.ok(indexHtml.indexOf('id="status-announce"') < indexHtml.indexOf('id="app"'));
  assert.match(css, /\.sr-only\s*\{/);
});

test('the announcement ignores the poll age but changes when the situation does', () => {
  const calm = (patch, alerts = NO_ALERTS, live = true) => statusSummary({ ...STATUS_OK, ...patch }, alerts, live).announce;
  assert.equal(calm({ lastPollAgeSec: 31 }), calm({ lastPollAgeSec: 120 }));
  assert.equal(calm({ lastPollAgeSec: 31 }), 'sync ok · 0 pending');
  assert.equal(calm({ lastPollAgeSec: 400 }), 'sync ok · the poller may be stopped · 0 pending');
  assert.equal(calm({ lastPollAgeSec: 700 }), calm({ lastPollAgeSec: 400 }));
  assert.equal(calm({ lastPollAgeSec: null }), 'sync ok · no poll yet · 0 pending');
  assert.equal(calm({ pending: 2 }), 'sync ok · 2 pending');
  assert.equal(calm({ lastErrorKind: 'network' }), 'sync ok · 0 pending · last error: network');
  assert.equal(calm({}, { ok: true, alerts: [{ at: 'a', type: 'BRAIN_ERROR', detail: 'd' }] }), 'sync ok · 0 pending · 1 alert');
  assert.equal(calm({}, NO_ALERTS, false), 'sync ok · 0 pending · live updates paused');
  assert.match(statusSummary({ ok: false, reason: 'file not found' }, NO_ALERTS, true).announce, /file not found/);
});

test('code-line tints keep the text at 7:1 in both themes', () => {
  for (const [label, theme] of [['light', light], ['dark', dark]]) {
    for (const bg of ['add', 'del']) {
      assert.match(theme[bg] ?? '', /^#[0-9a-f]{6}$/i, `${label} --${bg}`);
      const ratio = contrast(theme.text, theme[bg]);
      assert.ok(ratio >= 7, `${label}: --text on --${bg} is ${ratio.toFixed(2)}:1`);
    }
  }
});

test('no font size in the stylesheet falls below 12px, and the note headings are sized explicitly', () => {
  const px = (value, unit) => (unit === 'px' ? Number(value) : Number(value) * (unit === 'rem' ? 16 : 15));
  for (const m of css.matchAll(/font-size:\s*([\d.]+)(px|rem|em)/g)) {
    assert.ok(px(m[1], m[2]) >= 12, `font-size ${m[1]}${m[2]} is under 12px`);
  }
  for (const level of [4, 5, 6]) assert.match(css, new RegExp(`\\.notes h${level}\\s*\\{[^}]*font-size:`), `.notes h${level}`);
});

test('tab links and attempt rows are at least 44px tall', () => {
  assert.match(css, /nav\[aria-label="Views"\] a \{[^}]*min-height: 44px/);
  assert.match(css, /\.attempts a \{[^}]*min-height: 44px/);
});

test('no two links on the Progress page share their text while going to different places', () => {
  const html = renderOverview(FULL);
  const seen = new Map();
  for (const m of html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)) {
    const [, href, text] = m;
    if (seen.has(text) && seen.get(text) !== href) assert.fail(`"${text}" links to both ${seen.get(text)} and ${href}`);
    seen.set(text, href);
  }
  assert.ok(seen.size >= 6);
});

const ruleBody = (selector) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `no CSS rule for ${selector}`);
  return m[1];
};

test('the status strip is the page footer: exactly one <footer>, after </main>, never inside it', () => {
  const pages = [renderOverview(FULL), renderFrame({ overview: FULL, live: true, view: 'brain', body: '<p>BODY</p>' })];
  for (const html of pages) {
    assert.equal(html.split('<footer').length - 1, 1);
    assert.equal(html.split('</footer>').length - 1, 1);
    assert.match(html, /<footer class="strip strip-(ok|warn|bad)">/);
    assert.ok(html.indexOf('</main>') < html.indexOf('<footer'), 'footer is not after </main>');
    assert.doesNotMatch(html, /<header class="strip/);
  }
});

test('when the server cannot be reached there is no footer to show', () => {
  assert.doesNotMatch(renderFrame({ overview: null, live: true, view: 'progress', body: '' }), /<footer/);
});

test('the strip no longer sticks to the top; only the warn and bad tones pin to the bottom edge', () => {
  assert.doesNotMatch(ruleBody('.strip'), /position/);
  assert.doesNotMatch(css, /position:\s*sticky[^}]*top:/);
  const pinned = ruleBody('.strip-warn, .strip-bad');
  assert.match(pinned, /position:\s*sticky/);
  assert.match(pinned, /bottom:\s*0/);
  assert.doesNotMatch(ruleBody('.strip-ok'), /position/);
  assert.match(ruleBody('html'), /scroll-padding-bottom:/);
  assert.doesNotMatch(css, /scroll-margin-top:\s*4\.5rem/);
});

test('the graph tools are buttons at least 44px high, the spotlight dims everything else, and motion can be turned off', () => {
  assert.match(css, /\.graph-tools button \{[^}]*min-height: 44px/);
  assert.match(css, /\.graph\.has-focus \.node:not\(\.is-near\), \.graph\.has-focus \.edge:not\(\.is-near\) \{ opacity: 0\.2; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[^}]*\.graph \.node, \.graph \.edge \{ transition: none; \}/);
  assert.match(css, /\.graph \.hit \{ fill: transparent; \}/);
});

test('main takes focus from script without a ring round the whole page, while every other focusable keeps its ring', () => {
  // main has tabindex="-1" and focusMain() focuses it after each view switch. A browser that has nothing focused before
  // that (Safari does not focus a link on a mouse click) treats the script focus as keyboard focus and would draw the
  // global ring round all of main. main is not a control and is not in the tab order, so it gets no ring.
  assert.match(renderFrame({ overview: null, live: true, view: 'progress', body: '' }), /<main id="main" tabindex="-1">/);
  assert.match(css, /^main:focus, main:focus-visible \{ outline: none; \}$/m);
  assert.match(css, /^:focus-visible \{ outline: 2px solid var\(--accent\); outline-offset: 2px; \}$/m);
});
