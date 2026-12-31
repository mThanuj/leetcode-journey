# Folder UI, Stage 2 (Problems tab) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Problems tab on the read-only folder UI: a table of problems, and per problem an attempt replay (verdict strip, failing case, code with a line diff against the previous attempt, stepped by links and the arrow keys) with the rendered `NOTES.md` below.

**Architecture:** Same shape as stage 1. New read-only readers (`lib/problems.mjs`) feed three new routes in the pure `handle()` function. Page logic stays pure and importable by Node: a line differ (`public/diff.mjs`), a small markdown renderer that escapes everything (`public/markdown.mjs`), a hash router (`public/route.mjs`), and the Problems renderers (`public/render-problems.mjs`). `public/page.mjs` picks the view; `app.mjs` fetches what the current route needs and redraws.

**Tech Stack:** Node 26 (`/opt/homebrew/bin/node`), `node:http`, `node:fs`, `node:test`, plain HTML/CSS/ES modules. No npm dependencies, no `package.json`, no build step.

**Spec:** `/Users/mullaguri.thanuj/leetcode/tools/docs/specs/2026-12-31-folder-ui-design.md` (sections Routes, Data sources, Views item 2, Cross-cutting rules, Failure handling).

**Builds on:** stage 1, merged into `main` (commit `7bf1e38` or later). Stage 3 (Brain) has its own plan.

**Dry run:** every code block in tasks 1-6 was extracted into a scratch git worktree and run before this plan was offered for approval. The test counts below are from that run (130 non-socket tests, 133 with the 3 socket tests), five deliberate mutations of the escaping, differ, id check and router were each caught by a test, and the new pages rendered from the real journey data with no panel errors. The browser steps (Task 6) and the user's socket-test run have not happened yet.

## Scope of this plan

In: `/api/problems`, `/api/problems/<slug>`, `/api/submissions/<id>`, the tab bar, the Problems list and the problem replay page, the markdown renderer, the line differ, `CLAUDE.md` and `JOURNEY.md` updates. **Not in this plan:** the Brain tab and `/api/brain` (stage 3), search or sorting controls on the table, editing anything.

## Global Constraints

- Node ES modules (`.mjs`), no npm dependencies, no `package.json`, no build step.
- Listens on `127.0.0.1` only (default port 4173, `UI_PORT` overrides). Requests whose `Host` header is not `localhost` or `127.0.0.1` get 421. GET and HEAD only; anything else is 405.
- Read-only: no module under `tools/ui/` imports a file-writing function (a test enforces it). `assertInside` is the only import allowed from `tools/sync/store.mjs`.
- No file path ever comes from the request. A slug must match `[a-z0-9-]+` and a submission id must be digits only; anything else is 404. Notes are found by scanning folders for the exact name `<NNNN>-<slug>`, never by joining request text.
- Lists return summaries without code. Code is fetched one submission at a time. `data/errors/` and the credentials file are never read or served. Nothing under `data/` is ever written.
- Everything rendered from files is untrusted and escaped, including code, notes, LeetCode titles and failing-case text. The page uses no inline `style=` and no inline event-handler attributes (the Content-Security-Policy forbids them). The markdown renderer never emits raw HTML.
- Verdicts always carry text and a symbol, never color alone. Diff lines carry a `+` or `-` gutter, never color alone. Light and dark mode follow `prefers-color-scheme`. All text colors reach 7:1 contrast on their backgrounds in both themes (`test/a11y.test.mjs` enforces it).
- Exactly one `<h1>` and one `<main id="main">` per page; heading levels never skip; every `<nav>` has a unique `aria-label`.
- The sandbox blocks listening sockets (`listen EPERM`). Tests that open a port live in `server.test.mjs` only, and the user runs them.
- Every command uses absolute paths. Commit locally with the repo-local identity already set; no AI attribution in commit messages.
- Test command: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs"`.

## File Structure

```
tools/ui/
  lib/
    problems.mjs           readProblems, readProblem, readSubmission, solvedSlugs   (new)
    handler.mjs            + /api/problems, /api/problems/<slug>, /api/submissions/<id>
  public/
    diff.mjs               splitLines, diffLines                                    (new)
    markdown.mjs           renderMarkdown                                           (new)
    route.mjs              parseRoute, routeKey, problemHref                        (new)
    render.mjs             + renderTabs, renderFrame; exports panelError, symbolFor
    render-problems.mjs    renderProblemsTable, pickAttempt, renderProblemView, page wrappers (new)
    page.mjs               renderPage, pageTitle                                    (new)
    app.mjs                routing, per-view fetching, keyboard stepping            (rewritten)
    styles.css             + tabs, table, attempts, code and diff, notes
  test/
    diff.test.mjs  markdown.test.mjs  problems.test.mjs  handler-problems.test.mjs
    route.test.mjs  tabs.test.mjs  render-problems.test.mjs  page.test.mjs
    a11y.test.mjs  (two edits)
```

---

### Task 1: The line differ

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/diff.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/diff.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `splitLines(text: string) -> string[]` (CRLF normalised, one trailing newline ignored, `''` gives `[]`)
  - `diffLines(before: string | null, after: string | null) -> Array<{ type: 'same' | 'add' | 'del', text: string, oldNo: number | null, newNo: number | null }>`. A removal comes before the addition that replaces it. Inputs with more than 4,000,000 table cells fall back to all removals then all additions.

- [ ] **Step 1: Create the stage branch and write the failing test**

Run: `cd /Users/mullaguri.thanuj/leetcode && git checkout -b folder-ui-stage-2 && git status --short | wc -l`
Expected: `Switched to a new branch 'folder-ui-stage-2'` and `0`.

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/diff.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffLines, splitLines } from '../public/diff.mjs';

const shape = (rows) => rows.map((r) => `${r.type === 'same' ? ' ' : r.type === 'add' ? '+' : '-'}${r.text}`);

test('splitLines handles empty text, a trailing newline and CRLF', () => {
  assert.deepEqual(splitLines(''), []);
  assert.deepEqual(splitLines('a\nb\n'), ['a', 'b']);
  assert.deepEqual(splitLines('a\r\nb'), ['a', 'b']);
  assert.deepEqual(splitLines('a\n\nb'), ['a', '', 'b']);
});

test('identical text is all unchanged lines with both line numbers', () => {
  const rows = diffLines('a\nb\n', 'a\nb\n');
  assert.deepEqual(shape(rows), [' a', ' b']);
  assert.deepEqual(rows.map((r) => [r.oldNo, r.newNo]), [[1, 1], [2, 2]]);
});

test('an inserted line is an add with no old line number', () => {
  const rows = diffLines('a\nc', 'a\nb\nc');
  assert.deepEqual(shape(rows), [' a', '+b', ' c']);
  assert.deepEqual(rows.map((r) => [r.oldNo, r.newNo]), [[1, 1], [null, 2], [2, 3]]);
});

test('a removed line is a del with no new line number', () => {
  const rows = diffLines('a\nb\nc', 'a\nc');
  assert.deepEqual(shape(rows), [' a', '-b', ' c']);
  assert.deepEqual(rows.map((r) => [r.oldNo, r.newNo]), [[1, 1], [2, null], [3, 2]]);
});

test('a changed line shows the removal before the addition', () => {
  assert.deepEqual(shape(diffLines('return a;\n', 'return b;\n')), ['-return a;', '+return b;']);
});

test('an empty side is all adds or all dels', () => {
  assert.deepEqual(shape(diffLines('', 'x\ny')), ['+x', '+y']);
  assert.deepEqual(shape(diffLines('x\ny', '')), ['-x', '-y']);
  assert.deepEqual(diffLines('', ''), []);
  assert.deepEqual(diffLines(null, null), []);
});

test('CRLF and LF versions of the same text have no differences', () => {
  assert.deepEqual(shape(diffLines('a\r\nb\r\n', 'a\nb\n')), [' a', ' b']);
});

test('the longest common subsequence is kept, so unchanged lines are never reported as removed and added', () => {
  assert.deepEqual(shape(diffLines('a\nb\nc\nd', 'b\nd\ne')), ['-a', ' b', '-c', ' d', '+e']);
});

