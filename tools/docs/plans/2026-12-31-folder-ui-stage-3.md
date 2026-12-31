# Folder UI, Stage 3 (Brain tab) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Brain tab on the read-only folder UI: an SVG graph of problems and patterns, the pattern notes, and a read-only view of the prerequisite edges, with a "drafted, awaiting your approval" marker for edges Claude has proposed.

**Architecture:** Same shape as stages 1 and 2. A read-only reader (`lib/brain.mjs`) feeds one new route. Page logic stays pure and importable by Node: a deterministic layered layout (`public/graph-layout.mjs`) and the Brain renderers (`public/render-brain.mjs`, hand-drawn SVG with links as nodes plus plain-text lists as the accessible equivalent). Approved edges come from `brain/prerequisites.md` through the builder's own `parsePrerequisites`, so the UI can never show an edge the builder would not count.

**Tech Stack:** Node 26 (`/opt/homebrew/bin/node`), `node:http`, `node:fs`, `node:test`, plain HTML/CSS/ES modules. No npm dependencies, no `package.json`, no build step.

**Spec:** `/Users/mullaguri.thanuj/leetcode/tools/docs/specs/2026-12-31-folder-ui-design.md` (sections Routes, Data sources, Drafted prerequisite edges, Views item 3, Build stages item 3).

**Builds on:** stages 1 and 2, merged into `main`. Stage 2's plan is `/Users/mullaguri.thanuj/leetcode/tools/docs/plans/2026-12-31-folder-ui-stage-2.md`; this plan uses its `lib/problems.mjs` (`solvedSlugs`), `public/markdown.mjs`, `public/route.mjs`, `public/render.mjs` (`renderFrame`, `renderTabs`, `panelError`) and `public/page.mjs`. Do not start this plan until stage 2 is merged.

**Dry run:** every code block in tasks 1-6 was extracted into a scratch git worktree that already had stage 2 applied, and run before this plan was offered for approval. That run had a base of 130 tests from stage 2, and predicted 168 non-socket UI tests (171 with the 3 socket tests). The real build, on the true stage 2 base of 133, measured 173 (176 with the 3 socket tests). Mutations of the edge styles, the draft parser, the graph cleaning and the layout's self-edge guard are each caught by a test (two weak tests were found that way and strengthened), and the Brain page rendered from the real `brain/` folder with no panel errors. The browser steps (Task 6) and the user's socket-test run have not happened yet.

## Scope of this plan

In: `/api/brain`, the Brain tab (graph, pattern list, pattern notes, prerequisites with drafts), the pinning test for the `- draft:` convention in the sync suite, `CLAUDE.md`, the spec status line and `JOURNEY.md`. **Not in this plan:** any way to approve or reject an edge from the page (approval stays in chat), drawing the `similar` edges between problems, search, dragging nodes.

## Global Constraints

- Node ES modules (`.mjs`), no npm dependencies, no `package.json`, no build step.
- Listens on `127.0.0.1` only (default port 4173, `UI_PORT` overrides). Requests whose `Host` header is not `localhost` or `127.0.0.1` get 421. GET and HEAD only; anything else is 405.
- Read-only: no module under `tools/ui/` imports a file-writing function (a test enforces it). `assertInside` is the only import allowed from `tools/sync/store.mjs`. Importing the pure `parsePrerequisites` from `tools/sync/brain/graph.mjs` is allowed.
- No file path ever comes from the request. `/api/brain` takes no parameters; pattern names reach the page only from `brain/` file names and `graph.json`, and are checked against `[a-z0-9-]+` before they are used in a link.
- A drafted edge (`- draft: <prerequisite> -> <pattern>` in `brain/prerequisites.md`) is never an edge: the builder's parser must keep ignoring it, and the page must label it "drafted, awaiting your approval".
- Everything rendered from files is untrusted and escaped, including pattern notes (through the stage 2 markdown renderer) and problem titles. No inline `style=`, no inline event-handler attributes.
- Drafted versus approved edges, and solved versus unsolved problems, are told apart by line style and text, never color alone. Light and dark mode follow `prefers-color-scheme`. All text colors reach 7:1 contrast (`test/a11y.test.mjs`).
- Exactly one `<h1>` and one `<main id="main">` per page; heading levels never skip; every `<nav>` has a unique `aria-label`.
- The sandbox blocks listening sockets (`listen EPERM`). Tests that open a port live in `server.test.mjs` only, and the user runs them.
- Every command uses absolute paths. Commit locally with the repo-local identity already set; no AI attribution in commit messages.
- UI test command: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs"`. Sync suite: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/*.test.mjs"` (the server-backed sync tests need a socket, so the user runs the whole sync suite).

## File Structure

```
tools/ui/
  lib/
    brain.mjs              parseDrafts, readBrain                                   (new)
    handler.mjs            + /api/brain
  public/
    graph-layout.mjs       layoutGraph                                              (new)
    render-brain.mjs       graphModel, renderBrainView, renderBrainPage             (new)
    route.mjs              + #/brain and #/brain/<pattern>, brainHref
    render.mjs             + the Brain tab
    page.mjs               + the brain view and title
    app.mjs                + fetch /api/brain
    styles.css             + graph, pattern list, prerequisites
  test/
    brain.test.mjs  handler-brain.test.mjs  graph-layout.test.mjs  route-brain.test.mjs
    render-brain.test.mjs  page-brain.test.mjs  handler.test.mjs (one edit)  tabs.test.mjs (unchanged)
tools/sync/test/brain-graph.test.mjs   + one pinning test
```

---

### Task 1: Pin the draft convention in the builder's suite

**Files:**
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/brain-graph.test.mjs`

**Interfaces:**
- Consumes: `parsePrerequisites` from `/Users/mullaguri.thanuj/leetcode/tools/sync/brain/graph.mjs` (unchanged).
- Produces: a test that fails if the parser ever starts accepting `- draft:` lines. No production code changes; this test passes the moment it is written, so its worth is checked by mutation in Step 3.

- [ ] **Step 1: Create the stage branch and add the test**

Run: `cd /Users/mullaguri.thanuj/leetcode && git checkout -b folder-ui-stage-3 && git status --short | wc -l`
Expected: `Switched to a new branch 'folder-ui-stage-3'` and `0`.

Append to `/Users/mullaguri.thanuj/leetcode/tools/sync/test/brain-graph.test.mjs`:

```text
test('parsePrerequisites ignores drafted edges, so a draft can never become an edge', () => {
  const text = [
    '- array -> hash-table',
    '- draft: hash-table -> two-pointers',
    '  - draft: array -> sliding-window  ',
    '- Draft: x -> y',
    '- draft:  a -> b',
    'draft: c -> d',
  ].join('\n');
  assert.deepEqual(parsePrerequisites(text), [{ from: 'array', to: 'hash-table' }]);
});
```

- [ ] **Step 2: Run it**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/brain-graph.test.mjs"`
Expected: `ℹ tests 5`, `ℹ pass 5`, `ℹ fail 0`, with the new test listed as passing.

- [ ] **Step 3: Prove the test can fail (mutation check)**

Run, as one command:

