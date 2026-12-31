import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderOverview } from '../public/render.mjs';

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