test('keeping the old lines, then the new lines, reproduces each side, for pseudo-random inputs', () => {
  let seed = 7;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed;
  };
  const words = ['x', 'y', 'z', 'if (a) {', '}', 'return 0;'];
  const make = () => Array.from({ length: next() % 12 }, () => words[next() % words.length]);
  for (let round = 0; round < 200; round += 1) {
    const a = make();
    const b = make();
    const rows = diffLines(a.join('\n'), b.join('\n'));
    assert.deepEqual(rows.filter((r) => r.type !== 'add').map((r) => r.text), a);
    assert.deepEqual(rows.filter((r) => r.type !== 'del').map((r) => r.text), b);
  }
});

test('very large inputs fall back to remove-all then add-all instead of building a huge table', () => {
  const a = Array.from({ length: 2500 }, (_, i) => `old ${i}`).join('\n');
  const b = Array.from({ length: 2500 }, (_, i) => `new ${i}`).join('\n');
  const rows = diffLines(a, b);
  assert.equal(rows.length, 5000);
  assert.ok(rows.slice(0, 2500).every((r) => r.type === 'del'));
  assert.ok(rows.slice(2500).every((r) => r.type === 'add'));
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/diff.test.mjs"`
Expected: FAIL, `Cannot find module '/Users/mullaguri.thanuj/leetcode/tools/ui/public/diff.mjs'`.

- [ ] **Step 3: Write the minimal implementation**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/diff.mjs`

```js
// Line diff by longest common subsequence. Rows come back in display order.
const MAX_CELLS = 4_000_000;

export function splitLines(text) {
  if (text === '' || text === null || text === undefined) return [];
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

function middleOps(a, b) {
  if (a.length * b.length > MAX_CELLS) {
    return [...a.map((text) => ({ type: 'del', text })), ...b.map((text) => ({ type: 'add', text }))];
  }
  const n = a.length;
  const m = b.length;
  // lcs[i][j] is the length of the longest common subsequence of a[i..] and b[j..].
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ type: 'same', text: a[i] });
      i += 1;
      j += 1;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      ops.push({ type: 'del', text: a[i] });
      i += 1;
    } else {
      ops.push({ type: 'add', text: b[j] });
      j += 1;
    }
  }
  for (; i < n; i += 1) ops.push({ type: 'del', text: a[i] });
  for (; j < m; j += 1) ops.push({ type: 'add', text: b[j] });
  return ops;
}

export function diffLines(before, after) {
  const a = splitLines(before);
  const b = splitLines(after);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  const rows = [];
  let oldNo = 1;
  let newNo = 1;
  const push = (type, text) => {
    rows.push({ type, text, oldNo: type === 'add' ? null : oldNo, newNo: type === 'del' ? null : newNo });
    if (type !== 'add') oldNo += 1;
    if (type !== 'del') newNo += 1;
  };
  for (let k = 0; k < start; k += 1) push('same', a[k]);
  for (const op of middleOps(a.slice(start, endA), b.slice(start, endB))) push(op.type, op.text);
  for (let k = endA; k < a.length; k += 1) push('same', a[k]);
  return rows;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/diff.test.mjs"`
Expected: `ℹ pass 10`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: line differ for attempt replay"
```

---

### Task 2: The markdown renderer

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/markdown.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/markdown.test.mjs`

**Interfaces:**
- Consumes: `escapeHtml` from `public/render.mjs`.
- Produces: `renderMarkdown(text: string | null, { headingOffset = 3 } = {}) -> string` of HTML. Headings `#`..`######` become `h(min(6, offset + n))`. Supports paragraphs, bullet and numbered lists with nesting by indentation, fenced code, inline code, bold, italic, `http(s)` links, and `[[…/NNNN-slug/NOTES]]` wiki links (these become `#/problems/<slug>` anchors). Lines that are only an HTML comment are dropped. Every text span goes through `escapeHtml`; the only tags that can appear are `h1`-`h6`, `p`, `ul`, `ol`, `li`, `pre`, `code`, `strong`, `em` and `a`.

- [ ] **Step 1: Write the failing test**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/markdown.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown } from '../public/markdown.mjs';

const ALLOWED = /<\/?(h[1-6]|p|ul|ol|li|pre|code|strong|em)>|<a href="[^"<>]*" rel="noopener noreferrer">|<a href="#\/problems\/[a-z0-9-]+">|<\/a>/g;
const bare = (html) => html.replace(ALLOWED, '');

test('headings start below the page headings (a note title becomes h4) and never go past h6', () => {
  assert.equal(renderMarkdown('# Title'), '<h4>Title</h4>');
  assert.equal(renderMarkdown('## A\n### B\n#### C'), '<h5>A</h5><h6>B</h6><h6>C</h6>');
  assert.equal(renderMarkdown('# Title', { headingOffset: 1 }), '<h2>Title</h2>');
});

test('paragraphs join their lines and blank lines separate them', () => {
  assert.equal(renderMarkdown('one\ntwo\n\nthree'), '<p>one two</p><p>three</p>');
  assert.equal(renderMarkdown(''), '');
  assert.equal(renderMarkdown(null), '');
});

test('a hash without a space is text, not a heading', () => {
  assert.equal(renderMarkdown('#nope'), '<p>#nope</p>');
});

test('inline code, bold and italic', () => {
  assert.equal(
    renderMarkdown('use `a < b` and **bold** and *it*'),
    '<p>use <code>a &lt; b</code> and <strong>bold</strong> and <em>it</em></p>',
  );
});

test('stars in arithmetic are not italic', () => {
  assert.equal(renderMarkdown('2*10^9 and 3*10^9'), '<p>2*10^9 and 3*10^9</p>');
});

test('bullet lists nest by indentation and keep continuation lines', () => {
  assert.equal(
    renderMarkdown('- a\n  - b\n  - c\n- d\n  more'),
    '<ul><li>a<ul><li>b</li><li>c</li></ul></li><li>d more</li></ul>',
  );
});

test('numbered lists use ol', () => {
  assert.equal(renderMarkdown('1. one\n2. two'), '<ol><li>one</li><li>two</li></ol>');
});

test('fenced code is escaped and kept verbatim', () => {
  assert.equal(
    renderMarkdown('```java\nif (a < b) {\n  x();\n}\n```'),
    '<pre><code>if (a &lt; b) {\n  x();\n}</code></pre>',
  );
});

test('an unclosed fence runs to the end of the text', () => {
  assert.equal(renderMarkdown('```\na\nb'), '<pre><code>a\nb</code></pre>');
});

test('HTML comments on their own line are dropped', () => {
  assert.equal(renderMarkdown('<!-- GENERATED:START -->\n## Problems\n<!-- GENERATED:END -->'), '<h5>Problems</h5>');
});

test('http links become anchors; other schemes stay as literal text', () => {
  assert.equal(
    renderMarkdown('[LC](https://leetcode.com/problems/two-sum/)'),
    '<p><a href="https://leetcode.com/problems/two-sum/" rel="noopener noreferrer">LC</a></p>',
  );
  assert.equal(renderMarkdown('[x](javascript:alert(1))'), '<p>[x](javascript:alert(1))</p>');
  assert.equal(
    renderMarkdown('[x](https://a.b/"onmouseover="y)'),
    '<p><a href="https://a.b/&quot;onmouseover=&quot;y" rel="noopener noreferrer">x</a></p>',
  );
});

test('a wiki link to a problem note points at the problem page', () => {
  assert.equal(
    renderMarkdown('- [[arrays/easy/0001-two-sum/NOTES]] (Easy)'),
    '<ul><li><a href="#/problems/two-sum">0001-two-sum</a> (Easy)</li></ul>',
  );
  assert.equal(renderMarkdown('[[somewhere/else]]'), '<p>[[somewhere/else]]</p>');
});