```bash
cd /Users/mullaguri.thanuj/leetcode && cp tools/sync/brain/graph.mjs /tmp/graph.mjs.orig && node -e "
const fs=require('fs');const f='tools/sync/brain/graph.mjs';let s=fs.readFileSync(f,'utf8');
const o='^\\\\s*-\\\\s+([a-z0-9-]+)';const i=s.indexOf(o);if(i<0)throw new Error('anchor');
fs.writeFileSync(f,s.slice(0,i)+'^\\\\s*-\\\\s+(?:draft:\\\\s+)?([a-z0-9-]+)'+s.slice(i+o.length));" && node --test tools/sync/test/brain-graph.test.mjs 2>&1 | grep -E "^ℹ fail"; cp /tmp/graph.mjs.orig tools/sync/brain/graph.mjs && git diff --stat tools/sync/brain/graph.mjs | wc -l
```

Expected: `ℹ fail 1` (the mutated parser accepts drafts and the new test catches it), then `0` lines of diff for `graph.mjs` (it is restored byte for byte).

- [ ] **Step 4: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/sync/test/brain-graph.test.mjs && git commit -q -m "brain: pin that drafted prerequisite lines are never parsed as edges"
```

---

### Task 2: The brain reader

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/brain.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/brain.test.mjs`

**Interfaces:**
- Consumes: `makeJourney` (stage 1 fixture), `solvedSlugs` (stage 2), `parsePrerequisites` (sync builder), `readJsonCached`, `readTextFile`, `reasonFor`.
- Produces:
  - `parseDrafts(text) -> Array<{ from: string, to: string }>` (only lines of the exact form `- draft: <prerequisite> -> <pattern>`, names `[a-z0-9-]+`).
  - `readBrain(journeyRoot) -> { graph, patterns, prerequisites, solved }` where
    - `graph = { ok: true, nodes, edges } | { ok: false, reason }`. Nodes are `{ id, type: 'pattern', name }` or `{ id, type: 'problem', titleSlug, title, frontendId, difficulty, topic }`; nodes with unusable names are dropped, and edges (kinds `tag`, `similar`, `prerequisite`) whose ends are missing are dropped.
    - `patterns = { ok: true, skipped, items: [{ name, text }] } | { ok: false, reason }`, sorted by name, from `brain/patterns/<name>.md`.
    - `prerequisites = { ok: true, approved, drafts } | { ok: false, reason }`.
    - `solved: string[]` (stage 2's `solvedSlugs`).

- [ ] **Step 1: Write the failing test**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/brain.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePrerequisites } from '../../sync/brain/graph.mjs';
import { makeJourney } from './support/journey-fixture.mjs';
import { parseDrafts, readBrain } from '../lib/brain.mjs';

const GRAPH = {
  nodes: [
    { id: 'pattern:array', type: 'pattern', name: 'array' },
    { id: 'pattern:hash-table', type: 'pattern', name: 'hash-table' },
    { id: 'problem:two-sum', type: 'problem', titleSlug: 'two-sum', title: 'Two Sum', frontendId: '1', difficulty: 'Easy', topic: 'arrays' },
    { id: 'pattern:Bad Name', type: 'pattern', name: 'Bad Name' },
    { id: 'problem:evil', type: 'problem', titleSlug: '../x', title: 'Evil', frontendId: '2' },
    { type: 'pattern', name: 'no-id' },
  ],
  edges: [
    { from: 'problem:two-sum', to: 'pattern:array', kind: 'tag' },
    { from: 'problem:two-sum', to: 'pattern:hash-table', kind: 'tag' },
    { from: 'problem:two-sum', to: 'pattern:missing', kind: 'tag' },
    { from: 'pattern:array', to: 'pattern:hash-table', kind: 'mystery' },
  ],
};

function fixture() {
  const j = makeJourney();
  j.put('brain/graph.json', GRAPH);
  j.put('brain/patterns/hash-table.md', '# hash-table\n');
  j.put('brain/patterns/array.md', '# array\n\nnote text\n');
  j.put('brain/patterns/Bad_Name.md', 'x');
  j.put('brain/patterns/notes.txt', 'x');
  j.put('brain/prerequisites.md', '# Pattern prerequisites\n\n- array -> hash-table\n- draft: hash-table -> two-pointers\nsome prose\n');
  j.put('data/submissions/1.json', { id: '1', titleSlug: 'two-sum', statusDisplay: 'Accepted', timestamp: '1800000000' });
  return j;
}

test('parseDrafts reads only well-formed draft lines', () => {
  const text = [
    '- draft: hash-table -> two-pointers',
    '  - draft: array -> sliding-window  ',
    '- array -> hash-table',
    '- Draft: x -> y',
    '- draft: UPPER -> y',
    'draft: a -> b',
    '- draft: a ->',
    'prose',
  ].join('\n');
  assert.deepEqual(parseDrafts(text), [
    { from: 'hash-table', to: 'two-pointers' },
    { from: 'array', to: 'sliding-window' },
  ]);
  assert.deepEqual(parseDrafts(null), []);
});

test('a line is an approved edge or a draft, never both', () => {
  const text = '- a -> b\n- draft: c -> d\n- draft: a -> b\n';
  assert.deepEqual(parsePrerequisites(text), [{ from: 'a', to: 'b' }]);
  assert.deepEqual(parseDrafts(text), [{ from: 'c', to: 'd' }, { from: 'a', to: 'b' }]);
});

test('readBrain keeps usable nodes and edges and drops the rest', () => {
  const { graph } = readBrain(fixture().root);
  assert.equal(graph.ok, true);
  assert.deepEqual(graph.nodes.map((n) => n.id), ['pattern:array', 'pattern:hash-table', 'problem:two-sum']);
  assert.deepEqual(graph.nodes[2], {
    id: 'problem:two-sum', type: 'problem', titleSlug: 'two-sum', title: 'Two Sum', frontendId: '1', difficulty: 'Easy', topic: 'arrays',
  });
  assert.deepEqual(graph.edges.map((e) => `${e.from}>${e.to}:${e.kind}`), [
    'problem:two-sum>pattern:array:tag',
    'problem:two-sum>pattern:hash-table:tag',
  ]);
});

test('readBrain lists pattern notes by name, only for well-formed file names', () => {
  const { patterns } = readBrain(fixture().root);
  assert.equal(patterns.ok, true);
  assert.deepEqual(patterns.items, [
    { name: 'array', text: '# array\n\nnote text\n' },
    { name: 'hash-table', text: '# hash-table\n' },
  ]);
});

test('readBrain separates approved edges from drafts and reports solved problems', () => {
  const { prerequisites, solved } = readBrain(fixture().root);
  assert.deepEqual(prerequisites, {
    ok: true,
    approved: [{ from: 'array', to: 'hash-table' }],
    drafts: [{ from: 'hash-table', to: 'two-pointers' }],
  });
  assert.deepEqual(solved, ['two-sum']);
});

test('each missing part reports its own reason, and nothing throws', () => {
  const r = readBrain(makeJourney().root);
  assert.deepEqual(r.graph, { ok: false, reason: 'file not found' });
  assert.deepEqual(r.patterns, { ok: false, reason: 'file not found' });
  assert.deepEqual(r.prerequisites, { ok: false, reason: 'file not found' });
  assert.deepEqual(r.solved, []);
});

test('a graph.json that is not valid JSON is reported, and the other parts still load', () => {
  const j = fixture();
  j.put('brain/graph.json', '{ nope');
  const r = readBrain(j.root);
  assert.deepEqual(r.graph, { ok: false, reason: 'not valid JSON' });
  assert.equal(r.patterns.ok, true);
  assert.equal(r.prerequisites.ok, true);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/brain.test.mjs"`
Expected: FAIL, `Cannot find module '/Users/mullaguri.thanuj/leetcode/tools/ui/lib/brain.mjs'`.

- [ ] **Step 3: Write the minimal implementation**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/brain.mjs`

```js
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parsePrerequisites } from '../../sync/brain/graph.mjs';
import { readJsonCached, readTextFile, reasonFor } from './safe-read.mjs';
import { solvedSlugs } from './problems.mjs';

const NAME = /^[a-z0-9-]+$/;
const DRAFT = /^\s*-\s+draft:\s+([a-z0-9-]+)\s+->\s+([a-z0-9-]+)\s*$/;
const EDGE_KINDS = new Set(['tag', 'similar', 'prerequisite']);

export function parseDrafts(text) {
  const drafts = [];
  for (const line of String(text ?? '').split('\n')) {
    const m = line.match(DRAFT);
    if (m) drafts.push({ from: m[1], to: m[2] });
  }
  return drafts;
}

function cleanGraph(value) {
  const nodes = [];
  const ids = new Set();
  for (const n of Array.isArray(value?.nodes) ? value.nodes : []) {
    if (typeof n?.id !== 'string') continue;
    if (n.type === 'pattern' && NAME.test(String(n.name))) {
      nodes.push({ id: n.id, type: 'pattern', name: n.name });
      ids.add(n.id);
    } else if (n.type === 'problem' && NAME.test(String(n.titleSlug))) {
      nodes.push({
        id: n.id,
        type: 'problem',
        titleSlug: n.titleSlug,
        title: String(n.title ?? n.titleSlug),
        frontendId: String(n.frontendId ?? ''),
        difficulty: n.difficulty ?? null,
        topic: n.topic ?? null,
      });
      ids.add(n.id);
    }
  }
  const edges = [];
  for (const e of Array.isArray(value?.edges) ? value.edges : []) {
    if (EDGE_KINDS.has(e?.kind) && ids.has(e.from) && ids.has(e.to)) edges.push({ from: e.from, to: e.to, kind: e.kind });
  }
  return { nodes, edges };
}

function readPatterns(brainDir) {
  const dir = join(brainDir, 'patterns');
  let names;
  try {
    names = readdirSync(dir).filter((n) => /^[a-z0-9-]+\.md$/.test(n)).sort();
  } catch (err) {
    return { ok: false, reason: reasonFor(err) };
  }
  const items = [];
  let skipped = 0;
  for (const name of names) {
    const r = readTextFile(join(dir, name));
    if (r.ok) items.push({ name: name.slice(0, -3), text: r.value });
    else skipped += 1;
  }
  return { ok: true, skipped, items };
}

// Every part reports { ok, ... } on its own, so one unreadable file only affects its panel.
export function readBrain(journeyRoot) {
  const brainDir = join(journeyRoot, 'brain');
  const graph = readJsonCached(join(brainDir, 'graph.json'));
  const prerequisites = readTextFile(join(brainDir, 'prerequisites.md'));
  return {
    graph: graph.ok ? { ok: true, ...cleanGraph(graph.value) } : { ok: false, reason: graph.reason },
    patterns: readPatterns(brainDir),
    prerequisites: prerequisites.ok
      ? { ok: true, approved: parsePrerequisites(prerequisites.value), drafts: parseDrafts(prerequisites.value) }
      : { ok: false, reason: prerequisites.reason },
    solved: solvedSlugs(journeyRoot),
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/brain.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/no-writes.test.mjs"`
Expected: `ℹ tests 9`, `ℹ pass 9`, `ℹ fail 0` (7 here plus the 2 guard tests, which now also scan `lib/brain.mjs`).

- [ ] **Step 5: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: brain reader with approved edges and drafts kept apart"
```

---

### Task 3: The `/api/brain` route

**Files:**
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/handler.mjs`
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler.test.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler-brain.test.mjs`

**Interfaces:**
- Consumes: `readBrain` (Task 2), `createHandler`.
- Produces: `GET /api/brain` returning `readBrain`'s object as JSON with status 200 (each part carries its own `ok`).

- [ ] **Step 1: Write the failing test**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler-brain.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeJourney } from './support/journey-fixture.mjs';
import { createHandler } from '../lib/handler.mjs';

function setup() {
  const j = makeJourney();
  j.put('brain/graph.json', { nodes: [{ id: 'pattern:array', type: 'pattern', name: 'array' }], edges: [] });
  j.put('brain/patterns/array.md', '# array\n');
  j.put('brain/prerequisites.md', '- array -> hash-table\n- draft: hash-table -> two-pointers\n');
  const handle = createHandler({ journeyRoot: j.root, publicDir: j.root });
  const get = (url, method = 'GET', host = '127.0.0.1:4173') => handle({ method, url, headers: { host } });
  return { get };
}

test('/api/brain returns the graph, the pattern notes, the approved edges and the drafts', () => {
  const res = setup().get('/api/brain');
  assert.equal(res.status, 200);
  assert.match(res.headers['Content-Type'], /application\/json/);
  const body = JSON.parse(res.body);
  assert.equal(body.graph.nodes[0].id, 'pattern:array');
  assert.equal(body.patterns.items[0].name, 'array');
  assert.deepEqual(body.prerequisites.approved, [{ from: 'array', to: 'hash-table' }]);
  assert.deepEqual(body.prerequisites.drafts, [{ from: 'hash-table', to: 'two-pointers' }]);
});

test('/api/brain is GET and HEAD only, takes no sub-paths, and checks the Host header', () => {
  const { get } = setup();
  assert.equal(get('/api/brain', 'HEAD').status, 200);
  assert.equal(get('/api/brain', 'POST').status, 405);
  assert.equal(get('/api/brain/array').status, 404);
  assert.equal(get('/api/brain', 'GET', 'evil.example').status, 421);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler-brain.test.mjs"`
Expected: FAIL, `/api/brain` answers 404 so the first assertion reports `404 !== 200`.

- [ ] **Step 3: Modify the handler and the stage 2 test that pinned the route as 404**

Edit `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/handler.mjs`:

Replace

```text
import { readOverview } from './overview.mjs';
```

with

```text
import { readBrain } from './brain.mjs';
import { readOverview } from './overview.mjs';
```

Replace the comment line

```text
// Routes: /api/overview, /api/problems, /api/problems/<slug>, /api/submissions/<id>, /api/stream and static files.
```

with

```text
// Routes: /api/overview, /api/problems, /api/problems/<slug>, /api/submissions/<id>, /api/brain, /api/stream and static files.
```

and insert this line immediately before `if (pathname === '/api/stream')`:

```text
    if (pathname === '/api/brain') return json(200, readBrain(journeyRoot));
```

Edit `/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler.test.mjs`: rename the test `unknown routes, disallowed extensions and the stage-3 route answer 404` to `unknown routes and disallowed extensions answer 404`, and delete the line `  assert.equal(get(handle, '/api/brain').status, 404);`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler-brain.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler-problems.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/no-writes.test.mjs"`
Expected: `ℹ tests 15`, `ℹ pass 15`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: /api/brain route"
```

---

### Task 4: The graph layout

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/graph-layout.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/graph-layout.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces: `layoutGraph({ nodes, prerequisites = [], tags = [] }, { colGap = 170, rowGap = 110, margin = 70, minWidth = 420 } = {}) -> { width, height, positions: { [id]: { x, y } } }`. `nodes` are `{ id, type: 'pattern' | 'problem' }`; `prerequisites` are `{ from, to }` between pattern ids (`from` is the prerequisite and sits above `to`); `tags` are `{ from: problemId, to: patternId }`. Patterns sit in rows by prerequisite depth (name order inside a row); problems sit in one row below, ordered by the average x of their patterns. Deterministic: input order does not matter. Cycles, self edges and edges to unknown nodes cannot hang or crash it.

- [ ] **Step 1: Write the failing test**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/graph-layout.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutGraph } from '../public/graph-layout.mjs';

const pattern = (name) => ({ id: `pattern:${name}`, type: 'pattern' });
const problem = (slug) => ({ id: `problem:${slug}`, type: 'problem' });
const OPTS = { colGap: 100, rowGap: 80, margin: 50, minWidth: 300 };

test('an empty graph has a small canvas and no positions', () => {
  assert.deepEqual(layoutGraph({ nodes: [] }, OPTS), { width: 300, height: 100, positions: {} });
});

test('a prerequisite chain goes down one row per step, each node centred', () => {
  const nodes = [pattern('c'), pattern('a'), pattern('b')];
  const prerequisites = [{ from: 'pattern:a', to: 'pattern:b' }, { from: 'pattern:b', to: 'pattern:c' }];
  const { positions, width, height } = layoutGraph({ nodes, prerequisites }, OPTS);
  assert.deepEqual(positions['pattern:a'], { x: 150, y: 50 });
  assert.deepEqual(positions['pattern:b'], { x: 150, y: 130 });
  assert.deepEqual(positions['pattern:c'], { x: 150, y: 210 });
  assert.equal(width, 300);
  assert.equal(height, 260);
});

test('patterns on the same row are one column gap apart and centred, in name order', () => {
  const { positions } = layoutGraph({ nodes: [pattern('z'), pattern('a')] }, OPTS);
  assert.deepEqual(positions['pattern:a'], { x: 100, y: 50 });
  assert.deepEqual(positions['pattern:z'], { x: 200, y: 50 });
});

test('problems sit in a row below the patterns, ordered by where their patterns are', () => {
  const nodes = [pattern('left'), pattern('right'), problem('p-right'), problem('p-left')];
  const tags = [{ from: 'problem:p-right', to: 'pattern:right' }, { from: 'problem:p-left', to: 'pattern:left' }];
  const { positions, height } = layoutGraph({ nodes, tags }, OPTS);
  assert.equal(positions['problem:p-left'].y, 130);
  assert.equal(positions['problem:p-right'].y, 130);
  assert.ok(positions['problem:p-left'].x < positions['problem:p-right'].x);
  assert.equal(height, 180);
});

test('many problems widen the canvas', () => {
  const nodes = [pattern('a'), ...['p1', 'p2', 'p3', 'p4', 'p5'].map(problem)];
  const { width, positions } = layoutGraph({ nodes }, OPTS);
  assert.equal(width, 500);
  assert.deepEqual([positions['problem:p1'].x, positions['problem:p5'].x], [50, 450]);
});

test('a cycle of prerequisites terminates and still positions every pattern', () => {
  const nodes = [pattern('a'), pattern('b')];
  const prerequisites = [{ from: 'pattern:a', to: 'pattern:b' }, { from: 'pattern:b', to: 'pattern:a' }];
  const { positions } = layoutGraph({ nodes, prerequisites }, OPTS);
  assert.equal(Object.keys(positions).length, 2);
  for (const p of Object.values(positions)) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});

test('self edges and edges to unknown nodes are ignored, and input order does not matter', () => {
  const nodes = [pattern('a'), pattern('b')];
  const prerequisites = [{ from: 'pattern:a', to: 'pattern:a' }, { from: 'pattern:ghost', to: 'pattern:b' }];
  const one = layoutGraph({ nodes, prerequisites }, OPTS);
  const two = layoutGraph({ nodes: [...nodes].reverse(), prerequisites }, OPTS);
  assert.deepEqual(one, two);
  assert.equal(one.positions['pattern:a'].y, one.positions['pattern:b'].y);
});

test('the defaults give a usable canvas', () => {
  const { width, height } = layoutGraph({ nodes: [pattern('a'), problem('p')] });
  assert.ok(width >= 420 && height > 140);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/graph-layout.test.mjs"`
Expected: FAIL, `Cannot find module '/Users/mullaguri.thanuj/leetcode/tools/ui/public/graph-layout.mjs'`.

- [ ] **Step 3: Write the minimal implementation**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/graph-layout.mjs`

```js
// Deterministic layered layout. Patterns sit in rows by prerequisite depth; problems sit in one row below,
// ordered by the average position of the patterns they are tagged with.
export function layoutGraph(
  { nodes, prerequisites = [], tags = [] },
  { colGap = 170, rowGap = 110, margin = 70, minWidth = 420 } = {},
) {
  const patterns = nodes.filter((n) => n.type === 'pattern').map((n) => n.id).sort();
  const problems = nodes.filter((n) => n.type === 'problem').map((n) => n.id).sort();

  // Depth = longest prerequisite chain above a pattern. The cap keeps a cycle from running away.
  const level = new Map(patterns.map((id) => [id, 0]));
  for (let pass = 0; pass < patterns.length; pass += 1) {
    let changed = false;
    for (const e of prerequisites) {
      if (!level.has(e.from) || !level.has(e.to) || e.from === e.to) continue;
      const next = level.get(e.from) + 1;
      if (level.get(e.to) < next && next < patterns.length) {
        level.set(e.to, next);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const rows = [];
  for (const id of patterns) {
    const l = level.get(id);
    if (!rows[l]) rows[l] = [];
    rows[l].push(id);
  }
  const filled = rows.filter(Boolean);

  const widest = Math.max(1, problems.length, ...filled.map((r) => r.length));
  const width = Math.max(minWidth, margin * 2 + (widest - 1) * colGap);
  const positions = {};
  const place = (ids, y) => {
    const span = (ids.length - 1) * colGap;
    ids.forEach((id, i) => {
      positions[id] = { x: Math.round(width / 2 - span / 2 + i * colGap), y };
    });
  };
  filled.forEach((ids, row) => place(ids, margin + row * rowGap));

  const mean = (id) => {
    const xs = tags.filter((t) => t.from === id && positions[t.to]).map((t) => positions[t.to].x);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : width / 2;
  };
  const ordered = [...problems].sort((a, b) => mean(a) - mean(b) || a.localeCompare(b));
  if (ordered.length) place(ordered, margin + filled.length * rowGap);

  const rowCount = filled.length + (ordered.length ? 1 : 0);
  return { width, height: margin * 2 + Math.max(0, rowCount - 1) * rowGap, positions };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/graph-layout.test.mjs"`
Expected: `ℹ pass 8`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: deterministic layered graph layout"
```

---

### Task 5: Route, tab and the Brain renderers

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/render-brain.mjs`
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/route.mjs`
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/render.mjs`
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/page.mjs`
- Test: `route-brain.test.mjs`, `render-brain.test.mjs`, `page-brain.test.mjs` (in `/Users/mullaguri.thanuj/leetcode/tools/ui/test/`)

**Interfaces:**
- Consumes: `layoutGraph` (Task 4), the `/api/brain` shape (Task 2), `renderMarkdown`, `renderFrame`, `panelError`, `escapeHtml`, `problemHref`, `parseRoute`.
- Produces:
  - `route.mjs`: `parseRoute('#/brain')` → `{ view: 'brain', pattern: null }`; `parseRoute('#/brain/<name>')` → `{ view: 'brain', pattern: '<name>' }` (a malformed name gives `pattern: null`); `brainHref(pattern = null) -> '#/brain' | '#/brain/<name>'`.
  - `render.mjs`: the Brain tab (`['brain', 'Brain', '#/brain']`) after Problems.
  - `render-brain.mjs`: `graphModel(brain) -> { nodes, tags, prerequisites: [{ from, to, draft }] }` (adds a synthetic pattern node for any edge end missing from `graph.json`, and drops a draft that repeats an approved edge); `renderBrainView({ brain, selected }) -> string`; `renderBrainPage({ overview, brain, selected, live }) -> string`.
  - `page.mjs`: `renderPage` handles `route.view === 'brain'` using `state.brain`; `pageTitle` gives `Brain · LeetCode journey` or `<pattern> · Brain · LeetCode journey`.

- [ ] **Step 1: Write the failing tests**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/route-brain.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brainHref, parseRoute, routeKey } from '../public/route.mjs';

test('#/brain is the Brain view and #/brain/<pattern> selects a pattern', () => {
  assert.deepEqual(parseRoute('#/brain'), { view: 'brain', pattern: null });
  assert.deepEqual(parseRoute('#/brain/hash-table'), { view: 'brain', pattern: 'hash-table' });
});

test('a malformed pattern name selects nothing', () => {
  assert.deepEqual(parseRoute('#/brain/Hash_Table'), { view: 'brain', pattern: null });
  assert.deepEqual(parseRoute('#/brain/../x'), { view: 'brain', pattern: null });
});

test('choosing another pattern is not a change of view, and brainHref builds hashes', () => {
  assert.equal(routeKey({ view: 'brain', pattern: 'a' }), routeKey({ view: 'brain', pattern: 'b' }));
  assert.equal(brainHref(), '#/brain');
  assert.equal(brainHref('array'), '#/brain/array');
});
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/render-brain.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderTabs } from '../public/render.mjs';
import { graphModel, renderBrainPage, renderBrainView } from '../public/render-brain.mjs';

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

const brain = {
  graph: {
    ok: true,
    nodes: [
      { id: 'pattern:array', type: 'pattern', name: 'array' },
      { id: 'pattern:hash-table', type: 'pattern', name: 'hash-table' },
      { id: 'problem:two-sum', type: 'problem', titleSlug: 'two-sum', title: 'Two Sum', frontendId: '1', difficulty: 'Easy', topic: 'arrays' },
      { id: 'problem:min-ops', type: 'problem', titleSlug: 'min-ops', title: 'Min <b>Ops</b>', frontendId: '3942', difficulty: 'Medium', topic: 'arrays' },
    ],
    edges: [
      { from: 'problem:two-sum', to: 'pattern:array', kind: 'tag' },
      { from: 'problem:two-sum', to: 'pattern:hash-table', kind: 'tag' },
      { from: 'problem:min-ops', to: 'pattern:array', kind: 'tag' },
    ],
  },
  patterns: {
    ok: true,
    skipped: 0,
    items: [
      { name: 'array', text: '# array\n\n<!-- GENERATED:START -->\n## Problems (generated)\n- [[arrays/easy/0001-two-sum/NOTES]] (Easy)\n<!-- GENERATED:END -->\n\n## Hand-written notes\n' },
      { name: 'hash-table', text: '# hash-table\n' },
    ],
  },
  prerequisites: { ok: true, approved: [{ from: 'array', to: 'hash-table' }], drafts: [{ from: 'hash-table', to: 'two-pointers' }] },
  solved: ['two-sum'],
};

test('graphModel adds a node for a draft endpoint that graph.json does not know yet', () => {
  const model = graphModel(brain);
  assert.ok(model.nodes.some((n) => n.id === 'pattern:two-pointers' && n.synthetic === true));
  assert.deepEqual(model.prerequisites, [
    { from: 'pattern:array', to: 'pattern:hash-table', draft: false },
    { from: 'pattern:hash-table', to: 'pattern:two-pointers', draft: true },
  ]);
  assert.equal(model.tags.length, 3);
});

test('a draft that repeats an approved edge is not drawn twice', () => {
  const dup = { ...brain, prerequisites: { ok: true, approved: [{ from: 'a', to: 'b' }], drafts: [{ from: 'a', to: 'b' }] } };
  assert.equal(graphModel(dup).prerequisites.length, 1);
});

test('the graph is a labelled group of links: patterns to their notes, problems to their pages', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.match(html, /<svg class="graph" viewBox="0 0 \d+ \d+" role="group" aria-label="Graph of problems and patterns">/);
  assert.match(html, /<a class="node node-pattern" href="#\/brain\/array"/);
  assert.match(html, /<a class="node node-pattern" href="#\/brain\/hash-table"/);
  assert.match(html, /<a class="node node-problem" href="#\/problems\/two-sum"/);
  assert.match(html, /aria-label="array pattern, 2 problems"/);
  assert.match(html, /aria-label="1\. Two Sum, solved"/);
  assert.match(html, /aria-label="3942\. Min &lt;b&gt;Ops&lt;\/b&gt;, not solved"/);
  assert.match(html, />✔ 1<\/text>/);
  assert.match(html, />3942<\/text>/);
});

test('approved and drafted prerequisites are drawn differently, and each tag is a plain line', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.equal(html.split('class="edge edge-prereq"').length - 1, 1);
  assert.equal(html.split('class="edge edge-draft"').length - 1, 1);
  assert.equal(html.split('class="edge edge-tag"').length - 1, 3);
  assert.equal(html.split('<marker').length - 1, 1);
  assert.match(html, /Dashed arrow: drafted prerequisite, awaiting your approval/);
});

test('an approved edge is drawn solid and a drafted edge dashed, whichever one is the only edge', () => {
  const only = (approved, drafts) => renderBrainView({ brain: { ...brain, prerequisites: { ok: true, approved, drafts } }, selected: null });
  const solid = only([{ from: 'array', to: 'hash-table' }], []);
  assert.equal(solid.split('edge-prereq').length - 1, 1);
  assert.equal(solid.split('edge-draft').length - 1, 0);
  const dashed = only([], [{ from: 'array', to: 'hash-table' }]);
  assert.equal(dashed.split('edge-draft').length - 1, 1);
  assert.equal(dashed.split('edge-prereq').length - 1, 0);
});

test('the selected pattern is marked current in the graph and the list', () => {
  const html = renderBrainView({ brain, selected: 'array' });
  assert.equal(html.split('aria-current="true"').length - 1, 2);
});

test('the pattern list counts problems and links each pattern', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.match(html, /<li><a href="#\/brain\/array">array<\/a> <span class="muted">\(2 problems\)<\/span><\/li>/);
  assert.match(html, /<li><a href="#\/brain\/hash-table">hash-table<\/a> <span class="muted">\(1 problem\)<\/span><\/li>/);
});

test('the prerequisites list labels approved edges and says drafts await approval', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.match(html, /<li><a href="#\/brain\/array">array<\/a> → <a href="#\/brain\/hash-table">hash-table<\/a> <span class="muted">approved<\/span><\/li>/);
  assert.match(html, /<span class="flag">drafted, awaiting your approval<\/span> <a href="#\/brain\/hash-table">hash-table<\/a> → <a href="#\/brain\/two-pointers">two-pointers<\/a>/);
});

test('with no edges the prerequisites panel explains how they get there', () => {
  const none = { ...brain, prerequisites: { ok: true, approved: [], drafts: [] } };
  assert.match(renderBrainView({ brain: none, selected: null }), /No prerequisite edges yet\. Claude drafts them and you approve each one in chat\./);
});

test('a pattern note is rendered as markdown, without the generated-block comments', () => {
  const html = renderBrainView({ brain, selected: 'array' });
  assert.match(html, /<h3 id="h-note">Pattern note: array<\/h3>/);
  assert.match(html, /<a href="#\/problems\/two-sum">0001-two-sum<\/a> \(Easy\)/);
  assert.doesNotMatch(html, /GENERATED/);
});

test('with no pattern selected the note panel says how to pick one; an unknown pattern says it has no note', () => {
  assert.match(renderBrainView({ brain, selected: null }), /Choose a pattern in the graph or the list to read its note\./);
  assert.match(renderBrainView({ brain, selected: 'two-pointers' }), /No note file for this pattern yet\./);
});

test('an unreadable part shows its own reason and the other parts still render', () => {
  const html = renderBrainView({ brain: { ...brain, graph: { ok: false, reason: 'file not found' } }, selected: null });
  assert.match(html, /Couldn't read graph\.json: file not found/);
  assert.match(html, /<h3 id="h-prereqs">Prerequisites<\/h3>/);
  const noNotes = renderBrainView({ brain: { ...brain, patterns: { ok: false, reason: 'file not found' } }, selected: 'array' });
  assert.match(noNotes, /Couldn't read the pattern notes: file not found/);
  assert.match(renderBrainView({ brain: null, selected: null }), /Couldn't read the brain: no data/);
});

test('names, titles and notes from files are escaped', () => {
  const evil = '<script>alert(1)</script>';
  const bad = {
    ...brain,
    patterns: { ok: true, skipped: 0, items: [{ name: 'array', text: `${evil}\n\n- ${evil}\n\n\`\`\`\n${evil}\n\`\`\`` }] },
  };
  const html = renderBrainView({ brain: bad, selected: 'array' });
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /\sstyle=|\son[a-z]+=/i);
});