test('raw HTML in any position is escaped, and only the allowed tags come out', () => {
  const evil = [
    '<script>alert(1)</script>',
    '# <img src=x onerror=alert(1)>',
    '- <iframe src="//evil"></iframe>',
    '**<b onmouseover=x>bold</b>**',
    '`<u>`',
    '```\n<svg onload=x>\n```',
    '[<i>a</i>](https://ok.example/)',
    '1. <a href="javascript:x">y</a>',
  ].join('\n\n');
  const html = renderMarkdown(evil);
  assert.doesNotMatch(bare(html), /</, `unexpected tag left in: ${html}`);
  assert.doesNotMatch(html, /<(script|img|iframe|svg|b|u|i)\b/i);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/markdown.test.mjs"`
Expected: FAIL, `Cannot find module '/Users/mullaguri.thanuj/leetcode/tools/ui/public/markdown.mjs'`.

- [ ] **Step 3: Write the minimal implementation**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/markdown.mjs`

```js
import { escapeHtml } from './render.mjs';

const FENCE = /^```\s*[\w+-]*\s*$/;
const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const COMMENT = /^\s*<!--.*-->\s*$/;
// code | [[wiki]] | [text](url) | **bold** | *italic* (not between word characters, so 2*10^9 stays text)
const TOKEN = /(`[^`\n]+`)|(\[\[[^\]\n]+\]\])|(\[[^\]\n]+\]\([^)\s]+\))|(\*\*[^*\n]+\*\*)|((?<![\w*])\*[^*\s](?:[^*\n]*[^*\s])?\*(?![\w*]))/g;

function link(token) {
  const m = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
  if (!m || !/^https?:\/\//i.test(m[2])) return escapeHtml(token);
  return `<a href="${escapeHtml(m[2])}" rel="noopener noreferrer">${escapeHtml(m[1])}</a>`;
}

function wikiLink(target) {
  const m = target.match(/(?:^|\/)(\d+-([a-z0-9-]+))\/NOTES$/);
  if (!m) return escapeHtml(`[[${target}]]`);
  return `<a href="#/problems/${m[2]}">${escapeHtml(m[1])}</a>`;
}

function inline(text) {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    out += escapeHtml(text.slice(last, m.index));
    const token = m[0];
    if (m[1]) out += `<code>${escapeHtml(token.slice(1, -1))}</code>`;
    else if (m[2]) out += wikiLink(token.slice(2, -2));
    else if (m[3]) out += link(token);
    else if (m[4]) out += `<strong>${inline(token.slice(2, -2))}</strong>`;
    else out += `<em>${inline(token.slice(1, -1))}</em>`;
    last = m.index + token.length;
  }
  return out + escapeHtml(text.slice(last));
}

// Renders items[pos.i..] that sit at `indent` or deeper; deeper items nest under the item before them.
function renderLevel(items, pos, indent) {
  const tag = items[pos.i].ordered ? 'ol' : 'ul';
  let html = `<${tag}>`;
  while (pos.i < items.length && items[pos.i].indent >= indent) {
    const item = items[pos.i];
    if (item.indent > indent) {
      html += `<li>${renderLevel(items, pos, item.indent)}</li>`;
      continue;
    }
    pos.i += 1;
    let inner = inline(item.text);
    if (pos.i < items.length && items[pos.i].indent > indent) inner += renderLevel(items, pos, items[pos.i].indent);
    html += `<li>${inner}</li>`;
  }
  return `${html}</${tag}>`;
}

function renderList(items) {
  const pos = { i: 0 };
  let html = '';
  while (pos.i < items.length) html += renderLevel(items, pos, items[pos.i].indent);
  return html;
}

export function renderMarkdown(text, { headingOffset = 3 } = {}) {
  const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '' || COMMENT.test(line)) {
      i += 1;
      continue;
    }
    if (FENCE.test(line)) {
      const body = [];
      i += 1;
      while (i < lines.length && !FENCE.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1;
      out.push(`<pre><code>${escapeHtml(body.join('\n'))}</code></pre>`);
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      const level = Math.min(6, headingOffset + heading[1].length);
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      i += 1;
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(LIST_ITEM);
        if (m) {
          items.push({ indent: m[1].replace(/\t/g, '    ').length, ordered: /\d/.test(m[2]), text: m[3] });
        } else if (items.length > 0 && /^\s+\S/.test(lines[i]) && !FENCE.test(lines[i])) {
          items[items.length - 1].text += ` ${lines[i].trim()}`;
        } else {
          break;
        }
        i += 1;
      }
      out.push(renderList(items));
      continue;
    }
    const paragraph = [];
    while (
      i < lines.length
      && lines[i].trim() !== ''
      && !COMMENT.test(lines[i])
      && !FENCE.test(lines[i])
      && !HEADING.test(lines[i])
      && !LIST_ITEM.test(lines[i])
    ) {
      paragraph.push(lines[i].trim());
      i += 1;
    }
    out.push(`<p>${inline(paragraph.join(' '))}</p>`);
  }
  return out.join('');
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/markdown.test.mjs"`
Expected: `ℹ pass 13`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: markdown renderer that escapes everything"
```

---

### Task 3: The problems reader

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/problems.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/problems.test.mjs`

**Interfaces:**
- Consumes: `makeJourney` (stage 1 fixture), `readJsonCached`, `readTextFile`, `reasonFor` from `lib/safe-read.mjs`, `assertInside` from `tools/sync/store.mjs`.
- Produces:
  - `readProblems(journeyRoot) -> { ok: true, skipped: number, items: Array<{ slug, number, title, difficulty, tags: string[], attempts: number, solved: boolean, lastVerdict: string|null, lastAt: string|null }> } | { ok: false, reason }`. Sorted by newest attempt first (problems never attempted last), then by number. `attempts` counts every synced submission, because the data cannot tell the two pipeline-test submissions from real ones.
  - `readProblem(journeyRoot, slug) -> { ok: true, problem: { slug, number, title, difficulty, tags, link }, attempts: Attempt[], notes: { ok: true, text, path } | { ok: false, reason } } | { ok: false, reason, notFound?: true }`. `attempts` are oldest first and carry no code.
  - `Attempt = { id, verdict, passed, total, runtimeDisplay, memoryDisplay, lang, at, failure: null | { input, actual, expected, error } }`. Text fields are clipped to 4000 characters plus `…`.
  - `readSubmission(journeyRoot, id) -> { ok: true, submission: Attempt & { slug, code } } | { ok: false, reason, notFound?: true }`.
  - `solvedSlugs(journeyRoot) -> string[]` (sorted slugs with at least one Accepted submission; used by stage 3).

- [ ] **Step 1: Write the failing test**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/problems.test.mjs`

```js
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/problems.test.mjs"`
Expected: FAIL, `Cannot find module '/Users/mullaguri.thanuj/leetcode/tools/ui/lib/problems.mjs'`.

- [ ] **Step 3: Write the minimal implementation**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/problems.mjs`

```js
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { assertInside } from '../../sync/store.mjs';
import { readJsonCached, readTextFile, reasonFor } from './safe-read.mjs';

const SLUG = /^[a-z0-9-]+$/;
const ID = /^\d+$/;
const CLIP = 4000;
const NOT_TOPIC_DIRS = new Set(['data', 'brain', 'tools', 'node_modules']);
const NOT_FOUND = { ok: false, reason: 'not found', notFound: true };

const clip = (value) => {
  if (typeof value !== 'string') return null;
  return value.length > CLIP ? `${value.slice(0, CLIP)}…` : value;
};

function isoFrom(timestamp) {
  const seconds = Number(timestamp);
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toISOString() : null;
}

const byTime = (a, b) => Number(a.timestamp ?? 0) - Number(b.timestamp ?? 0);

function readRecords(journeyRoot) {
  const dir = join(journeyRoot, 'data', 'submissions');
  let names;
  try {
    names = readdirSync(dir).filter((n) => /^\d+\.json$/.test(n));
  } catch {
    return [];
  }
  const records = [];
  for (const name of names) {
    const r = readJsonCached(join(dir, name));
    if (r.ok && r.value && typeof r.value === 'object') records.push(r.value);
  }
  return records;
}