test('headings go h2 for the graph, then h3 for each other panel', () => {
  const levels = [...renderBrainView({ brain, selected: 'array' }).matchAll(/<h([1-6])[ >]/g)].map((m) => Number(m[1]));
  assert.deepEqual(levels.slice(0, 4), [2, 3, 3, 3]);
});

test('the Brain page sits in the frame with the Brain tab current', () => {
  const html = renderBrainPage({ overview: OVERVIEW, brain, selected: null, live: true });
  assert.equal(html.split('<main').length - 1, 1);
  assert.match(html, /<a href="#\/brain" aria-current="page">Brain<\/a>/);
  assert.match(renderTabs('brain'), /<a href="#\/brain" aria-current="page">Brain<\/a>/);
});
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/page-brain.test.mjs`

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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/route-brain.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/render-brain.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/page-brain.test.mjs"`
Expected: every file fails with `Cannot find module` or `does not provide an export named`.

- [ ] **Step 3: Modify the router**

Edit `/Users/mullaguri.thanuj/leetcode/tools/ui/public/route.mjs`. In `parseRoute`, insert immediately before the final `return { view: 'progress' };`:

```text
  if (parts[0] === 'brain') return { view: 'brain', pattern: SLUG.test(parts[1] ?? '') ? parts[1] : null };
```