function attemptSummary(s) {
  const verdict = s.statusDisplay || 'Pending';
  let failure = null;
  if (verdict !== 'Accepted') {
    const candidate = {
      input: clip(s.lastTestcase),
      actual: s.compileError ? null : clip(s.codeOutput),
      expected: clip(s.expectedOutput),
      error: clip(s.compileError ?? s.runtimeError),
    };
    if (Object.values(candidate).some((v) => v !== null)) failure = candidate;
  }
  return {
    id: String(s.id),
    verdict,
    passed: s.totalCorrect ?? null,
    total: s.totalTestcases ?? null,
    runtimeDisplay: s.runtimeDisplay ?? null,
    memoryDisplay: s.memoryDisplay ?? null,
    lang: s.lang ?? null,
    at: isoFrom(s.timestamp),
    failure,
  };
}

function meta(p) {
  const tags = Array.isArray(p.topicTags) ? p.topicTags : [];
  return {
    slug: p.titleSlug,
    number: String(p.frontendId ?? ''),
    title: typeof p.title === 'string' ? p.title : p.titleSlug,
    difficulty: p.difficulty ?? null,
    tags: tags.map((t) => t?.name).filter((n) => typeof n === 'string'),
  };
}

export function readProblems(journeyRoot) {
  const dir = join(journeyRoot, 'data', 'problems');
  let names;
  try {
    names = readdirSync(dir).filter((n) => n.endsWith('.json'));
  } catch (err) {
    return { ok: false, reason: reasonFor(err) };
  }
  const records = readRecords(journeyRoot);
  const items = [];
  let skipped = 0;
  for (const name of names) {
    const r = readJsonCached(join(dir, name));
    if (!r.ok || !r.value || !SLUG.test(String(r.value.titleSlug ?? ''))) {
      skipped += 1;
      continue;
    }
    const mine = records.filter((s) => s.titleSlug === r.value.titleSlug).sort(byTime);
    const last = mine[mine.length - 1];
    items.push({
      ...meta(r.value),
      attempts: mine.length,
      solved: mine.some((s) => s.statusDisplay === 'Accepted'),
      lastVerdict: last ? last.statusDisplay || 'Pending' : null,
      lastAt: last ? isoFrom(last.timestamp) : null,
    });
  }
  items.sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? '') || Number(a.number) - Number(b.number));
  return { ok: true, skipped, items };
}

function subdirs(path) {
  try {
    return readdirSync(path, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.') && !NOT_TOPIC_DIRS.has(d.name))
      .map((d) => d.name);
  } catch {
    return [];
  }
}

// <topic>/<difficulty>/<NNNN>-<slug>/NOTES.md, found by scanning, so no request text is ever joined into a path.
function readNotes(journeyRoot, number, slug) {
  if (!/^\d{1,6}$/.test(number)) return { ok: false, reason: 'no NOTES.md yet' };
  const folder = `${number.padStart(4, '0')}-${slug}`;
  for (const topic of subdirs(journeyRoot)) {
    for (const difficulty of subdirs(join(journeyRoot, topic))) {
      const file = join(journeyRoot, topic, difficulty, folder, 'NOTES.md');
      try {
        if (!statSync(file).isFile()) continue;
      } catch {
        continue;
      }
      const text = readTextFile(file);
      return text.ok ? { ok: true, text: text.value, path: relative(journeyRoot, file) } : { ok: false, reason: text.reason };
    }
  }
  return { ok: false, reason: 'no NOTES.md yet' };
}

export function readProblem(journeyRoot, slug) {
  if (typeof slug !== 'string' || !SLUG.test(slug)) return NOT_FOUND;
  const dir = join(journeyRoot, 'data', 'problems');
  const r = readJsonCached(assertInside(dir, join(dir, `${slug}.json`)));
  if (!r.ok) return { ok: false, reason: r.reason, notFound: r.reason === 'file not found' };
  const problem = meta(r.value);
  const attempts = readRecords(journeyRoot)
    .filter((s) => s.titleSlug === slug)
    .sort(byTime)
    .map(attemptSummary);
  return {
    ok: true,
    problem: { ...problem, link: `https://leetcode.com/problems/${slug}/` },
    attempts,
    notes: readNotes(journeyRoot, problem.number, slug),
  };
}

export function readSubmission(journeyRoot, id) {
  if (typeof id !== 'string' || !ID.test(id)) return NOT_FOUND;
  const dir = join(journeyRoot, 'data', 'submissions');
  const r = readJsonCached(assertInside(dir, join(dir, `${id}.json`)));
  if (!r.ok) return { ok: false, reason: r.reason, notFound: r.reason === 'file not found' };
  const s = r.value;
  return {
    ok: true,
    submission: { ...attemptSummary(s), slug: s.titleSlug ?? null, code: typeof s.code === 'string' ? s.code : '' },
  };
}

export function solvedSlugs(journeyRoot) {
  const slugs = readRecords(journeyRoot)
    .filter((s) => s.statusDisplay === 'Accepted' && typeof s.titleSlug === 'string')
    .map((s) => s.titleSlug);
  return [...new Set(slugs)].sort();
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/problems.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/no-writes.test.mjs"`
Expected: `ℹ pass 14`, `ℹ fail 0` (12 here plus the 2 guard tests; the guard now also scans `lib/problems.mjs`).

- [ ] **Step 5: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: problems, attempts and submission readers"
```

---

### Task 4: The three routes

**Files:**
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/handler.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler-problems.test.mjs`

**Interfaces:**
- Consumes: `readProblems`, `readProblem`, `readSubmission` (Task 3), `createHandler` (stage 1).
- Produces: `GET /api/problems`, `GET /api/problems/<slug>`, `GET /api/submissions/<id>`. All JSON. A reader result with `notFound: true` is answered with 404 and the same JSON; a list that cannot be read is still 200 with `ok: false`, like `/api/overview`. A path that does not match the slug or id pattern falls through to the existing 404.

- [ ] **Step 1: Write the failing test**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler-problems.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeJourney } from './support/journey-fixture.mjs';
import { createHandler } from '../lib/handler.mjs';

function setup() {
  const j = makeJourney();
  j.put('data/problems/two-sum.json', { frontendId: '1', title: 'Two Sum', titleSlug: 'two-sum', difficulty: 'Easy', topicTags: [] });
  j.put('data/submissions/101.json', {
    id: '101', titleSlug: 'two-sum', statusDisplay: 'Accepted', timestamp: '1800000000', totalCorrect: 66, totalTestcases: 66, code: 'class Solution {}',
  });
  const handle = createHandler({ journeyRoot: j.root, publicDir: j.root });
  const get = (url, method = 'GET') => handle({ method, url, headers: { host: '127.0.0.1:4173' } });
  return { get, j };
}

test('/api/problems returns the summaries as JSON', () => {
  const res = setup().get('/api/problems');
  assert.equal(res.status, 200);
  assert.match(res.headers['Content-Type'], /application\/json/);
  const body = JSON.parse(res.body);
  assert.equal(body.ok, true);
  assert.equal(body.items[0].slug, 'two-sum');
  assert.doesNotMatch(res.body, /class Solution/);
});

test('/api/problems/<slug> returns one problem, and 404 for an unknown or malformed slug', () => {
  const { get } = setup();
  const ok = get('/api/problems/two-sum');
  assert.equal(ok.status, 200);
  assert.equal(JSON.parse(ok.body).problem.title, 'Two Sum');
  assert.equal(get('/api/problems/nope').status, 404);
  assert.equal(JSON.parse(get('/api/problems/nope').body).notFound, true);
  assert.equal(get('/api/problems/Two_Sum').status, 404);
  assert.equal(get('/api/problems/..%2F..%2Fetc%2Fpasswd').status, 404);
  assert.equal(get('/api/problems/two-sum/extra').status, 404);
});

test('/api/submissions/<id> returns the code for digit ids only', () => {
  const { get } = setup();
  const ok = get('/api/submissions/101');
  assert.equal(ok.status, 200);
  assert.equal(JSON.parse(ok.body).submission.code, 'class Solution {}');
  assert.equal(get('/api/submissions/999').status, 404);
  assert.equal(get('/api/submissions/10a').status, 404);
  assert.equal(get('/api/submissions/..%2Fx').status, 404);
  assert.equal(get('/api/submissions/').status, 404);
});

test('the new routes are GET and HEAD only, and still check the Host header', () => {
  const { get } = setup();
  assert.equal(get('/api/problems', 'POST').status, 405);
  assert.equal(get('/api/problems', 'HEAD').status, 200);
  const rebound = createHandler({ journeyRoot: setup().j.root, publicDir: '/x' })({ method: 'GET', url: '/api/problems', headers: { host: 'evil.example' } });
  assert.equal(rebound.status, 421);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler-problems.test.mjs"`
Expected: FAIL; `/api/problems` currently answers 404, so the first assertion reports `404 !== 200`.

- [ ] **Step 3: Modify the handler**

Edit `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/handler.mjs`. Replace the import line

```text
import { readOverview } from './overview.mjs';
```

with

```text
import { readOverview } from './overview.mjs';
import { readProblem, readProblems, readSubmission } from './problems.mjs';
```

Replace the comment and the two route lines

```text
// Stage 1 routes: /api/overview, /api/stream and static files. Everything else under /api/ is 404.
```

with

```text
// Routes: /api/overview, /api/problems, /api/problems/<slug>, /api/submissions/<id>, /api/stream and static files.
// Everything else under /api/ is 404. Slugs and ids are matched by pattern here and again by the readers.
```

and insert these lines immediately before `if (pathname === '/api/stream')`:

```text
    if (pathname === '/api/problems') return json(200, readProblems(journeyRoot));
    const problem = pathname.match(PROBLEM_ROUTE);
    if (problem) {
      const result = readProblem(journeyRoot, problem[1]);
      return json(result.notFound ? 404 : 200, result);
    }
    const submission = pathname.match(SUBMISSION_ROUTE);
    if (submission) {
      const result = readSubmission(journeyRoot, submission[1]);
      return json(result.notFound ? 404 : 200, result);
    }
```

Add these constants after `const HOSTS = ...`:

```text
const PROBLEM_ROUTE = /^\/api\/problems\/([a-z0-9-]+)$/;
const SUBMISSION_ROUTE = /^\/api\/submissions\/(\d+)$/;
```

and this helper after the `notFound` definition:

```text
const json = (status, value) => reply(status, { 'Content-Type': JSON_TYPE }, JSON.stringify(value));
```

Then edit the stage 1 test `/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler.test.mjs`, which pinned these routes as 404. Rename the test `unknown routes, disallowed extensions and the stage-2 routes answer 404` to `unknown routes, disallowed extensions and the stage-3 route answer 404`, and delete the line `  assert.equal(get(handle, '/api/problems').status, 404);` (keep the `/api/submissions/1` and `/api/brain` lines: an unknown id is still 404, and `/api/brain` is built in stage 3).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler-problems.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/no-writes.test.mjs"`
Expected: `ℹ tests 13`, `ℹ pass 13`, `ℹ fail 0` (the stage 1 handler tests still pass: unknown `/api/` paths are still 404).

- [ ] **Step 5: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: problems and submission routes"
```

---

### Task 5: Router, tab bar and the Problems renderers

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/route.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/render-problems.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/page.mjs`
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/render.mjs`
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/a11y.test.mjs`
- Test: `route.test.mjs`, `tabs.test.mjs`, `render-problems.test.mjs`, `page.test.mjs` (all in `/Users/mullaguri.thanuj/leetcode/tools/ui/test/`)

**Interfaces:**
- Consumes: `diffLines`, `splitLines` (Task 1), `renderMarkdown` (Task 2), the reader result shapes (Task 3), `escapeHtml`, `renderStatusStrip`, `renderOverview` (stage 1).
- Produces:
  - `route.mjs`: `parseRoute(hash) -> { view: 'progress' } | { view: 'problems' } | { view: 'problem', slug, attempt: string|null } | null` (`null` for fragments that are not routes, such as `#main`; an empty hash or `#/` is Progress); `routeKey(route) -> string` (`'problem:<slug>'` for a problem, else the view name); `problemHref(slug, attempt?) -> '#/problems/<slug>[/<attempt>]'`.
  - `render.mjs` additions: `renderTabs(view) -> '<nav aria-label="Views">…'` (a `problem` view marks the Problems tab current); `renderFrame({ overview, live, view, before, body }) -> string` (strip, tabs, `before`, then `<main id="main" tabindex="-1"><h1>LeetCode journey</h1>` + body); `panelError` and `symbolFor` become exports. `renderOverview` keeps its signature and output, plus the tab bar.
  - `render-problems.mjs`: `renderProblemsTable(problems)`, `pickAttempt(attempts, wantedId) -> { index, attempt, previous, next } | null`, `codeRows(code, previousCode)`, `renderProblemView({ detail, wantedId, selected, previous })`, `renderProblemsPage({ overview, problems, live })`, `renderProblemPage({ overview, detail, wantedId, selected, previous, live })`.
  - `page.mjs`: `renderPage(state, route, { live }) -> string` where `state = { overview, problems, detail, selected, previous }`; `pageTitle(route, state) -> string`.

- [ ] **Step 1: Write the failing tests**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/route.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, problemHref, routeKey } from '../public/route.mjs';

test('an empty hash, # and #/ are the Progress view', () => {
  for (const hash of ['', '#', '#/', undefined]) assert.deepEqual(parseRoute(hash), { view: 'progress' }, String(hash));
});

test('#/problems is the list and #/problems/<slug>[/<id>] is one problem', () => {
  assert.deepEqual(parseRoute('#/problems'), { view: 'problems' });
  assert.deepEqual(parseRoute('#/problems/two-sum'), { view: 'problem', slug: 'two-sum', attempt: null });
  assert.deepEqual(parseRoute('#/problems/two-sum/2228813361'), { view: 'problem', slug: 'two-sum', attempt: '2228813361' });
});

test('a malformed slug or attempt id never reaches the page', () => {
  assert.deepEqual(parseRoute('#/problems/Two_Sum'), { view: 'progress' });
  assert.deepEqual(parseRoute('#/problems/../x'), { view: 'progress' });
  assert.deepEqual(parseRoute('#/problems/two-sum/abc'), { view: 'problem', slug: 'two-sum', attempt: null });
});

test('fragments that are not routes (skip link, in-page anchors) are null', () => {
  assert.equal(parseRoute('#main'), null);
  assert.equal(parseRoute('#h-review'), null);
});

test('routeKey ignores which attempt is selected, and problemHref builds hashes', () => {
  assert.equal(routeKey({ view: 'problem', slug: 'a', attempt: '1' }), routeKey({ view: 'problem', slug: 'a', attempt: '2' }));
  assert.notEqual(routeKey({ view: 'problem', slug: 'a', attempt: null }), routeKey({ view: 'problem', slug: 'b', attempt: null }));
  assert.equal(routeKey({ view: 'problems' }), 'problems');
  assert.equal(problemHref('two-sum'), '#/problems/two-sum');
  assert.equal(problemHref('two-sum', '55'), '#/problems/two-sum/55');
});
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/tabs.test.mjs`

```js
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
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/render-problems.test.mjs`

```js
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
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/page.test.mjs`

```js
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/route.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/tabs.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/render-problems.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/page.test.mjs"`
Expected: every file fails with `Cannot find module` or `does not provide an export named`.

- [ ] **Step 3: Write the router**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/route.mjs`

```js
const SLUG = /^[a-z0-9-]+$/;
const ID = /^\d+$/;

// null means "this hash is not a route" (the skip link, an in-page anchor): the caller keeps the current view.
export function parseRoute(hash) {
  const text = String(hash ?? '');
  if (text !== '' && text !== '#' && !text.startsWith('#/')) return null;
  const parts = text.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'problems') {
    if (parts.length === 1) return { view: 'problems' };
    if (SLUG.test(parts[1])) return { view: 'problem', slug: parts[1], attempt: ID.test(parts[2] ?? '') ? parts[2] : null };
  }
  return { view: 'progress' };
}

export const routeKey = (route) => (route.view === 'problem' ? `problem:${route.slug}` : route.view);

export const problemHref = (slug, attempt = null) => (attempt ? `#/problems/${slug}/${attempt}` : `#/problems/${slug}`);
```

- [ ] **Step 4: Modify `render.mjs`**

Edit `/Users/mullaguri.thanuj/leetcode/tools/ui/public/render.mjs`.

Change `const panelError = ` to `export const panelError = ` and `const symbolFor = ` to `export const symbolFor = `.

Replace the whole `renderOverview` function (from `export function renderOverview` to the end of the file) with:

```text
const MAIN_OPEN = '<main id="main" tabindex="-1"><h1>LeetCode journey</h1>';
const TABS = [['progress', 'Progress', '#/'], ['problems', 'Problems', '#/problems']];

export function renderTabs(view) {
  const active = view === 'problem' ? 'problems' : view;
  const links = TABS.map(([id, name, href]) => `<li><a href="${href}"${id === active ? ' aria-current="page"' : ''}>${e(name)}</a></li>`).join('');
  return `<nav aria-label="Views"><ul>${links}</ul></nav>`;
}

// The status strip, the tab bar, `before`, then one main landmark around the view's panels.
export function renderFrame({ overview, live = true, view, before = '', body }) {
  if (!overview) return `${MAIN_OPEN}<p class="panel-error">Could not reach the server. Is it still running?</p></main>`;
  return [renderStatusStrip(overview, live), renderTabs(view), before, MAIN_OPEN, body, '</main>'].join('');
}

export function renderOverview(overview, { live = true } = {}) {
  const body = overview
    ? [
      `<section class="panel wide" aria-labelledby="h-progress"><h2 id="h-progress">Progress</h2>${renderProgress(overview.progress)}</section>`,
      `<section class="panel" aria-labelledby="h-review"><h2 id="h-review">Review queue</h2>${renderReviewQueue(overview.progress, overview.today)}</section>`,
      `<section class="panel" aria-labelledby="h-recent"><h2 id="h-recent">Recent submissions</h2>${renderRecent(overview.recent)}</section>`,
      `<section class="panel wide" aria-labelledby="h-journey"><h2 id="h-journey">Journey</h2>${renderTimeline(overview.journey)}</section>`,
    ].join('')
    : '';
  return renderFrame({ overview, live, view: 'progress', before: renderSectionNav(), body });
}
```

- [ ] **Step 5: Write the Problems renderers**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/render-problems.mjs`

```js
import { diffLines, splitLines } from './diff.mjs';
import { renderMarkdown } from './markdown.mjs';
import { escapeHtml, panelError, renderFrame, symbolFor } from './render.mjs';
import { problemHref } from './route.mjs';

const e = escapeHtml;
const when = (iso) => (iso ? `${iso.slice(0, 16).replace('T', ' ')} UTC` : '');
const BACK = '<p><a href="#/problems">← All problems</a></p>';
const GUTTER = { same: ' ', add: '+', del: '-' };

export function renderProblemsTable(problems) {
  if (!problems || !problems.ok) return panelError('the problems', problems?.reason ?? 'no data');
  if (problems.items.length === 0) return '<p class="muted">No problems synced yet.</p>';
  const rows = problems.items.map((p) => {
    const status = p.solved ? '<span aria-hidden="true">✔</span> Solved' : '<span aria-hidden="true">–</span> Not solved';
    const last = p.lastAt ? `${e(p.lastVerdict)} <span class="muted">${e(when(p.lastAt))}</span>` : '<span class="muted">none</span>';
    return `<tr><td>${e(p.number)}</td><td><a href="${e(problemHref(p.slug))}">${e(p.title)}</a></td><td>${e(p.difficulty ?? '')}</td><td>${e(p.tags.join(', '))}</td><td>${Number(p.attempts)}</td><td>${status}</td><td>${last}</td></tr>`;
  });
  const heads = ['#', 'Problem', 'Difficulty', 'Tags', 'Attempts', 'Status', 'Last attempt'].map((h) => `<th scope="col">${h}</th>`).join('');
  return `<div class="table-wrap" role="region" aria-label="Problems table" tabindex="0"><table><caption class="sr-only">Problems and your attempts</caption><thead><tr>${heads}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

// The attempt to show: the wanted id when it exists, otherwise the newest.
export function pickAttempt(attempts, wantedId) {
  if (!Array.isArray(attempts) || attempts.length === 0) return null;
  const found = attempts.findIndex((a) => a.id === wantedId);
  const index = found >= 0 ? found : attempts.length - 1;
  return { index, attempt: attempts[index], previous: attempts[index - 1] ?? null, next: attempts[index + 1] ?? null };
}

export function codeRows(code, previousCode) {
  if (typeof previousCode !== 'string') return splitLines(code).map((text) => ({ type: 'same', text }));
  return diffLines(previousCode, code);
}

function renderPassBar(passed, total) {
  if (!total) return '';
  const done = Math.min(Math.max(Number(passed ?? 0), 0), total);
  const width = Math.round((done / total) * 100);
  return `<svg class="bar passbar" viewBox="0 0 100 10" role="img" aria-label="${done} of ${Number(total)} tests passed"><rect class="track" width="100" height="10"/><rect class="fill" width="${width}" height="10"/></svg>`;
}

function renderStrip(slug, attempts, selectedIndex) {
  const items = attempts.map((a, i) => {
    const current = i === selectedIndex ? ' aria-current="true"' : '';
    const tests = a.total ? `${a.passed ?? 0}/${a.total} tests` : '';
    const runtime = a.runtimeDisplay && a.runtimeDisplay !== 'N/A' ? a.runtimeDisplay : '';
    const meta = [tests, runtime, when(a.at)].filter(Boolean).join(' · ');
    return `<li><a href="${e(problemHref(slug, a.id))}"${current}><span class="attempt-no">Attempt ${i + 1}</span> <span class="verdict"><span aria-hidden="true">${symbolFor(a.verdict)}</span> ${e(a.verdict)}</span> ${renderPassBar(a.passed, a.total)} <span class="muted">${e(meta)}</span></a></li>`;
  });
  return `<ol class="attempts">${items.join('')}</ol>`;
}

function renderFailure(failure) {
  if (!failure) return '';
  const row = (label, value) => (value === null ? '' : `<div><dt>${label}</dt><dd><pre>${e(value)}</pre></dd></div>`);
  return `<dl class="failure">${row('Error', failure.error)}${row('Input', failure.input)}${row('Your output', failure.actual)}${row('Expected output', failure.expected)}</dl>`;
}

function renderCode(submission, previous, number) {
  const rows = codeRows(submission.code, previous?.code);
  const lines = rows.map((r) => `<span class="line line-${r.type}"><span class="gutter">${GUTTER[r.type]}</span>${e(r.text)}</span>`);
  const label = previous ? `Code for attempt ${number}, changes since attempt ${number - 1}` : `Code for attempt ${number}`;
  const legend = previous ? '<p class="muted">Lines marked + were added and lines marked - were removed since the previous attempt.</p>' : '';
  return `${legend}<div class="code-region" role="region" aria-label="${label}" tabindex="0"><pre class="code">${lines.join('')}</pre></div>`;
}

function renderAttempts(slug, attempts, wantedId, selected, previous) {
  if (attempts.length === 0) {
    return '<section class="panel wide" aria-labelledby="h-attempts"><h3 id="h-attempts">Attempts</h3><p class="muted">No submissions synced for this problem yet.</p></section>';
  }
  const pick = pickAttempt(attempts, wantedId);
  const a = pick.attempt;
  const links = [
    pick.previous ? `<a rel="prev" href="${e(problemHref(slug, pick.previous.id))}">← Previous attempt</a>` : '',
    pick.next ? `<a rel="next" href="${e(problemHref(slug, pick.next.id))}">Next attempt →</a>` : '',
  ].filter(Boolean).join(' ');
  const stepper = links ? `<p class="stepper">${links} <span class="muted">(the left and right arrow keys also step)</span></p>` : '';
  const heading = `<h4>Attempt ${pick.index + 1} of ${attempts.length}: <span class="verdict"><span aria-hidden="true">${symbolFor(a.verdict)}</span> ${e(a.verdict)}</span></h4>`;
  let code;
  if (selected?.ok && selected.submission.id === a.id) {
    const before = previous?.ok && pick.previous && previous.submission.id === pick.previous.id ? previous.submission : null;
    code = renderCode(selected.submission, before, pick.index + 1);
  } else {
    code = panelError('the code', selected?.reason ?? 'no data');
  }
  return `<section class="panel wide" aria-labelledby="h-attempts"><h3 id="h-attempts">Attempts</h3>${renderStrip(slug, attempts, pick.index)}${stepper}${heading}${renderFailure(a.failure)}${code}</section>`;
}

function renderNotes(notes) {
  let body;
  if (!notes) body = panelError('the notes', 'no data');
  else if (notes.ok) body = `<div class="notes">${renderMarkdown(notes.text)}</div>`;
  else body = `<p class="muted">${e(notes.reason)}</p>`;
  return `<section class="panel wide" aria-labelledby="h-notes"><h3 id="h-notes">Notes</h3>${body}</section>`;
}

export function renderProblemView({ detail, wantedId, selected, previous }) {
  if (!detail || !detail.ok) {
    return `<section class="panel wide" aria-labelledby="h-problem"><h2 id="h-problem">Problem</h2>${BACK}${panelError('this problem', detail?.reason ?? 'no data')}</section>`;
  }
  const { problem, attempts, notes } = detail;
  const facts = [problem.difficulty, problem.tags.join(', ')].filter(Boolean).join(' · ');
  const head = `<section class="panel wide" aria-labelledby="h-problem">${BACK}<h2 id="h-problem">${e(problem.number)}. ${e(problem.title)}</h2><p class="muted">${e(facts)}${facts ? ' · ' : ''}<a href="${e(problem.link)}">Open on LeetCode</a></p></section>`;
  return head + renderAttempts(problem.slug, attempts, wantedId, selected, previous) + renderNotes(notes);
}

export function renderProblemsPage({ overview, problems, live }) {
  const body = `<section class="panel wide" aria-labelledby="h-problems"><h2 id="h-problems">Problems</h2>${renderProblemsTable(problems)}</section>`;
  return renderFrame({ overview, live, view: 'problems', body });
}

export function renderProblemPage({ overview, detail, wantedId, selected, previous, live }) {
  return renderFrame({ overview, live, view: 'problem', body: renderProblemView({ detail, wantedId, selected, previous }) });
}
```

- [ ] **Step 6: Write the page dispatcher**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/page.mjs`

```js
import { renderOverview } from './render.mjs';
import { renderProblemPage, renderProblemsPage } from './render-problems.mjs';

const BASE = 'LeetCode journey';

export function renderPage(state, route, { live = true } = {}) {
  const { overview } = state;
  if (route.view === 'problems') return renderProblemsPage({ overview, problems: state.problems, live });
  if (route.view === 'problem') {
    // Data fetched for another problem is never shown under this route.
    const detail = state.detail?.ok && state.detail.problem.slug !== route.slug ? null : state.detail;
    return renderProblemPage({ overview, detail, wantedId: route.attempt, selected: state.selected, previous: state.previous, live });
  }
  return renderOverview(overview, { live });
}

export function pageTitle(route, state) {
  if (route.view === 'problems') return `Problems · ${BASE}`;
  if (route.view === 'problem') {
    const problem = state.detail?.ok ? state.detail.problem : null;
    return `${problem ? `${problem.number}. ${problem.title}` : 'Problem'} · ${BASE}`;
  }
  return BASE;
}
```

- [ ] **Step 7: Update the navigation test in `a11y.test.mjs`**

Edit `/Users/mullaguri.thanuj/leetcode/tools/ui/test/a11y.test.mjs`. In the test named `one labelled nav landmark links to every section, and every link target exists`, replace

```text
  assert.equal(html.split('<nav').length - 1, 1);
```

with

```text
  assert.equal(html.split('<nav').length - 1, 2);
  assert.ok(html.includes('<nav aria-label="Views">'));
```

and rename the test to `the Sections nav links to every section, and every link target exists`.

Append this test at the end of the file:

```text
test('code-line tints keep the text at 7:1 in both themes', () => {
  for (const [label, theme] of [['light', light], ['dark', dark]]) {
    for (const bg of ['add', 'del']) {
      assert.match(theme[bg] ?? '', /^#[0-9a-f]{6}$/i, `${label} --${bg}`);
      const ratio = contrast(theme.text, theme[bg]);
      assert.ok(ratio >= 7, `${label}: --text on --${bg} is ${ratio.toFixed(2)}:1`);
    }
  }
});
```

- [ ] **Step 8: Add the two theme colors**

Edit `/Users/mullaguri.thanuj/leetcode/tools/ui/public/styles.css`. In the light `:root` block add after `--track: #e3e5e8;`:

```text
  --add: #e1f3e5;
  --del: #fbe4e2;
```

and in the dark block add after its `--track: #2c3036;`:

```text
    --add: #1c3a27;
    --del: #4b2724;
```

- [ ] **Step 9: Run the tests to verify they pass**

Run: `node --test $(ls /Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs | grep -v server.test.mjs)`
Expected: `ℹ tests 130`, `ℹ pass 130`, `ℹ fail 0`. Every stage 1 test still passes (the Progress page output is unchanged apart from the tab bar).

- [ ] **Step 10: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: hash router, tab bar and the Problems and replay renderers"
```

---

### Task 6: Wire the page, style it, and check it in a browser

**Files:**
- Modify (rewrite): `/Users/mullaguri.thanuj/leetcode/tools/ui/public/app.mjs`
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/styles.css`

**Interfaces:**
- Consumes: `renderPage`, `pageTitle` (Task 5), `pickAttempt`, `parseRoute`, `routeKey`, `statusSummary`.
- Produces: the working Problems tab. `app.mjs` is browser-only code with no unit tests; it is verified in a browser.

- [ ] **Step 1: Rewrite `app.mjs`**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/app.mjs`

```js
import { pageTitle, renderPage } from './page.mjs';
import { statusSummary } from './render.mjs';
import { pickAttempt } from './render-problems.mjs';
import { parseRoute, routeKey } from './route.mjs';

const root = document.getElementById('app');
const announcer = document.getElementById('status-announce');
const state = { overview: null, problems: null, detail: null, selected: null, previous: null };
let route = parseRoute(location.hash) ?? { view: 'progress' };
let live = false;
let settled = false; // stays false until the stream has opened or failed once, so the first paint is not announced twice
let announced = '';

function announce() {
  if (!settled) return;
  const { overview } = state;
  const text = overview ? statusSummary(overview.status, overview.alerts, live).announce : 'could not reach the server';
  if (text === announced) return;
  announced = text;
  announcer.textContent = text;
}

function draw() {
  root.innerHTML = renderPage(state, route, { live });
  document.title = pageTitle(route, state);
  announce();
}

// A 404 still carries a JSON reason the page can show; any other failure is "no data".
async function getJson(url) {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    const body = await res.json();
    return res.ok || res.status === 404 ? body : null;
  } catch {
    return null;
  }
}