and append at the end of the file:

```text
export const brainHref = (pattern = null) => (pattern ? `#/brain/${pattern}` : '#/brain');
```

- [ ] **Step 4: Add the Brain tab**

Edit `/Users/mullaguri.thanuj/leetcode/tools/ui/public/render.mjs`. Replace

```text
const TABS = [['progress', 'Progress', '#/'], ['problems', 'Problems', '#/problems']];
```

with

```text
const TABS = [['progress', 'Progress', '#/'], ['problems', 'Problems', '#/problems'], ['brain', 'Brain', '#/brain']];
```

- [ ] **Step 5: Write the Brain renderers**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/render-brain.mjs`

```js
import { layoutGraph } from './graph-layout.mjs';
import { renderMarkdown } from './markdown.mjs';
import { escapeHtml, panelError, renderFrame } from './render.mjs';
import { brainHref, problemHref } from './route.mjs';

const e = escapeHtml;
const PATTERN = { w: 140, h: 34 };
const PROBLEM = { w: 96, h: 30 };
const shorten = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Nodes and edges to draw: graph.json's nodes and tag edges, the approved edges and the drafts from
// prerequisites.md. An edge end that graph.json does not know yet (it is rebuilt only on request) gets a node.
export function graphModel(brain) {
  const graph = brain?.graph?.ok ? brain.graph : { nodes: [], edges: [] };
  const approved = brain?.prerequisites?.ok ? brain.prerequisites.approved : [];
  const drafts = brain?.prerequisites?.ok ? brain.prerequisites.drafts : [];
  const nodes = [...graph.nodes];
  const known = new Set(nodes.map((n) => n.id));
  const ends = [...approved, ...drafts].flatMap((edge) => [edge.from, edge.to]);
  for (const name of ends) {
    const id = `pattern:${name}`;
    if (!known.has(id)) {
      known.add(id);
      nodes.push({ id, type: 'pattern', name, synthetic: true });
    }
  }
  const approvedKeys = new Set(approved.map((a) => `${a.from}>${a.to}`));
  const prerequisites = [
    ...approved.map((a) => ({ from: `pattern:${a.from}`, to: `pattern:${a.to}`, draft: false })),
    ...drafts
      .filter((d) => !approvedKeys.has(`${d.from}>${d.to}`))
      .map((d) => ({ from: `pattern:${d.from}`, to: `pattern:${d.to}`, draft: true })),
  ];
  return { nodes, tags: graph.edges.filter((edge) => edge.kind === 'tag'), prerequisites };
}

function renderGraph(model, selected, solved) {
  const layout = layoutGraph({ nodes: model.nodes, prerequisites: model.prerequisites, tags: model.tags });
  const at = (id) => layout.positions[id];
  const countFor = (id) => model.tags.filter((t) => t.to === id).length;
  const edges = [];
  for (const t of model.tags) {
    const a = at(t.from);
    const b = at(t.to);
    if (a && b) edges.push(`<line class="edge edge-tag" x1="${a.x}" y1="${a.y - PROBLEM.h / 2}" x2="${b.x}" y2="${b.y + PATTERN.h / 2}"/>`);
  }
  for (const p of model.prerequisites) {
    const a = at(p.from);
    const b = at(p.to);
    if (a && b) {
      edges.push(`<line class="edge ${p.draft ? 'edge-draft' : 'edge-prereq'}" x1="${a.x}" y1="${a.y + PATTERN.h / 2}" x2="${b.x}" y2="${b.y - PATTERN.h / 2}" marker-end="url(#arrow)"/>`);
    }
  }
  const nodes = model.nodes.filter((n) => at(n.id)).map((n) => {
    const { x, y } = at(n.id);
    if (n.type === 'pattern') {
      const current = n.name === selected ? ' aria-current="true"' : '';
      const label = `${n.name} pattern, ${plural(countFor(n.id), 'problem')}`;
      return `<a class="node node-pattern" href="${e(brainHref(n.name))}" aria-label="${e(label)}"${current}><rect x="${x - PATTERN.w / 2}" y="${y - PATTERN.h / 2}" width="${PATTERN.w}" height="${PATTERN.h}" rx="8"/><text x="${x}" y="${y}">${e(shorten(n.name, 18))}</text></a>`;
    }
    const done = solved.has(n.titleSlug);
    const label = `${n.frontendId}. ${n.title}, ${done ? 'solved' : 'not solved'}`;
    return `<a class="node node-problem" href="${e(problemHref(n.titleSlug))}" aria-label="${e(label)}"><title>${e(n.title)}</title><rect x="${x - PROBLEM.w / 2}" y="${y - PROBLEM.h / 2}" width="${PROBLEM.w}" height="${PROBLEM.h}" rx="4"/><text x="${x}" y="${y}">${done ? '✔ ' : ''}${e(n.frontendId)}</text></a>`;
  });
  const defs = '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path class="arrow" d="M0,0 L10,5 L0,10 z"/></marker></defs>';
  return `<svg class="graph" viewBox="0 0 ${layout.width} ${layout.height}" role="group" aria-label="Graph of problems and patterns">${defs}${edges.join('')}${nodes.join('')}</svg>`;
}

const LEGEND = '<p class="muted">✔ marks a solved problem. A plain line joins a problem to its pattern. Solid arrow: approved prerequisite. Dashed arrow: drafted prerequisite, awaiting your approval.</p>';

function renderPatternList(model, selected) {
  const patterns = model.nodes.filter((n) => n.type === 'pattern').sort((a, b) => a.name.localeCompare(b.name));
  if (patterns.length === 0) return '<p class="muted">No patterns yet.</p>';
  const items = patterns.map((n) => {
    const count = model.tags.filter((t) => t.to === n.id).length;
    const current = n.name === selected ? ' aria-current="true"' : '';
    return `<li><a href="${e(brainHref(n.name))}"${current}>${e(n.name)}</a> <span class="muted">(${plural(count, 'problem')})</span></li>`;
  });
  return `<ul class="patterns">${items.join('')}</ul>`;
}

function renderPrerequisites(prerequisites) {
  if (!prerequisites || !prerequisites.ok) return panelError('prerequisites.md', prerequisites?.reason ?? 'no data');
  const link = (name) => `<a href="${e(brainHref(name))}">${e(name)}</a>`;
  const approved = prerequisites.approved.map((p) => `<li>${link(p.from)} → ${link(p.to)} <span class="muted">approved</span></li>`);
  const drafts = prerequisites.drafts.map((p) => `<li><span class="flag">drafted, awaiting your approval</span> ${link(p.from)} → ${link(p.to)}</li>`);
  if (approved.length + drafts.length === 0) {
    return '<p class="muted">No prerequisite edges yet. Claude drafts them and you approve each one in chat.</p>';
  }
  return `<ul class="prereqs">${[...approved, ...drafts].join('')}</ul>`;
}

function renderNote(brain, selected) {
  const open = '<section class="panel wide" aria-labelledby="h-note">';
  if (!selected) {
    return `${open}<h3 id="h-note">Pattern note</h3><p class="muted">Choose a pattern in the graph or the list to read its note.</p></section>`;
  }
  let body;
  if (!brain.patterns || !brain.patterns.ok) body = panelError('the pattern notes', brain.patterns?.reason ?? 'no data');
  else {
    const note = brain.patterns.items.find((p) => p.name === selected);
    body = note ? `<div class="notes">${renderMarkdown(note.text)}</div>` : '<p class="muted">No note file for this pattern yet.</p>';
  }
  return `${open}<h3 id="h-note">Pattern note: ${e(selected)}</h3>${body}</section>`;
}

export function renderBrainView({ brain, selected }) {
  if (!brain) {
    return `<section class="panel wide" aria-labelledby="h-brain"><h2 id="h-brain">Brain</h2>${panelError('the brain', 'no data')}</section>`;
  }
  const model = graphModel(brain);
  const graph = brain.graph?.ok
    ? `${renderGraph(model, selected, new Set(brain.solved ?? []))}${LEGEND}`
    : panelError('graph.json', brain.graph?.reason ?? 'no data');
  return [
    `<section class="panel wide" aria-labelledby="h-brain"><h2 id="h-brain">Brain</h2>${graph}</section>`,
    `<section class="panel" aria-labelledby="h-patterns"><h3 id="h-patterns">Patterns</h3>${renderPatternList(model, selected)}</section>`,
    `<section class="panel" aria-labelledby="h-prereqs"><h3 id="h-prereqs">Prerequisites</h3>${renderPrerequisites(brain.prerequisites)}</section>`,
    renderNote(brain, selected),
  ].join('');
}

export function renderBrainPage({ overview, brain, selected, live }) {
  return renderFrame({ overview, live, view: 'brain', body: renderBrainView({ brain, selected }) });
}
```