// Fetches what the current route needs and draws it. Returns false when the user moved on meanwhile.
async function load() {
  const wanted = route;
  state.overview = await getJson('/api/overview');
  if (wanted.view === 'problems') state.problems = await getJson('/api/problems');
  if (wanted.view === 'problem') {
    state.detail = await getJson(`/api/problems/${wanted.slug}`);
    const pick = state.detail?.ok ? pickAttempt(state.detail.attempts, wanted.attempt) : null;
    state.selected = pick ? await getJson(`/api/submissions/${pick.attempt.id}`) : null;
    state.previous = pick?.previous ? await getJson(`/api/submissions/${pick.previous.id}`) : null;
  }
  if (wanted !== route) return false;
  draw();
  return true;
}

function connect() {
  const source = new EventSource('/api/stream');
  source.onopen = () => {
    live = true;
    settled = true;
    load();
  };
  source.onmessage = (event) => {
    try {
      if (JSON.parse(event.data).type === 'changed') load();
    } catch {
      // ignore a malformed message
    }
  };
  source.onerror = () => {
    live = false;
    settled = true;
    draw();
  };
}

window.addEventListener('hashchange', async () => {
  const next = parseRoute(location.hash);
  if (next === null || JSON.stringify(next) === JSON.stringify(route)) return;
  const viewChanged = routeKey(next) !== routeKey(route);
  route = next;
  if ((await load()) && viewChanged) document.getElementById('main')?.focus();
});