- [ ] **Step 6: Wire the page dispatcher**

Edit `/Users/mullaguri.thanuj/leetcode/tools/ui/public/page.mjs`. Replace

```text
import { renderProblemPage, renderProblemsPage } from './render-problems.mjs';
```

with

```text
import { renderBrainPage } from './render-brain.mjs';
import { renderProblemPage, renderProblemsPage } from './render-problems.mjs';
```

Insert in `renderPage`, immediately before `return renderOverview(overview, { live });`:

```text
  if (route.view === 'brain') return renderBrainPage({ overview, brain: state.brain, selected: route.pattern, live });
```

Insert in `pageTitle`, immediately before `return BASE;`:

```text
  if (route.view === 'brain') return `${route.pattern ? `${route.pattern} · ` : ''}Brain · ${BASE}`;
```

- [ ] **Step 7: Run the whole non-socket suite**

Run: `node --test $(ls /Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs | grep -v server.test.mjs)`
Expected: `ℹ tests 173`, `ℹ pass 173`, `ℹ fail 0`; every stage 1 and stage 2 test still passes (the tab bar gains one link, which no earlier test counts).

- [ ] **Step 8: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: Brain renderers, route and tab"
```

---

### Task 6: Wire the page, style it, and check it in a browser

**Files:**
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/app.mjs`
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/styles.css`

**Interfaces:**
- Consumes: `state.brain` support in `page.mjs` (Task 5), `/api/brain` (Task 3).
- Produces: the working Brain tab. `app.mjs` is browser-only code with no unit tests; it is verified in a browser.

- [ ] **Step 1: Fetch the brain for the Brain view**

Edit `/Users/mullaguri.thanuj/leetcode/tools/ui/public/app.mjs`. Replace

```text
const state = { overview: null, problems: null, detail: null, selected: null, previous: null };
```

with

```text
const state = { overview: null, problems: null, detail: null, selected: null, previous: null, brain: null };
```

and insert in `load()`, immediately before `if (wanted !== route) return false;`:

```text
  if (wanted.view === 'brain') state.brain = await getJson('/api/brain');