// The skip link moves focus itself, so the hash (and with it the current view) is left alone.
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a.skip-link');
  if (!link) return;
  event.preventDefault();
  document.getElementById('main')?.focus();
});

// Left and right arrows step through attempts, except while a scrollable code region has focus.
document.addEventListener('keydown', (event) => {
  if (route.view !== 'problem' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  if (event.target.closest?.('.code-region, .table-wrap')) return;
  const link = document.querySelector(event.key === 'ArrowLeft' ? 'a[rel="prev"]' : 'a[rel="next"]');
  if (!link) return;
  event.preventDefault();
  location.hash = link.getAttribute('href');
});

window.addEventListener('focus', load);
load();
connect();
```

- [ ] **Step 2: Add the styles**

Append to `/Users/mullaguri.thanuj/leetcode/tools/ui/public/styles.css` (before the final `@media (max-width: 760px)` block, or after it; order does not matter for these rules):

```css
nav[aria-label="Views"] { padding: 0.5rem 1.25rem 0; }
nav[aria-label="Views"] ul { list-style: none; display: flex; gap: 1.25rem; margin: 0; padding: 0; border-bottom: 1px solid var(--line); }
nav[aria-label="Views"] a { display: inline-block; padding: 0.35rem 0.1rem; color: var(--text); text-decoration: none; border-bottom: 3px solid transparent; }
nav[aria-label="Views"] a:hover { text-decoration: underline; }
nav[aria-label="Views"] a[aria-current="page"] { font-weight: 600; border-bottom-color: var(--text); }

main a { color: var(--text); text-decoration: underline; }

.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: 0.4rem 0.6rem; border-top: 1px solid var(--line); vertical-align: top; }
thead th { border-top: 0; color: var(--muted); font-weight: 600; }