```

- [ ] **Step 2: Add the styles**

Append to `/Users/mullaguri.thanuj/leetcode/tools/ui/public/styles.css`:

```css
.graph { width: 100%; height: auto; }
.graph .edge { stroke: var(--muted); stroke-width: 1; fill: none; }
.graph .edge-prereq { stroke: var(--text); stroke-width: 2.5; }
.graph .edge-draft { stroke: var(--text); stroke-width: 2.5; stroke-dasharray: 7 5; }
.graph .arrow { fill: var(--text); }
.graph .node rect { fill: var(--panel); stroke: var(--text); stroke-width: 1.5; }
.graph .node-problem rect { stroke-width: 1; }
.graph .node text { fill: var(--text); font-size: 13px; text-anchor: middle; dominant-baseline: central; }
.graph a:hover rect { stroke-width: 3; }
.graph a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.graph a[aria-current="true"] rect { stroke-width: 4; }

.patterns, .prereqs { list-style: none; margin: 0; padding: 0; }
.patterns li, .prereqs li { padding: 0.3rem 0; border-top: 1px solid var(--line); }
.patterns li:first-child, .prereqs li:first-child { border-top: 0; }
.patterns a[aria-current="true"] { font-weight: 600; }
```

- [ ] **Step 3: Run the suite and syntax-check the page script**

Run: `node --test $(ls /Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs | grep -v server.test.mjs)` and `node --check /Users/mullaguri.thanuj/leetcode/tools/ui/public/app.mjs`
Expected: `ℹ tests 173`, `ℹ pass 173`, `ℹ fail 0`, and `--check` prints nothing.

- [ ] **Step 4: Ask the user to restart the server (the new route lives in `lib/`, which is loaded once at start)**

Ask as a single-select question: "I changed the server code, so it has to be restarted. In the terminal where it runs, press Ctrl-C and run `/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode/tools/ui/server.mjs`. Is it running again?" with options "Done, it's running" and "Not done". Do not start or stop the user's server yourself.

- [ ] **Step 5: Check the page in a browser (devx-a11y browser tools)**

Navigate to `http://127.0.0.1:4173/#/brain` and take a screenshot and the page snapshot. Confirm: the Brain tab is current; the graph shows the real patterns (`array`, `hash-table`) and problems (`1`, `3942`) with a ✔ on each solved problem and plain lines to their patterns; the legend is readable; the pattern list shows counts; the prerequisites panel says no edges yet; the note panel invites choosing a pattern. Click `array` in the list and confirm the hash becomes `#/brain/array`, the note renders with the problem link `0001-two-sum` pointing at `#/problems/two-sum`, and no `GENERATED` comment text appears.