.attempts { list-style: none; display: flex; flex-direction: column; gap: 0.25rem; margin: 0.5rem 0; padding: 0; }
.attempts a { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.75rem; padding: 0.35rem 0.6rem; border: 1px solid var(--line); border-radius: 6px; text-decoration: none; }
.attempts a:hover { border-color: var(--text); }
.attempts a[aria-current="true"] { border: 2px solid var(--text); font-weight: 600; }
.passbar { width: 6rem; flex: none; }
.stepper { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; }

.failure { margin: 0.5rem 0; }
.failure dt { margin-top: 0.4rem; font-weight: 600; }
.failure dd { margin: 0; }

.code-region { overflow: auto; border: 1px solid var(--line); border-radius: 6px; }
.code { margin: 0; padding: 0.5rem 0; font: 13px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace; white-space: pre; }
.line { display: block; padding: 0 0.75rem; }
.line-add { background: var(--add); }
.line-del { background: var(--del); }
.gutter { display: inline-block; width: 1.5ch; user-select: none; }

.notes h4, .notes h5, .notes h6 { margin: 1rem 0 0.4rem; }
.notes p, .notes ul, .notes ol { margin: 0.4rem 0; }
.notes pre { padding: 0.5rem; border: 1px solid var(--line); border-radius: 6px; overflow: auto; }
```

- [ ] **Step 3: Run the whole non-socket suite**

Run: `node --test $(ls /Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs | grep -v server.test.mjs)`
Expected: `ℹ tests 130`, `ℹ pass 130`, `ℹ fail 0` (`app.mjs` has no unit tests; `node --check /Users/mullaguri.thanuj/leetcode/tools/ui/public/app.mjs` must also print nothing).

- [ ] **Step 4: Ask the user to restart the server (the new routes live in `lib/`, which is loaded once at start)**

Ask as a single-select question: "I changed the server code, so it has to be restarted. In the terminal where it runs, press Ctrl-C and run `/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode/tools/ui/server.mjs`. Is it running again?" with options "Done, it's running" and "Not done". Do not start or stop the user's server yourself.

- [ ] **Step 5: Check the page in a browser (devx-a11y browser tools)**

Navigate to `http://127.0.0.1:4173/#/problems`, take a screenshot and read the page snapshot. Confirm: the tab bar shows Problems as current, the table lists Two Sum and the 3942 problem with attempt counts, and `/favicon.ico` is the only console error.

Then navigate to `http://127.0.0.1:4173/#/problems/two-sum` and confirm: five attempts are listed oldest first, the newest is marked current, the Wrong Answer and Compile Error attempts show their failing case or error, the code region shows a diff with `+` and `-` gutters against the previous attempt, the notes render under an h3 "Notes", and no raw `<script` or markdown syntax such as `**` or backticks appears in the notes.

Click "← Previous attempt" and confirm the hash changes to the previous attempt and the code and failure panels change. Press the right arrow key with focus on the page and confirm it steps forward.

Also load `http://127.0.0.1:4173/#/problems/nope` and confirm it shows "Couldn't read this problem" with a link back, and that following the skip link on the problem page keeps the view (the hash does not change).

Record anything that looks wrong and fix it in `styles.css` or the renderers, with a test first for renderer changes.

- [ ] **Step 6: Run the accessibility scan and keyboard audit on the two new pages**

Use `site: "leetcode-journey"` for every call. Scan `http://127.0.0.1:4173/#/problems` and `http://127.0.0.1:4173/#/problems/two-sum` with `scan_page`; for each rule that fails, call `get_rule_context` before changing source. Run `audit_keyboard` on the problem page after a fresh navigation. Fix violations, re-scan once, and report the scores. Remove the browser tool's output folder `/Users/mullaguri.thanuj/leetcode/.playwright-mcp` before committing; it must never be committed.

- [ ] **Step 7: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: Problems tab wiring, keyboard stepping and styles"
```

---

### Task 7: Docs, full verification and handoff

**Files:**
- Modify: `/Users/mullaguri.thanuj/leetcode/CLAUDE.md`
- Modify: `/Users/mullaguri.thanuj/leetcode/JOURNEY.md`

- [ ] **Step 1: Update `CLAUDE.md`**

In the "Folder UI" bullet, after the sentence ending `and opens \`http://127.0.0.1:4173/\` (\`UI_PORT\` overrides the port).`, insert: ` It has a Progress tab and a Problems tab (the problem list, and per problem the attempt replay with line diffs and the rendered \`NOTES.md\`). After changing anything under \`tools/ui/lib/\`, the user restarts the server, because those modules load once at start.`

- [ ] **Step 2: Add a `JOURNEY.md` entry**

Add under the existing "2026-12-31 (tooling): folder UI, stage 1" entry a new `## 2026-12-31 (tooling): folder UI, stage 2 (Problems tab)` section with: what was built (the three routes, the differ, the markdown renderer, the router and tabs, the replay page), the verified counts (the exact `ℹ tests/pass/fail` lines from the run in Step 3, and which tests the user ran), the browser check results and accessibility scores from Task 6, anything that went wrong, and what is pending.

- [ ] **Step 3: Full verification**

Run in the sandbox: `node --test $(ls /Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs | grep -v server.test.mjs)` and report the three `ℹ` lines.

Ask the user to run, in their own terminal, and paste the `ℹ tests/pass/fail` lines (expect `ℹ tests 133`, `ℹ pass 133`, `ℹ fail 0`: the 130 above plus the 3 socket tests):

`node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs"`

Never write that the socket tests pass before seeing the pasted output.

- [ ] **Step 4: Commit, then finish the branch**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add CLAUDE.md JOURNEY.md && git commit -q -m "docs: stage 2 (Problems tab) in CLAUDE.md and JOURNEY.md"
```

After the user's pasted run shows no failures, use superpowers:finishing-a-development-branch. The repo has no remote, so the choices are a local fast-forward merge into `main` or leaving the branch; the user decides.