To see the drafted and approved arrows, ask the user for permission to use a temporary copy: run the check against a scratch folder instead of editing the user's `brain/prerequisites.md`. Start nothing yourself (the sandbox blocks listening); instead rely on the unit tests for the arrow styles and, with the user's approval, have them add one line `- draft: array -> hash-table` to `brain/prerequisites.md` for the check and remove it afterwards. Never write that file yourself.

- [ ] **Step 6: Run the accessibility scan and keyboard audit**

Use `site: "leetcode-journey"` for every call. Scan `http://127.0.0.1:4173/#/brain` and `http://127.0.0.1:4173/#/brain/array` with `scan_page`; for each rule that fails, call `get_rule_context` before changing source. Run `audit_keyboard` after a fresh navigation and confirm the pattern and problem nodes in the graph are reachable with Tab and show a focus ring. Fix violations, re-scan once, and report the scores. Remove `/Users/mullaguri.thanuj/leetcode/.playwright-mcp` before committing; it must never be committed.

- [ ] **Step 7: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: Brain tab wiring and styles"
```

---

### Task 7: Docs, full verification and handoff

**Files:**
- Modify: `/Users/mullaguri.thanuj/leetcode/CLAUDE.md`
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/docs/specs/2026-12-31-folder-ui-design.md`
- Modify: `/Users/mullaguri.thanuj/leetcode/JOURNEY.md`

- [ ] **Step 1: Update `CLAUDE.md`**

In the "Folder UI" bullet, replace the stage 2 sentence `It has a Progress tab and a Problems tab (the problem list, and per problem the attempt replay with line diffs and the rendered \`NOTES.md\`).` with: `It has three tabs: Progress, Problems (the problem list, and per problem the attempt replay with line diffs and the rendered \`NOTES.md\`) and Brain (the pattern graph, pattern notes and prerequisite edges).`

In the "Sync workflow" section, in the sync suite's `Tests:` bullet, replace the words `76 tests on` with `77 tests after the Brain stage; 76 on` (the date `2026-12-31` that follows stays). Then, after the sentence ending `add a prerequisite edge only after the user approves that line.`, insert: ` To propose an edge before approval, write it as \`- draft: <prerequisite> -> <pattern>\` in \`brain/prerequisites.md\`: the builder ignores such a line, and the Brain tab shows it as "drafted, awaiting your approval". When the user approves it in chat, rewrite it as \`- <prerequisite> -> <pattern>\` and rebuild the brain.`

- [ ] **Step 2: Update the spec status**

In `/Users/mullaguri.thanuj/leetcode/tools/docs/specs/2026-12-31-folder-ui-design.md`, replace the line `Status: draft, awaiting user review` with `Status: approved on 2026-12-31; built in three stages (Progress, Problems, Brain)`.

- [ ] **Step 3: Add a `JOURNEY.md` entry**

Add a `## 2026-12-31 (tooling): folder UI, stage 3 (Brain tab)` section: what was built (the reader, the route, the layout, the renderers, the pinning test), the verified counts from Step 4 and which tests the user ran, the browser check and accessibility scores from Task 6, anything that went wrong, and what is pending (the `leetcode.doocs.org` allowlist entry is the user's to remove; there are no drafted edges yet).

- [ ] **Step 4: Full verification**

Run in the sandbox: `node --test $(ls /Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs | grep -v server.test.mjs)` and report the three `ℹ` lines.

Ask the user to run, in their own terminal, and paste the `ℹ tests/pass/fail` lines (expect `ℹ tests 176`, `ℹ pass 176`, `ℹ fail 0` for the UI command, which is the 173 above plus the 3 socket tests, and `ℹ tests 77`, `ℹ pass 77`, `ℹ fail 0` for the sync command, which was 76 before Task 1):

`node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs"`

`node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/*.test.mjs"`

Never write that the socket tests pass before seeing the pasted output.

- [ ] **Step 5: Commit, then finish the branch**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add CLAUDE.md JOURNEY.md tools/docs/specs/2026-12-31-folder-ui-design.md && git commit -q -m "docs: stage 3 (Brain tab) in CLAUDE.md, the spec status and JOURNEY.md"
```

After the user's pasted runs show no failures, use superpowers:finishing-a-development-branch. The repo has no remote, so the choices are a local fast-forward merge into `main` or leaving the branch; the user decides.
