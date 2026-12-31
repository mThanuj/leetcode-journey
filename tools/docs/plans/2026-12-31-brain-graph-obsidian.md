# Obsidian-Style Brain Graph Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the layered boxes-and-rows graph on the Brain tab with an Obsidian-style graph: force-directed dots sized by their links, labels beside them, thin links, drag/pan/zoom, and a hover and focus spotlight that dims everything but a dot and its neighbours.

**Architecture:** Two new pure modules (`graph-math.mjs`, `force-layout.mjs`) do the geometry and a deterministic force simulation. `render-brain.mjs` stays a pure string renderer and draws from a `{ positions, view, size }` object passed in. A thin `graph-view.mjs` owns that state across the page's full redraws, runs the settling animation, and handles pointer, wheel, focus and button events by delegation on `#app`. The data side (`/api/brain`, `lib/brain.mjs`, `graphModel`) is untouched.

**Tech Stack:** Node 26 (`/opt/homebrew/bin/node`), `node:test`, plain HTML/CSS/SVG/ES modules. No npm dependencies, no `package.json`, no build step.

**Spec:** `/Users/mullaguri.thanuj/leetcode-journey/tools/docs/specs/2026-12-31-brain-graph-obsidian-design.md` (approved in chat on 2026-12-31: follows the page theme, plain wheel zooms).

**Builds on:** the folder UI as merged on `main` (stages 1 to 3, hot reload, the status footer). Work on `main` only; the user asked for no branches in this repo.

**Dry run:** every file and patch in tasks 1 to 5 below was built in a scratch copy of `tools/` first, before this plan was offered. Measured there: 234 non-socket UI tests, 234 pass, three whole-suite runs in a row (190 today; 237 with the 3 socket tests, which the user runs). The dry run also found and fixed four things that are now built into the code and tests below: a flaky file-watcher test from the hot-reload work (task 1), a repulsion blow-up that flung one dot 3,482 px away (task 3), float-order dependence in the layout (task 3), and weak assertions in the interaction tests. Five deliberate breakages of the interaction code were each caught by a test. The Brain page rendered from the real `brain/` folder with 0 panel errors. After the plan was written, its own code blocks and patches were extracted and applied, in order, to a fresh copy of the repo: the non-socket UI suite read 190, 203, 214, 215 and 234 passing at the five task checkpoints, exactly the counts below, and the task 4 red step showed the 10 failures named there. **Not done yet:** the browser checks (task 6), the user's socket-test run, and the user's hand check of wheel zoom.

## Scope of this plan

In: the force layout, the new graph markup and styles, the interaction layer, the fix for two flaky watcher tests, removing the layered layout, docs, journal and memory. **Not in this plan:** saving layouts across page reloads, search and filters, label fading by zoom level, node colour groups, a one-hop local graph, touch gestures beyond the trackpad pinch, a spatial index for graphs of more than a few hundred nodes, and keeping keyboard focus across a live redraw (a pre-existing behaviour on every tab).

## Global Constraints

- Node ES modules (`.mjs`), no npm dependencies, no `package.json`, no build step.
- Read-only UI: no module under `tools/ui/` imports a file-writing function (`test/no-writes.test.mjs` enforces it). The new modules import nothing from `node:fs`.
- Everything rendered from files is untrusted and escaped. No inline `style=` and no inline event-handler attributes.
- Drafted versus approved edges, and solved versus unsolved problems, are told apart by line style, dot fill and text, never by colour alone. Light and dark mode follow `prefers-color-scheme`; the graph uses the existing theme tokens only (`--bg`, `--panel`, `--text`, `--muted`, `--line`, `--accent`), so the 7:1 text checks keep covering it.
- Graph text is at least 12 px. Buttons are at least 44 px high. Every dot is a real link with a name that contains the text drawn on it. No `<title>` child on a dot.
- Exactly one `<h1>` and one `<main id="main">` per page; heading levels never skip; every `<nav>` has a unique `aria-label`.
- `prefers-reduced-motion: reduce` turns off the settling animation and all transitions.
- The sandbox blocks listening sockets (`listen EPERM`). Tests that open a port live in `server.test.mjs` only, and the user runs them. Never start or stop the user's UI server; the user's server serves `public/` changes live.
- Every command uses absolute paths. Commit locally on `main` with the repo-local identity already set; no AI attribution anywhere. Never commit anything under `data/`.
- Because the user's open page reloads itself on every `public/` edit, the Brain tab can look half-built between tasks 4 and 5. Say so in the task 4 report.
- UI test command (non-socket): `find /Users/mullaguri.thanuj/leetcode-journey/tools/ui/test -maxdepth 1 -name '*.test.mjs' ! -name server.test.mjs | sort | xargs /opt/homebrew/bin/node --test 2>&1 | grep -E "^ℹ (tests|pass|fail|cancelled)|^✖"`. In zsh an unquoted `$FILES` is not split into arguments, which is why `xargs` is used.

## File Structure

```
tools/ui/
  public/
    graph-math.mjs        radiusOf, linksOf, degrees, neighbours, zoom and pan maths, edgeEnds     (new)
    force-layout.mjs      createLayout: deterministic force simulation                              (new)
    graph-view.mjs        graph state across redraws, animation loop, pointer/wheel/focus/buttons   (new)
    render-brain.mjs      renderGraph rewritten: dots, labels, links, controls, optional graph state
    page.mjs              passes state.graph to the Brain page
    app.mjs               prepareGraph before draw, resumeGraph after, attachGraph once
    styles.css            .graph rules replaced
    graph-layout.mjs      DELETED (layered layout)
  test/
    graph-math.test.mjs        (new)
    force-layout.test.mjs      (new)
    graph-view.test.mjs        (new)
    graph-view-dom.test.mjs    (new, fake DOM)
    render-brain.test.mjs      updated for the new markup, 8 new tests
    a11y.test.mjs              + 1 test
    stream.test.mjs, server-reload.test.mjs   watcher-timing fix
    graph-layout.test.mjs      DELETED
```

Expected counts of non-socket UI tests after each task: task 1: 190, task 2: 203, task 3: 214, task 4: 215, task 5: 234.

---

### Task 1: Make the two file-watcher tests stable

These two tests were added with the hot-reload work. They create a real file watcher and write the file once, straight away. Under load the operating system can start reporting changes later than that write, so the event is missed. In the dry run the wiring test failed in 2 of 3 whole-suite runs while passing alone 5 of 5. The fix touches the file repeatedly until the first reload shows the watcher is live, then counts a fresh burst. The pause between touches (400 ms) must be longer than the stream's debounce (150 ms), or the debounce never fires: a first attempt with 100 ms failed 8 of 8 runs.

**Files:**
- Modify: `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/stream.test.mjs`
- Modify: `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/server-reload.test.mjs`

**Interfaces:**
- Consumes: `createStream({ journeyRoot, publicDir, debounceMs })` and `createServer({ journeyRoot, publicDir })` as they are.
- Produces: nothing new; the same two tests, stable.

- [ ] **Step 1: Apply the fix**

```bash
cat > /tmp/watcher-tests.patch <<'PATCH'
--- a/tools/ui/test/stream.test.mjs
+++ b/tools/ui/test/stream.test.mjs
@@ -153,10 +153,20 @@
     const b = new FakeRes();
     stream.add(a);
     stream.add(b);
+    // The OS needs a moment before it reports file changes, so touch the file until the first reload shows the watcher is live.
+    const end = Date.now() + 5000;
+    for (let n = 0; Date.now() < end && !(a.text.includes('"type":"reload"') && b.text.includes('"type":"reload"')); n += 1) {
+      put('public/styles.css', `a { color: #${n} }`);
+      await sleep(100);
+    }
+    assert.ok(a.text.includes('"type":"reload"') && b.text.includes('"type":"reload"'), 'reload reached both clients');
+    await sleep(300); // let trailing events and the debounce flush, then count a fresh burst
+    a.chunks.length = 0;
+    b.chunks.length = 0;
     put('public/styles.css', 'a { color: red }');
     put('public/app.mjs', 'export {};');
     put('public/styles.css', 'a { color: blue }');
-    assert.ok(await until(() => a.text.includes('"type":"reload"') && b.text.includes('"type":"reload"')), 'reload reached both clients');
+    assert.ok(await until(() => a.text.includes('"type":"reload"') && b.text.includes('"type":"reload"')), 'the burst reached both clients');
     await sleep(200);
     for (const res of [a, b]) assert.equal(res.text.split('"type":"reload"').length - 1, 1);
   } finally {
--- a/tools/ui/test/server-reload.test.mjs
+++ b/tools/ui/test/server-reload.test.mjs
@@ -30,9 +30,13 @@
     const res = new FakeRes();
     stream.add(res);
     assert.match(res.text, /"type":"hello","boot":"/);
-    put('public/index.html', '<!doctype html><title>changed</title>');
-    const end = Date.now() + 3000;
-    while (Date.now() < end && !res.text.includes('"type":"reload"')) await new Promise((resolve) => setTimeout(resolve, 25));
+    // The OS needs a moment before it reports file changes, so touch the file until the first reload shows it is live.
+    // The pause is longer than the stream's 150 ms debounce, so each touch can produce its own reload.
+    const end = Date.now() + 8000;
+    for (let n = 0; Date.now() < end && !res.text.includes('"type":"reload"'); n += 1) {
+      put('public/index.html', `<!doctype html><title>changed ${n}</title>`);
+      await new Promise((resolve) => setTimeout(resolve, 400));
+    }
     assert.match(res.text, /"type":"reload"/);
   } finally {
     stream.close();
PATCH
cd /tmp && git -C /Users/mullaguri.thanuj/leetcode-journey apply --check /tmp/watcher-tests.patch && git -C /Users/mullaguri.thanuj/leetcode-journey apply /tmp/watcher-tests.patch && echo applied
```

Expected: `applied`.

- [ ] **Step 2: Run the two tests alone**

```bash
T=/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test; /opt/homebrew/bin/node --test $T/stream.test.mjs $T/server-reload.test.mjs 2>&1 | grep -E "^ℹ (tests|pass|fail)|^✖"
```

Expected: `ℹ tests 10`, `ℹ pass 10`, `ℹ fail 0`.

- [ ] **Step 3: Run the whole non-socket suite eight times**

```bash
T=/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test; for i in 1 2 3 4 5 6 7 8; do find $T -maxdepth 1 -name '*.test.mjs' ! -name server.test.mjs | sort | xargs /opt/homebrew/bin/node --test 2>&1 | grep -E "^ℹ (tests|pass|fail)|^✖" | tr '\n' ' '; echo; done
```

Expected: eight lines, each `ℹ tests 190 ℹ pass 190 ℹ fail 0`. If any run fails, stop and report the failing test and its output; do not retry until it passes.

- [ ] **Step 4: Commit**

```bash
cd /tmp && git -C /Users/mullaguri.thanuj/leetcode-journey add -- tools/ui/test/stream.test.mjs tools/ui/test/server-reload.test.mjs && git -C /Users/mullaguri.thanuj/leetcode-journey commit -q -m "ui: file-watcher tests keep touching the file until the first reload shows the watcher is live" && git -C /Users/mullaguri.thanuj/leetcode-journey log --oneline -1
```

---

### Task 2: Graph maths (pure)

Dot sizes, which links count, neighbours for the spotlight, zoom and pan maths, and where a link starts and ends. Pure, importable in Node and the browser.

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/public/graph-math.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/graph-math.test.mjs`

**Interfaces:**
- Consumes: a graph model `{ nodes: [{ id, type }], tags: [{ from, to }], prerequisites: [{ from, to, draft }] }` (what `graphModel()` in `render-brain.mjs` returns).
- Produces (all named exports): `MIN_ZOOM = 0.4`, `MAX_ZOOM = 4`; `radiusOf(type, degree) -> number`; `linksOf(model) -> [{ from, to, kind: 'tag' | 'prerequisite', draft? }]` (self links and links to unknown nodes dropped); `degrees(model) -> Map<id, number>`; `neighbours(model, id) -> Set<id>`; `clampZoom(k) -> number`; `toScreen(view, { x, y }) -> { x, y }`; `toWorld(view, { x, y }) -> { x, y }`; `zoomAt(view, factor, cx, cy) -> view`; `panIntoView(view, point, size, margin = 40) -> view` (the same object when nothing needs to move); `fitView(points, size, pad = 60) -> view`; `edgeEnds(a, b, ra, rb, pad = 2) -> { x1, y1, x2, y2 }`. A view is `{ k, tx, ty }`; a size is `{ w, h }`.

- [ ] **Step 1: Write the failing test**

Create `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/graph-math.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ZOOM, MIN_ZOOM, clampZoom, degrees, edgeEnds, fitView, linksOf, neighbours, panIntoView, radiusOf, toScreen, toWorld, zoomAt } from '../public/graph-math.mjs';

const model = {
  nodes: [
    { id: 'pattern:a', type: 'pattern' },
    { id: 'pattern:b', type: 'pattern' },
    { id: 'problem:p', type: 'problem' },
    { id: 'problem:q', type: 'problem' },
    { id: 'problem:lonely', type: 'problem' },
  ],
  tags: [
    { from: 'problem:p', to: 'pattern:a' },
    { from: 'problem:p', to: 'pattern:b' },
    { from: 'problem:q', to: 'pattern:a' },
    { from: 'problem:q', to: 'pattern:ghost' },
    { from: 'problem:q', to: 'problem:q' },
  ],
  prerequisites: [{ from: 'pattern:a', to: 'pattern:b', draft: true }],
};

test('radiusOf grows with the number of links, and a pattern is bigger than a problem with the same links', () => {
  assert.ok(radiusOf('pattern', 4) > radiusOf('pattern', 1));
  assert.ok(radiusOf('problem', 4) > radiusOf('problem', 0));
  for (const d of [0, 1, 3, 9]) assert.ok(radiusOf('pattern', d) > radiusOf('problem', d));
  assert.equal(radiusOf('problem', -3), radiusOf('problem', 0));
});

test('linksOf keeps tag and prerequisite links between known nodes and drops self links and unknown ends', () => {
  assert.equal(linksOf(model).length, 4);
});

test('degrees count tag, approved and drafted links, and nothing else', () => {
  const d = degrees(model);
  assert.equal(d.get('pattern:a'), 3);
  assert.equal(d.get('pattern:b'), 2);
  assert.equal(d.get('problem:p'), 2);
  assert.equal(d.get('problem:q'), 1);
  assert.equal(d.get('problem:lonely'), 0);
});

test('neighbours are the nodes one link away, in either direction', () => {
  assert.deepEqual([...neighbours(model, 'pattern:a')].sort(), ['pattern:b', 'problem:p', 'problem:q']);
  assert.deepEqual([...neighbours(model, 'problem:p')].sort(), ['pattern:a', 'pattern:b']);
  assert.deepEqual([...neighbours(model, 'problem:lonely')], []);
  assert.deepEqual([...neighbours(model, 'no-such-node')], []);
});

test('clampZoom stays within the zoom limits', () => {
  assert.equal(clampZoom(0.01), MIN_ZOOM);
  assert.equal(clampZoom(99), MAX_ZOOM);
  assert.equal(clampZoom(1.5), 1.5);
});

test('toScreen and toWorld undo each other', () => {
  const view = { k: 2.5, tx: 30, ty: -12 };
  const p = { x: 17, y: -40 };
  const back = toWorld(view, toScreen(view, p));
  assert.ok(Math.abs(back.x - p.x) < 1e-9 && Math.abs(back.y - p.y) < 1e-9);
});

test('zoomAt keeps the world point under the pointer where it was', () => {
  for (const [view, factor, cx, cy] of [
    [{ k: 1, tx: 0, ty: 0 }, 1.25, 200, 100],
    [{ k: 1.7, tx: -40, ty: 25 }, 0.8, 640, 310],
    [{ k: 0.5, tx: 300, ty: 200 }, 2, 10, 500],
  ]) {
    const before = toWorld(view, { x: cx, y: cy });
    const next = zoomAt(view, factor, cx, cy);
    const after = toWorld(next, { x: cx, y: cy });
    assert.ok(Math.abs(before.x - after.x) < 1e-9 && Math.abs(before.y - after.y) < 1e-9);
    assert.ok(Math.abs(next.k - view.k * factor) < 1e-12);
  }
});

test('zoomAt clamps at the limits and still keeps the point fixed', () => {
  const view = { k: 3.9, tx: 10, ty: 20 };
  const next = zoomAt(view, 5, 100, 100);
  assert.equal(next.k, MAX_ZOOM);
  const a = toWorld(view, { x: 100, y: 100 });
  const b = toWorld(next, { x: 100, y: 100 });
  assert.ok(Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9);
  assert.equal(zoomAt({ k: 0.41, tx: 0, ty: 0 }, 0.1, 5, 5).k, MIN_ZOOM);
});

test('zooming in and then out by the same factor returns to the same view', () => {
  const view = { k: 1.3, tx: 55, ty: -10 };
  const there = zoomAt(view, 1.25, 321, 123);
  const back = zoomAt(there, 1 / 1.25, 321, 123);
  for (const key of ['k', 'tx', 'ty']) assert.ok(Math.abs(back[key] - view[key]) < 1e-9, key);
});

test('panIntoView leaves a visible point alone and moves a hidden one just inside the margin', () => {
  const size = { w: 800, h: 500 };
  const view = { k: 1, tx: 0, ty: 0 };
  assert.equal(panIntoView(view, { x: 400, y: 250 }, size, 40), view);
  const moved = panIntoView(view, { x: 1000, y: -100 }, size, 40);
  const s = toScreen(moved, { x: 1000, y: -100 });
  assert.equal(s.x, 760);
  assert.equal(s.y, 40);
  assert.equal(moved.k, 1);
});

test('fitView centres the points, zooms out when they are too wide, and never zooms in past 1', () => {
  const size = { w: 800, h: 500 };
  const small = fitView([{ x: -10, y: 0 }, { x: 10, y: 0 }], size);
  assert.equal(small.k, 1);
  assert.deepEqual(toScreen(small, { x: 0, y: 0 }), { x: 400, y: 250 });
  const wide = fitView([{ x: -2000, y: 0 }, { x: 2000, y: 0 }], size);
  assert.ok(wide.k < 1 && wide.k >= MIN_ZOOM);
  const l = toScreen(wide, { x: -2000, y: 0 }).x;
  const r = toScreen(wide, { x: 2000, y: 0 }).x;
  assert.ok(l >= 59.999 && r <= 740.001 || wide.k === MIN_ZOOM);
  assert.deepEqual(fitView([], size), { k: 1, tx: 400, ty: 250 });
});

test('edgeEnds draws a link from the edge of one dot to the edge of the other, leaving room for an arrowhead', () => {
  const e = edgeEnds({ x: 0, y: 0 }, { x: 100, y: 0 }, 10, 8, 2);
  assert.deepEqual(e, { x1: 10, y1: 0, x2: 90, y2: 0 });
  const diagonal = edgeEnds({ x: 0, y: 0 }, { x: 30, y: 40 }, 5, 5, 0);
  assert.ok(Math.abs(Math.hypot(diagonal.x1, diagonal.y1) - 5) < 1e-9);
  assert.ok(Math.abs(Math.hypot(diagonal.x2 - 30, diagonal.y2 - 40) - 5) < 1e-9);
});

test('edgeEnds falls back to centre to centre when the dots nearly touch', () => {
  assert.deepEqual(edgeEnds({ x: 0, y: 0 }, { x: 12, y: 0 }, 10, 8, 2), { x1: 0, y1: 0, x2: 12, y2: 0 });
});
```

- [ ] **Step 2: Run it to see it fail**

```bash
/opt/homebrew/bin/node --test /Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/graph-math.test.mjs 2>&1 | grep -E "^ℹ (tests|pass|fail)|ERR_MODULE_NOT_FOUND"
```

Expected: `ERR_MODULE_NOT_FOUND` for `graph-math.mjs`, `ℹ fail 1`.

- [ ] **Step 3: Write the module**

Create `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/public/graph-math.mjs`:

```js
export const MIN_ZOOM = 0.4;
export const MAX_ZOOM = 4;

// Dot radius in pixels. Patterns are bigger than problems; both grow with the number of links.
export function radiusOf(type, degree) {
  const d = Math.max(0, degree);
  return type === 'pattern' ? 7 + 2.5 * Math.sqrt(d) : 5 + 1.5 * Math.sqrt(d);
}

// The links that count, as { from, to, kind: 'tag' | 'prerequisite', draft? }: between nodes that exist, never from a node to itself.
export function linksOf(model) {
  const ids = new Set(model.nodes.map((n) => n.id));
  const all = [
    ...model.tags.map((l) => ({ from: l.from, to: l.to, kind: 'tag' })),
    ...model.prerequisites.map((l) => ({ from: l.from, to: l.to, kind: 'prerequisite', draft: l.draft })),
  ];
  return all.filter((l) => l.from !== l.to && ids.has(l.from) && ids.has(l.to));
}

export function degrees(model) {
  const out = new Map(model.nodes.map((n) => [n.id, 0]));
  for (const l of linksOf(model)) {
    out.set(l.from, out.get(l.from) + 1);
    out.set(l.to, out.get(l.to) + 1);
  }
  return out;
}

export function neighbours(model, id) {
  const out = new Set();
  for (const l of linksOf(model)) {
    if (l.from === id) out.add(l.to);
    else if (l.to === id) out.add(l.from);
  }
  return out;
}

export const clampZoom = (k) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));

// A view is { k, tx, ty }: the world point (x, y) is drawn at (k * x + tx, k * y + ty) pixels.
export const toScreen = (view, p) => ({ x: view.k * p.x + view.tx, y: view.k * p.y + view.ty });
export const toWorld = (view, p) => ({ x: (p.x - view.tx) / view.k, y: (p.y - view.ty) / view.k });

// Zooms by `factor` (clamped) and keeps the world point under the screen point (cx, cy) where it was.
export function zoomAt(view, factor, cx, cy) {
  const k = clampZoom(view.k * factor);
  const world = toWorld(view, { x: cx, y: cy });
  return { k, tx: cx - k * world.x, ty: cy - k * world.y };
}

// Moves the view as little as needed so the world point is at least `margin` pixels inside `size`. Returns the same
// view object when the point is already inside.
export function panIntoView(view, point, size, margin = 40) {
  const s = toScreen(view, point);
  const dx = s.x < margin ? margin - s.x : s.x > size.w - margin ? size.w - margin - s.x : 0;
  const dy = s.y < margin ? margin - s.y : s.y > size.h - margin ? size.h - margin - s.y : 0;
  return dx === 0 && dy === 0 ? view : { k: view.k, tx: view.tx + dx, ty: view.ty + dy };
}

// Centres the points in `size`. Zooms out (never in past 1) when they do not fit within `pad` pixels of the edge.
export function fitView(points, size, pad = 60) {
  if (points.length === 0) return { k: 1, tx: size.w / 2, ty: size.h / 2 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = clampZoom(Math.min(1, (size.w - 2 * pad) / Math.max(1, maxX - minX), (size.h - 2 * pad) / Math.max(1, maxY - minY)));
  return { k, tx: size.w / 2 - (k * (minX + maxX)) / 2, ty: size.h / 2 - (k * (minY + maxY)) / 2 };
}

// Where a link is drawn: from the edge of dot `a` to the edge of dot `b` (radii ra and rb, plus `pad` at the b end so an
// arrowhead is not buried). Dots that nearly touch fall back to centre to centre.
export function edgeEnds(a, b, ra, rb, pad = 2) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d <= ra + rb + pad + 1) return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  const ux = dx / d;
  const uy = dy / d;
  return { x1: a.x + ux * ra, y1: a.y + uy * ra, x2: b.x - ux * (rb + pad), y2: b.y - uy * (rb + pad) };
}
```

- [ ] **Step 4: Run it to see it pass, then the whole suite**

```bash
/opt/homebrew/bin/node --test /Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/graph-math.test.mjs 2>&1 | grep -E "^ℹ (tests|pass|fail)|^✖"
find /Users/mullaguri.thanuj/leetcode-journey/tools/ui/test -maxdepth 1 -name '*.test.mjs' ! -name server.test.mjs | sort | xargs /opt/homebrew/bin/node --test 2>&1 | grep -E "^ℹ (tests|pass|fail|cancelled)|^✖"
```

Expected: `ℹ tests 13`, `ℹ pass 13`, `ℹ fail 0`; then the suite: `ℹ tests 203`, `ℹ pass 203`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
cd /tmp && git -C /Users/mullaguri.thanuj/leetcode-journey add -- tools/ui/public/graph-math.mjs tools/ui/test/graph-math.test.mjs && git -C /Users/mullaguri.thanuj/leetcode-journey commit -q -m "ui: graph maths (dot sizes, neighbours, zoom and pan, link ends) for the Brain graph" && git -C /Users/mullaguri.thanuj/leetcode-journey log --oneline -1
```

---

### Task 3: Force layout (pure)

A deterministic force simulation: links pull their ends together, dots push each other apart (capped at close range), a weak pull to the centre keeps separate groups in frame, and dots never overlap. It warm-starts from earlier positions so a new problem appears near its pattern without moving anything else.

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/public/force-layout.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/force-layout.test.mjs`

**Interfaces:**
- Consumes: `degrees`, `linksOf`, `radiusOf` from `graph-math.mjs` (task 2), and a graph model.
- Produces: `createLayout(model, { previous = null, seed = 1 } = {})` returning `{ positions: Map<id, { x, y }> (live objects, updated in place), step(): boolean (true while still moving), settle(maxTicks = 600): void, pin(id, x, y): void, release(id): void, reheat(alpha = 0.3): void, isSettled(): boolean }`. `previous` is a `Map<id, { x, y }>`; with at least one match the layout starts warm (alpha 0.3), otherwise hot (alpha 1).

- [ ] **Step 1: Write the failing test**

Create `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/force-layout.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLayout } from '../public/force-layout.mjs';
import { degrees, linksOf, radiusOf } from '../public/graph-math.mjs';

const real = {
  nodes: [
    { id: 'pattern:array', type: 'pattern' },
    { id: 'pattern:hash-table', type: 'pattern' },
    { id: 'pattern:prefix-sum', type: 'pattern' },
    { id: 'problem:1', type: 'problem' },
    { id: 'problem:2848', type: 'problem' },
    { id: 'problem:3942', type: 'problem' },
  ],
  tags: [
    { from: 'problem:1', to: 'pattern:array' },
    { from: 'problem:1', to: 'pattern:hash-table' },
    { from: 'problem:2848', to: 'pattern:array' },
    { from: 'problem:2848', to: 'pattern:hash-table' },
    { from: 'problem:2848', to: 'pattern:prefix-sum' },
    { from: 'problem:3942', to: 'pattern:array' },
  ],
  prerequisites: [],
};

function grid(patterns, problemsPer) {
  const model = { nodes: [], tags: [], prerequisites: [] };
  for (let p = 0; p < patterns; p += 1) model.nodes.push({ id: `pattern:p${String(p).padStart(2, '0')}`, type: 'pattern' });
  for (let q = 0; q < patterns * problemsPer; q += 1) {
    const id = `problem:q${String(q).padStart(3, '0')}`;
    model.nodes.push({ id, type: 'problem' });
    for (let t = 0; t < 1 + (q % 3); t += 1) model.tags.push({ from: id, to: `pattern:p${String((q * 7 + t * 11) % patterns).padStart(2, '0')}` });
  }
  for (let p = 1; p < patterns; p += 3) model.prerequisites.push({ from: `pattern:p${String(p - 1).padStart(2, '0')}`, to: `pattern:p${String(p).padStart(2, '0')}`, draft: p % 2 === 0 });
  return model;
}

const settled = (model, options) => {
  const layout = createLayout(model, options);
  layout.settle();
  return layout;
};
const dist = (layout, a, b) => Math.hypot(layout.positions.get(a).x - layout.positions.get(b).x, layout.positions.get(a).y - layout.positions.get(b).y);
const snapshot = (layout) => [...layout.positions].map(([id, p]) => [id, p.x, p.y]).sort((a, b) => (a[0] < b[0] ? -1 : 1));

test('the same graph always settles to the same positions, whatever order the nodes and links come in', () => {
  const again = { ...real, nodes: [...real.nodes].reverse(), tags: [...real.tags].reverse() };
  assert.deepEqual(snapshot(settled(real)), snapshot(settled(real)));
  assert.deepEqual(snapshot(settled(again)), snapshot(settled(real)));
});

test('every position is a finite number and the layout comes to rest', () => {
  const layout = settled(real);
  assert.equal(layout.isSettled(), true);
  assert.equal(layout.positions.size, 6);
  for (const p of layout.positions.values()) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});

test('after settling no two dots overlap', () => {
  for (const model of [real, grid(8, 6)]) {
    const layout = settled(model);
    const deg = degrees(model);
    const type = new Map(model.nodes.map((n) => [n.id, n.type]));
    const ids = model.nodes.map((n) => n.id);
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const apart = dist(layout, ids[i], ids[j]) - radiusOf(type.get(ids[i]), deg.get(ids[i])) - radiusOf(type.get(ids[j]), deg.get(ids[j]));
        assert.ok(apart > 0, `${ids[i]} and ${ids[j]} overlap by ${-apart}`);
      }
    }
  }
});

test('linked dots end up nearer each other than unlinked ones, on average', () => {
  const model = grid(8, 6);
  const layout = settled(model);
  const linked = new Set(linksOf(model).flatMap((l) => [`${l.from}|${l.to}`, `${l.to}|${l.from}`]));
  const ids = model.nodes.map((n) => n.id);
  const sums = { linked: [0, 0], unlinked: [0, 0] };
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const bucket = linked.has(`${ids[i]}|${ids[j]}`) ? sums.linked : sums.unlinked;
      bucket[0] += dist(layout, ids[i], ids[j]);
      bucket[1] += 1;
    }
  }
  assert.ok(sums.linked[0] / sums.linked[1] < (sums.unlinked[0] / sums.unlinked[1]) / 1.5);
});

test('two groups with no link between them stay close to the centre instead of drifting apart', () => {
  const two = { nodes: [], tags: [], prerequisites: [] };
  for (const group of ['a', 'b']) {
    two.nodes.push({ id: `pattern:${group}`, type: 'pattern' });
    for (let i = 0; i < 10; i += 1) {
      two.nodes.push({ id: `problem:${group}${i}`, type: 'problem' });
      two.tags.push({ from: `problem:${group}${i}`, to: `pattern:${group}` });
    }
  }
  const layout = settled(two);
  for (const p of layout.positions.values()) assert.ok(Math.hypot(p.x, p.y) < 400);
});

test('adding a node keeps the existing dots where they were and puts the new one near the dots it links to', () => {
  const before = settled(real);
  const grown = {
    ...real,
    nodes: [...real.nodes, { id: 'problem:9999', type: 'problem' }],
    tags: [...real.tags, { from: 'problem:9999', to: 'pattern:prefix-sum' }],
  };
  const warm = createLayout(grown, { previous: before.positions });
  for (const [id, p] of before.positions) {
    assert.deepEqual(warm.positions.get(id), p, `${id} moved before the first step`);
  }
  assert.ok(dist(warm, 'problem:9999', 'pattern:prefix-sum') < 40, 'the new dot did not start near its pattern');
  warm.settle();
  for (const [id, p] of before.positions) {
    const q = warm.positions.get(id);
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 60, `${id} moved too far`);
  }
  assert.ok(dist(warm, 'problem:9999', 'pattern:prefix-sum') < 150);
});

test('an empty graph and a single node are fine', () => {
  const none = createLayout({ nodes: [], tags: [], prerequisites: [] });
  none.settle();
  assert.equal(none.positions.size, 0);
  const one = settled({ nodes: [{ id: 'pattern:solo', type: 'pattern' }], tags: [], prerequisites: [] });
  const p = one.positions.get('pattern:solo');
  assert.ok(Math.hypot(p.x, p.y) < 5);
});

test('self links, links to unknown nodes and cycles are ignored or terminate', () => {
  const odd = {
    nodes: [{ id: 'pattern:a', type: 'pattern' }, { id: 'pattern:b', type: 'pattern' }, { id: 'pattern:c', type: 'pattern' }],
    tags: [{ from: 'pattern:a', to: 'pattern:a' }, { from: 'pattern:a', to: 'pattern:ghost' }],
    prerequisites: [
      { from: 'pattern:a', to: 'pattern:b', draft: false },
      { from: 'pattern:b', to: 'pattern:c', draft: false },
      { from: 'pattern:c', to: 'pattern:a', draft: true },
    ],
  };
  const layout = settled(odd);
  assert.equal(layout.isSettled(), true);
  assert.equal(layout.positions.size, 3);
  for (const p of layout.positions.values()) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});

test('a pinned dot stays exactly where it was put, and goes back into the layout when released', () => {
  const layout = settled(real);
  layout.pin('problem:1', 600, 500);
  layout.settle();
  assert.deepEqual({ ...layout.positions.get('problem:1') }, { x: 600, y: 500 });
  const away = dist(layout, 'problem:1', 'pattern:array');
  layout.release('problem:1');
  layout.settle();
  assert.ok(dist(layout, 'problem:1', 'pattern:array') < away / 2, 'the dot was not pulled back toward its pattern');
  layout.pin('no-such-node', 1, 1);
  layout.release('no-such-node');
});

test('step reports whether the layout is still moving, and reheat wakes a settled layout', () => {
  const layout = createLayout(real);
  assert.equal(layout.isSettled(), false);
  assert.equal(layout.step(), true);
  layout.settle();
  assert.equal(layout.step(), false);
  layout.reheat(0.3);
  assert.equal(layout.isSettled(), false);
  assert.equal(layout.step(), true);
});

test('300 nodes settle within a generous time budget', () => {
  const model = grid(30, 9);
  assert.equal(model.nodes.length, 300);
  const t0 = performance.now();
  const layout = settled(model);
  assert.equal(layout.isSettled(), true);
  assert.ok(performance.now() - t0 < 3000, 'took too long');
  for (const p of layout.positions.values()) assert.ok(Math.hypot(p.x, p.y) < 1000, 'a dot was flung far from the rest');
});
```

- [ ] **Step 2: Run it to see it fail**

```bash
/opt/homebrew/bin/node --test /Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/force-layout.test.mjs 2>&1 | grep -E "^ℹ (tests|pass|fail)|ERR_MODULE_NOT_FOUND"
```

Expected: `ERR_MODULE_NOT_FOUND` for `force-layout.mjs`.

- [ ] **Step 3: Write the module**

Create `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/public/force-layout.mjs`:

```js
import { degrees, linksOf, radiusOf } from './graph-math.mjs';

const TAG_LENGTH = 70;
const PREREQ_LENGTH = 110;
const SPRING = 0.08;
const REPEL = 1500;
const REPEL_RANGE = 240;
const REPEL_MIN = 10; // closer than this the push stops growing, so two dots that start almost on top of each other are not flung apart
const CENTER = 0.02;
const GAP = 6;
const COLLIDE = 0.7;
const DAMPING = 0.6;
const KEEP = 0.9772; // alpha is multiplied by this every tick: about 300 ticks from 1 down to ALPHA_MIN
const ALPHA_MIN = 0.001;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A force layout of the graph model { nodes, tags, prerequisites }. Deterministic: nodes are handled in sorted-id
// order and every random choice comes from one seeded generator. `previous` (a Map of id to { x, y }) keeps the
// dots that already had a place where they were, and puts a new dot near the dots it links to.
export function createLayout(model, { previous = null, seed = 1 } = {}) {
  const nodes = [...model.nodes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const n = nodes.length;
  const index = new Map(nodes.map((node, i) => [node.id, i]));
  const deg = degrees(model);
  const radius = nodes.map((node) => radiusOf(node.type, deg.get(node.id)));
  // Sorted, so the order the links arrive in never changes the floating-point sums and the layout is exactly repeatable.
  const links = linksOf(model)
    .map((l) => ({ a: index.get(l.from), b: index.get(l.to), length: l.kind === 'tag' ? TAG_LENGTH : PREREQ_LENGTH }))
    .sort((p, q) => p.a - q.a || p.b - q.b || p.length - q.length);
  const adjacent = nodes.map(() => []);
  for (const { a, b } of links) {
    adjacent[a].push(b);
    adjacent[b].push(a);
  }

  const rand = mulberry32(seed);
  const pos = nodes.map(() => ({ x: 0, y: 0 }));
  const placed = nodes.map(() => false);
  let carried = 0;
  nodes.forEach((node, i) => {
    const p = previous?.get(node.id);
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
      pos[i] = { x: p.x, y: p.y };
      placed[i] = true;
      carried += 1;
    }
  });
  let spiral = 0;
  for (let i = 0; i < n; i += 1) {
    if (placed[i]) continue;
    const near = adjacent[i].filter((j) => placed[j]);
    if (near.length > 0) {
      const cx = near.reduce((sum, j) => sum + pos[j].x, 0) / near.length;
      const cy = near.reduce((sum, j) => sum + pos[j].y, 0) / near.length;
      pos[i] = { x: cx + (rand() - 0.5) * 40, y: cy + (rand() - 0.5) * 40 };
    } else {
      const r = 40 * Math.sqrt(spiral); // the first free dot sits at the origin
      const angle = spiral * 2.399963;
      pos[i] = { x: r * Math.cos(angle), y: r * Math.sin(angle) };
      spiral += 1;
    }
    placed[i] = true;
  }

  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  const pinned = new Map();
  let alpha = carried > 0 ? 0.3 : 1; // a layout that keeps earlier positions starts warm, not hot

  function step() {
    if (alpha < ALPHA_MIN) return false;
    alpha *= KEEP;
    for (const { a, b, length } of links) {
      const dx = pos[b].x - pos[a].x;
      const dy = pos[b].y - pos[a].y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const f = ((d - length) / d) * SPRING * alpha * 0.5;
      vx[a] += dx * f;
      vy[a] += dy * f;
      vx[b] -= dx * f;
      vy[b] -= dy * f;
    }
    for (let i = 0; i < n; i += 1) {
      vx[i] -= pos[i].x * CENTER * alpha;
      vy[i] -= pos[i].y * CENTER * alpha;
      for (let j = i + 1; j < n; j += 1) {
        let dx = pos[j].x - pos[i].x;
        let dy = pos[j].y - pos[i].y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 1e-6) {
          dx = (i - j) * 1e-3;
          dy = 1e-3;
          d2 = dx * dx + dy * dy;
        }
        const d = Math.sqrt(d2);
        if (d2 <= REPEL_RANGE * REPEL_RANGE) {
          const k = (REPEL * alpha) / (Math.max(d2, REPEL_MIN * REPEL_MIN) * d);
          vx[i] -= dx * k;
          vy[i] -= dy * k;
          vx[j] += dx * k;
          vy[j] += dy * k;
        }
        const least = radius[i] + radius[j] + GAP;
        if (d < least) {
          const push = ((least - d) / d) * 0.5 * COLLIDE;
          vx[i] -= dx * push;
          vy[i] -= dy * push;
          vx[j] += dx * push;
          vy[j] += dy * push;
        }
      }
    }
    for (let i = 0; i < n; i += 1) {
      const hold = pinned.get(i);
      if (hold) {
        pos[i].x = hold.x;
        pos[i].y = hold.y;
        vx[i] = 0;
        vy[i] = 0;
      } else {
        vx[i] *= DAMPING;
        vy[i] *= DAMPING;
        pos[i].x += vx[i];
        pos[i].y += vy[i];
      }
    }
    return alpha >= ALPHA_MIN;
  }

  const reheat = (a = 0.3) => {
    alpha = Math.max(alpha, a);
  };

  return {
    positions: new Map(nodes.map((node, i) => [node.id, pos[i]])),
    step,
    settle(maxTicks = 600) {
      for (let tick = 0; tick < maxTicks && step(); tick += 1);
    },
    pin(id, x, y) {
      const i = index.get(id);
      if (i === undefined) return;
      pinned.set(i, { x, y });
      pos[i].x = x;
      pos[i].y = y;
      reheat();
    },
    release(id) {
      const i = index.get(id);
      if (i === undefined) return;
      pinned.delete(i);
      reheat();
    },
    reheat,
    isSettled: () => alpha < ALPHA_MIN,
  };
}
```

- [ ] **Step 4: Run it to see it pass, then the whole suite**

```bash
/opt/homebrew/bin/node --test /Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/force-layout.test.mjs 2>&1 | grep -E "^ℹ (tests|pass|fail)|^✖"
find /Users/mullaguri.thanuj/leetcode-journey/tools/ui/test -maxdepth 1 -name '*.test.mjs' ! -name server.test.mjs | sort | xargs /opt/homebrew/bin/node --test 2>&1 | grep -E "^ℹ (tests|pass|fail|cancelled)|^✖"
```

Expected: `ℹ tests 11`, `ℹ pass 11`, `ℹ fail 0`; then the suite: `ℹ tests 214`, `ℹ pass 214`, `ℹ fail 0`.

- [ ] **Step 5: Prove the 300-node test catches the old blow-up**

The close-range cap (`REPEL_MIN`) exists because without it one dot of a 300-node graph was flung 3,482 px away. Check that the test notices:

```bash
D=/Users/mullaguri.thanuj/leetcode-journey/tools/ui; sed 's/Math.max(d2, REPEL_MIN \* REPEL_MIN)/d2/' $D/public/force-layout.mjs > $D/public/force-layout-nocap.mjs && sed "s#../public/force-layout.mjs#../public/force-layout-nocap.mjs#" $D/test/force-layout.test.mjs > $D/test/nocap.test.mjs && /opt/homebrew/bin/node --test $D/test/nocap.test.mjs 2>&1 | grep -E "^✖|^ℹ (pass|fail)"; rm -f $D/public/force-layout-nocap.mjs $D/test/nocap.test.mjs; git -C /Users/mullaguri.thanuj/leetcode-journey status --short
```

Expected: `✖ 300 nodes settle within a generous time budget` and `ℹ fail 1`; the last command prints no `force-layout-nocap` or `nocap` files (the two temporary files are removed).

- [ ] **Step 6: Commit**

```bash
cd /tmp && git -C /Users/mullaguri.thanuj/leetcode-journey add -- tools/ui/public/force-layout.mjs tools/ui/test/force-layout.test.mjs && git -C /Users/mullaguri.thanuj/leetcode-journey commit -q -m "ui: deterministic force layout for the Brain graph" && git -C /Users/mullaguri.thanuj/leetcode-journey log --oneline -1
```

---

### Task 4: The new graph markup and styles (static, settled)

The renderer draws dots with labels beside them, thin links, the three view buttons and the legend, from a `graph` state object when one is passed and from a settled throwaway layout when not. The styles replace the box rules. After this task the Brain tab shows the new look as a still picture; task 5 makes it move. The layered layout is deleted.

**Files:**
- Modify: `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/public/render-brain.mjs`, `public/page.mjs`, `public/styles.css`
- Modify (tests): `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/render-brain.test.mjs`, `test/a11y.test.mjs`
- Delete: `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/public/graph-layout.mjs`, `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/graph-layout.test.mjs`

**Interfaces:**
- Consumes: `createLayout` (task 3); `degrees`, `edgeEnds`, `fitView`, `neighbours`, `radiusOf`, `toScreen` (task 2).
- Produces: `render-brain.mjs` exports `DEFAULT_SIZE = { w: 900, h: 560 }` and `graphModel(brain)` as before; `renderBrainView({ brain, selected, graph = null })` and `renderBrainPage({ overview, brain, selected, live, graph = null })`, where `graph` is `{ positions: Map<id, { x, y }>, view, size }`. Markup contract used by task 5: each dot is `<a class="node node-pattern|node-problem" data-id data-r data-near transform="translate(x y)">`; problem dots also carry `data-solved="true|false"`; links are `<line class="edge edge-tag|edge-prereq|edge-draft" data-a data-b>`; the buttons are `<button type="button" data-graph="zoom-in|zoom-out|reset">`; the SVG is `svg.graph`.

- [ ] **Step 1: Update the tests (they will fail against the old renderer)**

```bash
cat > /tmp/brain-render-tests.patch <<'PATCH'
--- a/tools/ui/test/render-brain.test.mjs
+++ b/tools/ui/test/render-brain.test.mjs
@@ -63,10 +63,10 @@
   assert.match(html, /<a class="node node-pattern" href="#\/brain\/hash-table"/);
   assert.match(html, /<a class="node node-problem" href="#\/problems\/two-sum"/);
   assert.match(html, /aria-label="array pattern, 2 problems"/);
-  assert.match(html, /aria-label="✔ 1\. Two Sum, solved"/);
-  assert.match(html, /aria-label="3942\. Min &lt;b&gt;Ops&lt;\/b&gt;, not solved"/);
-  assert.match(html, />✔ 1<\/text>/);
-  assert.match(html, />3942<\/text>/);
+  assert.match(html, /aria-label="✔ 1 Two Sum, solved"/);
+  assert.match(html, /aria-label="3942 Min &lt;b&gt;Ops&lt;\/b&gt;, not solved"/);
+  assert.match(html, /<tspan class="label-short">✔ 1<\/tspan>/);
+  assert.match(html, /<tspan class="label-short">3942<\/tspan>/);
 });
 
 test('approved and drafted prerequisites are drawn differently, and each tag is a plain line', () => {
@@ -154,14 +154,78 @@
   assert.match(renderTabs('brain'), /<a href="#\/brain" aria-current="page">Brain<\/a>/);
 });
 
-test('each problem node names itself with the text drawn on it (label-content-name-mismatch)', () => {
+test('each node names itself with the text drawn on it, at rest and while its full title shows (label-content-name-mismatch)', () => {
   const html = renderBrainView({ brain, selected: null });
-  const nodes = [...html.matchAll(/<a class="node node-problem" href="[^"]*" aria-label="([^"]*)">[^]*?<text [^>]*>([^<]*)<\/text><\/a>/g)];
-  assert.equal(nodes.length, 2);
-  for (const [, label, drawn] of nodes) assert.ok(label.includes(drawn), `"${drawn}" is not in "${label}"`);
+  const problems = [...html.matchAll(/<a class="node node-problem" href="[^"]*" aria-label="([^"]*)"[^>]*>[^]*?<tspan class="label-short">([^<]*)<\/tspan><tspan class="label-full">([^<]*)<\/tspan>/g)];
+  assert.equal(problems.length, 2);
+  for (const [, label, short, full] of problems) {
+    assert.ok(label.includes(short), `"${short}" is not in "${label}"`);
+    assert.ok(label.includes(short + full), `"${short + full}" is not in "${label}"`);
+  }
+  const patterns = [...html.matchAll(/<a class="node node-pattern" href="[^"]*" aria-label="([^"]*)"[^>]*>[^]*?<text class="label"[^>]*>([^<]*)<\/text>/g)];
+  assert.equal(patterns.length, 3); // array, hash-table, and two-pointers from the draft
+  for (const [, label, drawn] of patterns) assert.ok(label.includes(drawn), `"${drawn}" is not in "${label}"`);
 });
 
 test('problem nodes carry no <title> child, so their visible text is only the number they draw', () => {
   const html = renderBrainView({ brain, selected: null });
   assert.doesNotMatch(html, /<a class="node node-problem"[^>]*>(?:(?!<\/a>)[^])*<title>/);
 });
+
+test('every node has a 44 px hit area, and a dot that grows with its links', () => {
+  const html = renderBrainView({ brain, selected: null });
+  assert.equal(html.split('<circle class="hit" r="22"/>').length - 1, 5); // 3 patterns (one from a draft) and 2 problems
+  const radius = (id) => Number(html.match(new RegExp(`data-id="${id}" data-r="([0-9.]+)"`))[1]);
+  assert.ok(radius('pattern:array') > radius('problem:min-ops'));
+  assert.ok(radius('pattern:array') > radius('pattern:hash-table') - 0.001);
+  assert.ok(radius('problem:two-sum') > radius('problem:min-ops'));
+});
+
+test('each node lists the ids of its neighbours for the hover spotlight', () => {
+  const html = renderBrainView({ brain, selected: null });
+  assert.match(html, /data-id="problem:two-sum" data-r="[0-9.]+" data-near="pattern:array pattern:hash-table"/);
+  assert.match(html, /data-id="problem:min-ops" data-r="[0-9.]+" data-near="pattern:array"/);
+});
+
+test('links name their two ends, and only prerequisite links carry an arrow', () => {
+  const html = renderBrainView({ brain, selected: null });
+  assert.equal(html.split('<line class="edge ').length - 1, 5);
+  assert.match(html, /<line class="edge edge-tag" data-a="problem:two-sum" data-b="pattern:array"/);
+  assert.equal(html.split('marker-end="url(#arrow)"').length - 1, 2);
+  assert.doesNotMatch(html, /edge-tag"[^>]*marker-end/);
+});
+
+test('positions and the view come from the graph state the page passes in', () => {
+  const positions = new Map([['pattern:array', { x: 100, y: 50 }]]);
+  const graph = { positions, view: { k: 2, tx: 10, ty: 20 }, size: { w: 640, h: 400 } };
+  const html = renderBrainView({ brain, selected: null, graph });
+  assert.match(html, /<svg class="graph" viewBox="0 0 640 400"/);
+  assert.match(html, /data-id="pattern:array"[^>]*transform="translate\(210\.0 120\.0\)"/);
+  assert.doesNotMatch(html, /data-id="pattern:hash-table"/);
+});
+
+test('without a graph state the same graph always renders the same markup', () => {
+  assert.equal(renderBrainView({ brain, selected: null }), renderBrainView({ brain, selected: null }));
+});
+
+test('the zoom and pan controls are real buttons with visible text, in a labelled group', () => {
+  const html = renderBrainView({ brain, selected: null });
+  assert.match(html, /<div class="graph-tools" role="group" aria-label="Graph view">/);
+  for (const [action, text] of [['zoom-in', 'Zoom in'], ['zoom-out', 'Zoom out'], ['reset', 'Reset view']]) {
+    assert.match(html, new RegExp(`<button type="button" data-graph="${action}">${text}</button>`));
+  }
+});
+
+test('the full problem title is visible text only inside the hover and focus label, never a title child', () => {
+  const html = renderBrainView({ brain, selected: null });
+  assert.equal(html.split('class="label-full"').length - 1, 2);
+  assert.match(html, /<tspan class="label-full"> Two Sum<\/tspan>/);
+  assert.doesNotMatch(html, /<title>/);
+});
+
+test('a graph with no nodes says how problems get there instead of drawing an empty canvas', () => {
+  const empty = { ...brain, graph: { ok: true, nodes: [], edges: [] }, prerequisites: { ok: true, approved: [], drafts: [] } };
+  const html = renderBrainView({ brain: empty, selected: null });
+  assert.match(html, /No problems synced yet\. Solve one on leetcode\.com and it appears here\./);
+  assert.doesNotMatch(html, /<svg/);
+});
--- a/tools/ui/test/a11y.test.mjs
+++ b/tools/ui/test/a11y.test.mjs
@@ -196,3 +196,10 @@
   assert.match(ruleBody('html'), /scroll-padding-bottom:/);
   assert.doesNotMatch(css, /scroll-margin-top:\s*4\.5rem/);
 });
+
+test('the graph tools are buttons at least 44px high, the spotlight dims everything else, and motion can be turned off', () => {
+  assert.match(css, /\.graph-tools button \{[^}]*min-height: 44px/);
+  assert.match(css, /\.graph\.has-focus \.node:not\(\.is-near\), \.graph\.has-focus \.edge:not\(\.is-near\) \{ opacity: 0\.2; \}/);
+  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[^}]*\.graph \.node, \.graph \.edge \{ transition: none; \}/);
+  assert.match(css, /\.graph \.hit \{ fill: transparent; \}/);
+});
PATCH
cd /tmp && git -C /Users/mullaguri.thanuj/leetcode-journey apply --check /tmp/brain-render-tests.patch && git -C /Users/mullaguri.thanuj/leetcode-journey apply /tmp/brain-render-tests.patch && echo applied
```

Expected: `applied`.

- [ ] **Step 2: Run them to see them fail**

```bash
T=/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test; /opt/homebrew/bin/node --test $T/render-brain.test.mjs $T/a11y.test.mjs 2>&1 | grep -E "^ℹ (tests|pass|fail)|^✖"
```

Expected: `ℹ tests 42`, `ℹ pass 32`, `ℹ fail 10`. The ten are the new hit-area, neighbour-list, links, graph-state, controls, full-title, empty-graph and graph-tools tests, plus the two changed ones ("the graph is a labelled group of links" and "each node names itself with the text drawn on it").

- [ ] **Step 3: Apply the renderer, page and style changes, and remove the layered layout**

```bash
cat > /tmp/brain-render-code.patch <<'PATCH'
--- a/tools/ui/public/render-brain.mjs
+++ b/tools/ui/public/render-brain.mjs
@@ -1,12 +1,13 @@
-import { layoutGraph } from './graph-layout.mjs';
+import { createLayout } from './force-layout.mjs';
+import { degrees, edgeEnds, fitView, neighbours, radiusOf, toScreen } from './graph-math.mjs';
 import { renderMarkdown } from './markdown.mjs';
 import { escapeHtml, panelError, renderFrame } from './render.mjs';
 import { brainHref, problemHref } from './route.mjs';
 
 const e = escapeHtml;
-const PATTERN = { w: 140, h: 34 };
-const PROBLEM = { w: 96, h: 30 };
-const shorten = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
+export const DEFAULT_SIZE = { w: 900, h: 560 };
+const HIT_RADIUS = 22; // a 44 px target around every dot
+const LABEL_GAP = 6;
 const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
 
 // Nodes and edges to draw: graph.json's nodes and tag edges, the approved edges and the drafts from
@@ -35,40 +36,63 @@
   return { nodes, tags: graph.edges.filter((edge) => edge.kind === 'tag'), prerequisites };
 }
 
-function renderGraph(model, selected, solved) {
-  const layout = layoutGraph({ nodes: model.nodes, prerequisites: model.prerequisites, tags: model.tags });
-  const at = (id) => layout.positions[id];
+// The graph to draw: the caller's live state { positions, view, size }, or (tests, first paint) a throwaway layout settled here.
+function resolveGraph(model, graph) {
+  if (graph?.positions && graph.view && graph.size) return graph;
+  const layout = createLayout(model);
+  layout.settle();
+  const size = graph?.size ?? DEFAULT_SIZE;
+  return { positions: layout.positions, view: fitView([...layout.positions.values()], size), size };
+}
+
+const px = (n) => n.toFixed(1);
+
+function renderGraph(model, selected, solved, graph) {
+  const { positions, view, size } = resolveGraph(model, graph);
+  const deg = degrees(model);
+  const radii = new Map(model.nodes.map((n) => [n.id, radiusOf(n.type, deg.get(n.id) ?? 0)]));
+  const at = (id) => (positions.has(id) ? toScreen(view, positions.get(id)) : null);
   const countFor = (id) => model.tags.filter((t) => t.to === id).length;
-  const edges = [];
-  for (const t of model.tags) {
-    const a = at(t.from);
-    const b = at(t.to);
-    if (a && b) edges.push(`<line class="edge edge-tag" x1="${a.x}" y1="${a.y - PROBLEM.h / 2}" x2="${b.x}" y2="${b.y + PATTERN.h / 2}"/>`);
-  }
-  for (const p of model.prerequisites) {
-    const a = at(p.from);
-    const b = at(p.to);
-    if (a && b) {
-      edges.push(`<line class="edge ${p.draft ? 'edge-draft' : 'edge-prereq'}" x1="${a.x}" y1="${a.y + PATTERN.h / 2}" x2="${b.x}" y2="${b.y - PATTERN.h / 2}" marker-end="url(#arrow)"/>`);
-    }
-  }
+
+  const line = (cls, from, to, arrow) => {
+    const a = at(from);
+    const b = at(to);
+    if (!a || !b) return '';
+    const ends = arrow ? edgeEnds(a, b, radii.get(from), radii.get(to)) : { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
+    const marker = arrow ? ' marker-end="url(#arrow)"' : '';
+    return `<line class="${cls}" data-a="${e(from)}" data-b="${e(to)}" x1="${px(ends.x1)}" y1="${px(ends.y1)}" x2="${px(ends.x2)}" y2="${px(ends.y2)}"${marker}/>`;
+  };
+  const edges = [
+    ...model.tags.map((t) => line('edge edge-tag', t.from, t.to, false)),
+    ...model.prerequisites.map((p) => line(`edge ${p.draft ? 'edge-draft' : 'edge-prereq'}`, p.from, p.to, true)),
+  ];
+
   const nodes = model.nodes.filter((n) => at(n.id)).map((n) => {
-    const { x, y } = at(n.id);
+    const p = at(n.id);
+    const r = radii.get(n.id);
+    const near = [...neighbours(model, n.id)].join(' ');
+    const common = `data-id="${e(n.id)}" data-r="${r.toFixed(2)}" data-near="${e(near)}" transform="translate(${px(p.x)} ${px(p.y)})"`;
+    const shapes = `<circle class="hit" r="${HIT_RADIUS}"/><circle class="dot" r="${r.toFixed(2)}"/>`;
+    const labelX = (r + LABEL_GAP).toFixed(2);
     if (n.type === 'pattern') {
       const current = n.name === selected ? ' aria-current="true"' : '';
       const label = `${n.name} pattern, ${plural(countFor(n.id), 'problem')}`;
-      return `<a class="node node-pattern" href="${e(brainHref(n.name))}" aria-label="${e(label)}"${current}><rect x="${x - PATTERN.w / 2}" y="${y - PATTERN.h / 2}" width="${PATTERN.w}" height="${PATTERN.h}" rx="8"/><text x="${x}" y="${y}">${e(shorten(n.name, 18))}</text></a>`;
+      return `<a class="node node-pattern" href="${e(brainHref(n.name))}" aria-label="${e(label)}"${current} ${common}>${shapes}<text class="label" x="${labelX}" y="0">${e(n.name)}</text></a>`;
     }
     const done = solved.has(n.titleSlug);
     const drawn = `${done ? '✔ ' : ''}${n.frontendId}`;
-    const label = `${drawn}. ${n.title}, ${done ? 'solved' : 'not solved'}`;
-    return `<a class="node node-problem" href="${e(problemHref(n.titleSlug))}" aria-label="${e(label)}"><rect x="${x - PROBLEM.w / 2}" y="${y - PROBLEM.h / 2}" width="${PROBLEM.w}" height="${PROBLEM.h}" rx="4"/><text x="${x}" y="${y}">${done ? '✔ ' : ''}${e(n.frontendId)}</text></a>`;
+    const label = `${drawn} ${n.title}, ${done ? 'solved' : 'not solved'}`;
+    return `<a class="node node-problem" href="${e(problemHref(n.titleSlug))}" aria-label="${e(label)}" data-solved="${done}" ${common}>${shapes}<text class="label" x="${labelX}" y="0"><tspan class="label-short">${e(drawn)}</tspan><tspan class="label-full"> ${e(n.title)}</tspan></text></a>`;
   });
-  const defs = '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path class="arrow" d="M0,0 L10,5 L0,10 z"/></marker></defs>';
-  return `<svg class="graph" viewBox="0 0 ${layout.width} ${layout.height}" role="group" aria-label="Graph of problems and patterns">${defs}${edges.join('')}${nodes.join('')}</svg>`;
+
+  const defs = '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path class="arrow" d="M0,0 L10,5 L0,10 z"/></marker></defs>';
+  const tools = '<div class="graph-tools" role="group" aria-label="Graph view"><button type="button" data-graph="zoom-in">Zoom in</button><button type="button" data-graph="zoom-out">Zoom out</button><button type="button" data-graph="reset">Reset view</button></div>';
+  const svg = `<svg class="graph" viewBox="0 0 ${size.w} ${size.h}" role="group" aria-label="Graph of problems and patterns">${defs}${edges.join('')}${nodes.join('')}</svg>`;
+  return `<div class="graph-wrap">${tools}${svg}</div>`;
 }
 
-const LEGEND = '<p class="muted">✔ marks a solved problem. A plain line joins a problem to its pattern. Solid arrow: approved prerequisite. Dashed arrow: drafted prerequisite, awaiting your approval.</p>';
+const LEGEND = '<p class="muted">✔ marks a solved problem; a bigger dot has more links. A plain line joins a problem to its pattern. Solid arrow: approved prerequisite. Dashed arrow: drafted prerequisite, awaiting your approval. Drag a dot to move it, drag the background to pan, and scroll or pinch over the graph to zoom.</p>';
+const EMPTY = '<p class="muted">No problems synced yet. Solve one on leetcode.com and it appears here.</p>';
 
 function renderPatternList(model, selected) {
   const patterns = model.nodes.filter((n) => n.type === 'pattern').sort((a, b) => a.name.localeCompare(b.name));
@@ -106,22 +130,24 @@
   return `${open}<h3 id="h-note">Pattern note: ${e(selected)}</h3>${body}</section>`;
 }
 
-export function renderBrainView({ brain, selected }) {
+export function renderBrainView({ brain, selected, graph = null }) {
   if (!brain) {
     return `<section class="panel wide" aria-labelledby="h-brain"><h2 id="h-brain">Brain</h2>${panelError('the brain', 'no data')}</section>`;
   }
   const model = graphModel(brain);
-  const graph = brain.graph?.ok
-    ? `${renderGraph(model, selected, new Set(brain.solved ?? []))}${LEGEND}`
-    : panelError('graph.json', brain.graph?.reason ?? 'no data');
+  const drawn = !brain.graph?.ok
+    ? panelError('graph.json', brain.graph?.reason ?? 'no data')
+    : model.nodes.length === 0
+      ? EMPTY
+      : `${renderGraph(model, selected, new Set(brain.solved ?? []), graph)}${LEGEND}`;
   return [
-    `<section class="panel wide" aria-labelledby="h-brain"><h2 id="h-brain">Brain</h2>${graph}</section>`,
+    `<section class="panel wide" aria-labelledby="h-brain"><h2 id="h-brain">Brain</h2>${drawn}</section>`,
     `<section class="panel" aria-labelledby="h-patterns"><h3 id="h-patterns">Patterns</h3>${renderPatternList(model, selected)}</section>`,
     `<section class="panel" aria-labelledby="h-prereqs"><h3 id="h-prereqs">Prerequisites</h3>${renderPrerequisites(brain.prerequisites)}</section>`,
     renderNote(brain, selected),
   ].join('');
 }
 
-export function renderBrainPage({ overview, brain, selected, live }) {
-  return renderFrame({ overview, live, view: 'brain', body: renderBrainView({ brain, selected }) });
+export function renderBrainPage({ overview, brain, selected, live, graph = null }) {
+  return renderFrame({ overview, live, view: 'brain', body: renderBrainView({ brain, selected, graph }) });
 }
--- a/tools/ui/public/page.mjs
+++ b/tools/ui/public/page.mjs
@@ -12,7 +12,7 @@
     const detail = state.detail?.ok && state.detail.problem.slug !== route.slug ? null : state.detail;
     return renderProblemPage({ overview, detail, wantedId: route.attempt, selected: state.selected, previous: state.previous, live });
   }
-  if (route.view === 'brain') return renderBrainPage({ overview, brain: state.brain, selected: route.pattern, live });
+  if (route.view === 'brain') return renderBrainPage({ overview, brain: state.brain, selected: route.pattern, live, graph: state.graph });
   return renderOverview(overview, { live });
 }
 
--- a/tools/ui/public/styles.css
+++ b/tools/ui/public/styles.css
@@ -192,17 +192,62 @@
 .notes p, .notes ul, .notes ol { margin: 0.4rem 0; }
 .notes pre { padding: 0.5rem; border: 1px solid var(--line); border-radius: 6px; overflow: auto; }
 
-.graph { width: 100%; height: auto; }
+.graph-tools { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0 0 0.5rem; }
+.graph-tools button {
+  min-width: 44px;
+  min-height: 44px;
+  padding: 0 0.9rem;
+  font: inherit;
+  color: var(--text);
+  background: var(--panel);
+  border: 1px solid var(--line);
+  border-radius: 6px;
+  cursor: pointer;
+}
+.graph-tools button:hover { border-color: var(--text); }
+
+.graph {
+  display: block;
+  width: 100%;
+  height: clamp(360px, 70vh, 640px);
+  background: var(--bg);
+  border: 1px solid var(--line);
+  border-radius: 8px;
+  cursor: grab;
+  touch-action: none;
+  user-select: none;
+}
+.graph:active { cursor: grabbing; }
 .graph .edge { stroke: var(--muted); stroke-width: 1; fill: none; }
-.graph .edge-prereq { stroke: var(--text); stroke-width: 2.5; }
-.graph .edge-draft { stroke: var(--text); stroke-width: 2.5; stroke-dasharray: 7 5; }
+.graph .edge-prereq { stroke: var(--text); stroke-width: 1.5; }
+.graph .edge-draft { stroke: var(--text); stroke-width: 1.5; stroke-dasharray: 6 4; }
 .graph .arrow { fill: var(--text); }
-.graph .node rect { fill: var(--panel); stroke: var(--text); stroke-width: 1.5; }
-.graph .node-problem rect { stroke-width: 1; }
-.graph .node text { fill: var(--text); font-size: 13px; text-anchor: middle; dominant-baseline: central; }
-.graph a:hover rect { stroke-width: 3; }
+.graph .hit { fill: transparent; }
+.graph .dot { fill: var(--text); stroke: var(--bg); stroke-width: 2; }
+.graph .node-problem .dot { fill: var(--muted); }
+.graph .node-problem[data-solved="false"] .dot { fill: var(--bg); stroke: var(--muted); }
+.graph .label {
+  fill: var(--text);
+  font-size: 13px;
+  dominant-baseline: central;
+  text-anchor: start;
+  paint-order: stroke;
+  stroke: var(--bg);
+  stroke-width: 3px;
+  stroke-linejoin: round;
+}
+.graph .node-pattern .label { font-size: 14px; font-weight: 600; }
+.graph .label-full { display: none; }
+.graph .node:hover .label-full, .graph .node:focus-visible .label-full { display: inline; }
+.graph a:hover .dot { stroke: var(--accent); stroke-width: 3; }
 .graph a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
-.graph a[aria-current="true"] rect { stroke-width: 4; }
+.graph a:focus-visible .dot { stroke: var(--accent); stroke-width: 4; }
+.graph a[aria-current="true"] .dot { stroke: var(--accent); stroke-width: 4; }
+.graph .node, .graph .edge { transition: opacity 0.15s; }
+.graph.has-focus .node:not(.is-near), .graph.has-focus .edge:not(.is-near) { opacity: 0.2; }
+@media (prefers-reduced-motion: reduce) {
+  .graph .node, .graph .edge { transition: none; }
+}
 
 .patterns, .prereqs { list-style: none; margin: 0; padding: 0; }
 .patterns li, .prereqs li { padding: 0.3rem 0; border-top: 1px solid var(--line); }
PATCH
cd /tmp && git -C /Users/mullaguri.thanuj/leetcode-journey apply --check /tmp/brain-render-code.patch && git -C /Users/mullaguri.thanuj/leetcode-journey apply /tmp/brain-render-code.patch && git -C /Users/mullaguri.thanuj/leetcode-journey rm -q tools/ui/public/graph-layout.mjs tools/ui/test/graph-layout.test.mjs && echo applied
grep -rn "graph-layout\|layoutGraph" /Users/mullaguri.thanuj/leetcode-journey/tools/ui/public /Users/mullaguri.thanuj/leetcode-journey/tools/ui/test /Users/mullaguri.thanuj/leetcode-journey/tools/ui/lib || echo "no references to the old layout remain"
```

Expected: `applied`, then `no references to the old layout remain`.

- [ ] **Step 4: Run the changed tests, then the whole suite**

```bash
T=/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test; /opt/homebrew/bin/node --test $T/render-brain.test.mjs $T/a11y.test.mjs $T/page-brain.test.mjs 2>&1 | grep -E "^ℹ (tests|pass|fail)|^✖"
find $T -maxdepth 1 -name '*.test.mjs' ! -name server.test.mjs | sort | xargs /opt/homebrew/bin/node --test 2>&1 | grep -E "^ℹ (tests|pass|fail|cancelled)|^✖"
```

Expected: the three files pass with `ℹ fail 0`; the suite: `ℹ tests 215`, `ℹ pass 215`, `ℹ fail 0` (214, minus the 8 layered-layout tests, plus 8 new render tests, plus 1 style test).

- [ ] **Step 5: Render the real `brain/` folder through the new renderer**

```bash
cat > /tmp/real-brain-render.mjs <<'SCRIPT'
import { readBrain } from '/Users/mullaguri.thanuj/leetcode-journey/tools/ui/lib/brain.mjs';
import { renderBrainView } from '/Users/mullaguri.thanuj/leetcode-journey/tools/ui/public/render-brain.mjs';
const html = renderBrainView({ brain: readBrain('/Users/mullaguri.thanuj/leetcode-journey'), selected: 'array' });
console.log('panel errors:', (html.match(/panel-error/g) ?? []).length);
console.log('dots:', (html.match(/class="dot"/g) ?? []).length, 'links:', (html.match(/<line /g) ?? []).length, 'buttons:', (html.match(/<button /g) ?? []).length, 'current:', (html.match(/aria-current="true"/g) ?? []).length);
SCRIPT
/opt/homebrew/bin/node /tmp/real-brain-render.mjs; rm /tmp/real-brain-render.mjs
```

Expected with the journey as of 2026-12-31 (3 patterns, 3 problems, 6 tag links): `panel errors: 0`, `dots: 6 links: 6 buttons: 3 current: 2`. If the user has since solved more problems the dot and link counts are higher; the panel errors must still be 0.

- [ ] **Step 6: Look at it in the browser (scan-only tool) and scan it**

The user's server serves the new files already. Load the tools with ToolSearch (`select:mcp__plugin_devx-a11y_devx-a11y-mcp__browser_navigate,mcp__plugin_devx-a11y_devx-a11y-mcp__browser_take_screenshot,mcp__plugin_devx-a11y_devx-a11y-mcp__scan_page`), then navigate to `http://127.0.0.1:4173/?fresh=g4#/brain` (a fresh query string forces a real reload), take a viewport screenshot and run `scan_page` with `site: "leetcode-journey"`. Expected in the screenshot: small dots with labels beside them, a bold larger pattern dot per pattern, thin lines, three buttons above the graph, and the footer at the bottom. Expected scan: 0 violations. Then look in `/Users/mullaguri.thanuj/leetcode` and `/Users/mullaguri.thanuj/leetcode-journey/.playwright-mcp` for files the screenshot tool wrote (the tool once re-created the old folder path); remove only the files you made and any empty folders it created, after listing them.

- [ ] **Step 7: Commit, and tell the user the Brain tab is half-built**

```bash
cd /tmp && git -C /Users/mullaguri.thanuj/leetcode-journey add -- tools/ui/public/render-brain.mjs tools/ui/public/page.mjs tools/ui/public/styles.css tools/ui/test/render-brain.test.mjs tools/ui/test/a11y.test.mjs && git -C /Users/mullaguri.thanuj/leetcode-journey commit -q -m "ui: Brain graph drawn as dots with labels beside them (Obsidian style); layered layout retired" && git -C /Users/mullaguri.thanuj/leetcode-journey log --oneline -1 && git -C /Users/mullaguri.thanuj/leetcode-journey status --short
```

Expected: the status shows no staged deletions left over (the `git rm` already staged them, so they are part of this commit) and no unrelated files. Report to the user that the Brain tab shows a still picture until task 5.

---

### Task 5: The graph moves (view state and interactions)

State that survives every redraw, the settling animation, drag a dot, pan, wheel zoom, the three buttons, the hover and focus spotlight, and panning a focused off-screen dot into view. The pure part is tested in Node; the DOM part is tested against a small fake DOM.

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/public/graph-view.mjs`
- Create (tests): `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/graph-view.test.mjs`, `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/graph-view-dom.test.mjs`
- Modify: `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/public/app.mjs`

**Interfaces:**
- Consumes: `createLayout` (task 3); `edgeEnds`, `fitView`, `panIntoView`, `toScreen`, `toWorld`, `zoomAt` (task 2); `DEFAULT_SIZE`, `graphModel` and the markup contract (task 4).
- Produces: `createGraphState()`; `signatureOf(model) -> string`; `prepareGraph(state, brain, { reduceMotion = false } = {}) -> { positions, view, size } | null` (pure, no DOM); `attachGraph(state, root)` (add the listeners once); `resumeGraph(state, root)` (call after each draw). `app.mjs` calls `attachGraph` once, `prepareGraph` before each Brain draw and `resumeGraph` after.

- [ ] **Step 1: Write the failing tests**

Create `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/graph-view.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGraphState, prepareGraph, signatureOf } from '../public/graph-view.mjs';
import { graphModel } from '../public/render-brain.mjs';

const brain = {
  graph: {
    ok: true,
    nodes: [
      { id: 'pattern:array', type: 'pattern', name: 'array' },
      { id: 'pattern:hash-table', type: 'pattern', name: 'hash-table' },
      { id: 'problem:two-sum', type: 'problem', titleSlug: 'two-sum', title: 'Two Sum', frontendId: '1', difficulty: 'Easy', topic: 'arrays' },
    ],
    edges: [
      { from: 'problem:two-sum', to: 'pattern:array', kind: 'tag' },
      { from: 'problem:two-sum', to: 'pattern:hash-table', kind: 'tag' },
    ],
  },
  prerequisites: { ok: true, approved: [], drafts: [] },
  solved: ['two-sum'],
};

const grown = {
  ...brain,
  graph: {
    ok: true,
    nodes: [...brain.graph.nodes, { id: 'problem:2848', type: 'problem', titleSlug: 'cars', title: 'Cars', frontendId: '2848', difficulty: 'Easy', topic: 'arrays' }],
    edges: [...brain.graph.edges, { from: 'problem:2848', to: 'pattern:array', kind: 'tag' }],
  },
};

test('signatureOf is the same for the same graph in any order, and changes when a node, a link or a draft flag does', () => {
  const model = graphModel(brain);
  const shuffled = { ...model, nodes: [...model.nodes].reverse(), tags: [...model.tags].reverse() };
  assert.equal(signatureOf(model), signatureOf(shuffled));
  assert.notEqual(signatureOf(model), signatureOf(graphModel(grown)));
  const drafted = { ...model, prerequisites: [{ from: 'pattern:array', to: 'pattern:hash-table', draft: true }] };
  const approved = { ...model, prerequisites: [{ from: 'pattern:array', to: 'pattern:hash-table', draft: false }] };
  assert.notEqual(signatureOf(drafted), signatureOf(approved));
  assert.notEqual(signatureOf(model), signatureOf(approved));
});

test('prepareGraph gives the renderer positions for every node, a view that fits them, and the size', () => {
  const state = createGraphState();
  const graph = prepareGraph(state, brain, { reduceMotion: true });
  assert.equal(graph.positions.size, 3);
  assert.deepEqual(graph.size, { w: 900, h: 560 });
  assert.ok(graph.view.k > 0 && graph.view.k <= 1);
  assert.equal(state.layout.isSettled(), true);
});

test('prepareGraph without reduced motion leaves the layout moving, for the animation to finish', () => {
  const state = createGraphState();
  prepareGraph(state, brain);
  assert.equal(state.layout.isSettled(), false);
});

test('an unreadable graph gives no graph state', () => {
  const state = createGraphState();
  assert.equal(prepareGraph(state, null), null);
  assert.equal(prepareGraph(state, { graph: { ok: false, reason: 'file not found' } }), null);
});

test('the same graph keeps its layout and positions across redraws', () => {
  const state = createGraphState();
  const first = prepareGraph(state, brain, { reduceMotion: true });
  const layout = state.layout;
  const second = prepareGraph(state, brain, { reduceMotion: true });
  assert.equal(state.layout, layout);
  assert.equal(second.positions, first.positions);
});

test('a new problem starts a new layout from the old positions, so the dots already on screen stay put', () => {
  const state = createGraphState();
  const before = prepareGraph(state, brain, { reduceMotion: true });
  const old = new Map([...before.positions].map(([id, p]) => [id, { ...p }]));
  const after = prepareGraph(state, grown, { reduceMotion: false });
  assert.equal(after.positions.size, 4);
  for (const [id, p] of old) assert.deepEqual({ ...after.positions.get(id) }, p, `${id} moved when the layout was rebuilt`);
  const added = after.positions.get('problem:2848');
  const array = after.positions.get('pattern:array');
  assert.ok(Math.hypot(added.x - array.x, added.y - array.y) < 40, 'the new dot did not start near its pattern');
});

test('the view keeps fitting the graph until the user has moved it, and then stays where they put it', () => {
  const state = createGraphState();
  prepareGraph(state, brain, { reduceMotion: true });
  const fitted = { ...state.view };
  state.layout.pin('problem:two-sum', 900, 0);
  assert.notDeepEqual({ ...prepareGraph(state, brain, { reduceMotion: true }).view }, fitted);
  state.touched = true;
  state.view = { k: 2, tx: 5, ty: 6 };
  assert.deepEqual({ ...prepareGraph(state, brain, { reduceMotion: true }).view }, { k: 2, tx: 5, ty: 6 });
});
```

Create `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/graph-view-dom.test.mjs`:

```js
// The interaction layer of the Brain graph, run against a tiny fake DOM (no browser needed): just enough elements,
// events and animation frames to check what a drag, a click, the wheel, the buttons and the spotlight do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attachGraph, createGraphState, prepareGraph, resumeGraph } from '../public/graph-view.mjs';
import { toWorld } from '../public/graph-math.mjs';

class FakeEl {
  constructor(tag, { classes = [], dataset = {}, parent = null } = {}) {
    this.tag = tag;
    this.classes = new Set(classes);
    this.dataset = dataset;
    this.parent = parent;
    this.children = [];
    this.attrs = {};
    this.isConnected = true;
    this.captured = [];
    this.classList = {
      contains: (name) => this.classes.has(name),
      toggle: (name, force) => {
        const on = force === undefined ? !this.classes.has(name) : force;
        if (on) this.classes.add(name);
        else this.classes.delete(name);
        return on;
      },
    };
    parent?.children.push(this);
  }
  setAttribute(name, value) {
    this.attrs[name] = String(value);
  }
  matches(selector) {
    if (selector === 'a.node') return this.tag === 'a' && this.classes.has('node');
    if (selector === 'svg.graph') return this.tag === 'svg' && this.classes.has('graph');
    if (selector === 'button[data-graph]') return this.tag === 'button' && this.dataset.graph !== undefined;
    return false;
  }
  closest(selector) {
    for (let el = this; el; el = el.parent) if (el.matches(selector)) return el;
    return null;
  }
  contains(other) {
    for (let el = other; el; el = el.parent) if (el === this) return true;
    return false;
  }
  descendants() {
    return this.children.flatMap((c) => [c, ...c.descendants()]);
  }
  querySelectorAll(selector) {
    const [tag, cls] = selector.split('.');
    return this.descendants().filter((el) => el.tag === tag && el.classes.has(cls));
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 900, height: 560 };
  }
  setPointerCapture(id) {
    this.captured.push(id);
  }
}

const brain = {
  graph: {
    ok: true,
    nodes: [
      { id: 'pattern:array', type: 'pattern', name: 'array' },
      { id: 'pattern:hash-table', type: 'pattern', name: 'hash-table' },
      { id: 'problem:two-sum', type: 'problem', titleSlug: 'two-sum', title: 'Two Sum', frontendId: '1', difficulty: 'Easy', topic: 'arrays' },
    ],
    edges: [
      { from: 'problem:two-sum', to: 'pattern:array', kind: 'tag' },
      { from: 'problem:two-sum', to: 'pattern:hash-table', kind: 'tag' },
    ],
  },
  prerequisites: { ok: true, approved: [], drafts: [] },
  solved: ['two-sum'],
};

function setup({ settled = true } = {}) {
  const frames = [];
  globalThis.requestAnimationFrame = (fn) => frames.push(fn);
  const handlers = {};
  const root = {
    handlers,
    addEventListener: (type, fn) => (handlers[type] ??= []).push(fn),
    querySelector: (sel) => root.svg.matches(sel) ? root.svg : null,
  };
  const state = createGraphState();
  prepareGraph(state, brain, { reduceMotion: settled });
  const svg = new FakeEl('svg', { classes: ['graph'] });
  root.svg = svg;
  const near = { 'pattern:array': 'problem:two-sum', 'pattern:hash-table': 'problem:two-sum', 'problem:two-sum': 'pattern:array pattern:hash-table' };
  const nodes = {};
  for (const id of Object.keys(near)) nodes[id] = new FakeEl('a', { classes: ['node'], dataset: { id, r: '8', near: near[id] }, parent: svg });
  const label = new FakeEl('text', { parent: nodes['pattern:array'] });
  const edges = [
    new FakeEl('line', { classes: ['edge', 'edge-tag'], dataset: { a: 'problem:two-sum', b: 'pattern:array' }, parent: svg }),
    new FakeEl('line', { classes: ['edge', 'edge-tag'], dataset: { a: 'problem:two-sum', b: 'pattern:hash-table' }, parent: svg }),
  ];
  const buttons = Object.fromEntries(['zoom-in', 'zoom-out', 'reset'].map((a) => [a, new FakeEl('button', { dataset: { graph: a } })]));
  attachGraph(state, root);
  resumeGraph(state, root);
  const fire = (type, props = {}) => {
    const event = { type, button: 0, pointerId: 1, clientX: 0, clientY: 0, ctrlKey: false, deltaY: 0, deltaMode: 0, prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...props };
    for (const fn of handlers[type] ?? []) fn(event);
    return event;
  };
  const flush = () => {
    for (let guard = 0; guard < 2000 && frames.length > 0; guard += 1) frames.shift()();
  };
  return { state, svg, nodes, label, edges, buttons, fire, flush, frames, root };
}

const screenOf = (state, id) => ({ x: state.view.k * state.layout.positions.get(id).x + state.view.tx, y: state.view.k * state.layout.positions.get(id).y + state.view.ty });

test('hovering a dot keeps it and its neighbours at full strength and dims the rest; leaving restores everything', () => {
  const { svg, nodes, edges, fire } = setup();
  fire('pointerover', { target: nodes['pattern:array'] });
  assert.equal(svg.classes.has('has-focus'), true);
  assert.equal(nodes['pattern:array'].classes.has('is-near'), true);
  assert.equal(nodes['problem:two-sum'].classes.has('is-near'), true);
  assert.equal(nodes['pattern:hash-table'].classes.has('is-near'), false);
  assert.equal(edges[0].classes.has('is-near'), true);
  assert.equal(edges[1].classes.has('is-near'), false);
  fire('pointerleave', {});
  assert.equal(svg.classes.has('has-focus'), false);
  for (const el of [...Object.values(nodes), ...edges]) assert.equal(el.classes.has('is-near'), false);
});

test('moving the pointer onto a label inside the same dot keeps the spotlight; onto the background clears it', () => {
  const { svg, nodes, label, fire } = setup();
  fire('pointerover', { target: nodes['pattern:array'] });
  fire('pointerover', { target: label });
  assert.equal(svg.classes.has('has-focus'), true);
  fire('pointerover', { target: svg });
  assert.equal(svg.classes.has('has-focus'), false);
});

test('keyboard focus runs the same spotlight, blur clears it, and a dot that is off screen is panned into view', () => {
  const { state, svg, nodes, fire } = setup();
  fire('focusin', { target: nodes['problem:two-sum'] });
  assert.equal(svg.classes.has('has-focus'), true);
  assert.equal(nodes['pattern:array'].classes.has('is-near'), true);
  fire('focusout', {});
  assert.equal(svg.classes.has('has-focus'), false);
  state.view = { k: 1, tx: 5000, ty: 0 };
  fire('focusin', { target: nodes['pattern:array'] });
  const s = screenOf(state, 'pattern:array');
  assert.ok(s.x >= 40 - 1e-6 && s.x <= 860 + 1e-6 && s.y >= 40 - 1e-6 && s.y <= 520 + 1e-6, 'the focused dot is still off screen');
  assert.equal(state.touched, true);
});

test('a press that barely moves is a click: the link is followed. A press that moves is a drag: the dot follows the pointer and the click is swallowed', () => {
  const { state, nodes, fire } = setup();
  fire('pointerdown', { target: nodes['pattern:array'], clientX: 100, clientY: 100 });
  fire('pointermove', { target: nodes['pattern:array'], clientX: 102, clientY: 101 });
  fire('pointerup', { target: nodes['pattern:array'], clientX: 102, clientY: 101 });
  const plain = fire('click', { target: nodes['pattern:array'] });
  assert.equal(plain.prevented, false);
  assert.equal(state.touched, false);

  fire('pointerdown', { target: nodes['pattern:array'], clientX: 100, clientY: 100 });
  fire('pointermove', { target: nodes['pattern:array'], clientX: 300, clientY: 250 });
  const want = toWorld(state.view, { x: 300, y: 250 });
  assert.deepEqual({ ...state.layout.positions.get('pattern:array') }, { x: want.x, y: want.y });
  fire('pointerup', { target: nodes['pattern:array'], clientX: 300, clientY: 250 });
  const swallowed = fire('click', { target: nodes['pattern:array'] });
  assert.equal(swallowed.prevented, true);
  assert.equal(swallowed.stopped, true);
  assert.equal(state.touched, true);
  assert.equal(state.layout.isSettled(), false, 'releasing the dot should wake the layout');
});

test('dragging the background pans the view, and it stays where the user put it', () => {
  const { state, svg, fire } = setup();
  const before = { ...state.view };
  fire('pointerdown', { target: svg, clientX: 200, clientY: 200 });
  fire('pointermove', { target: svg, clientX: 230, clientY: 220 });
  assert.deepEqual({ ...state.view }, { k: before.k, tx: before.tx + 30, ty: before.ty + 20 });
  fire('pointerup', { target: svg, clientX: 230, clientY: 220 });
  assert.equal(state.touched, true);
  assert.deepEqual(svg.captured, [1]);
});

test('a press on a button or outside the graph never starts a drag', () => {
  const { state, buttons, fire } = setup();
  fire('pointerdown', { target: buttons['zoom-in'], clientX: 10, clientY: 10 });
  fire('pointermove', { target: buttons['zoom-in'], clientX: 90, clientY: 90 });
  assert.equal(state.touched, false);
  assert.equal(state.drag, null);
});

test('the wheel zooms around the pointer and keeps the page from scrolling; outside the graph it does nothing', () => {
  const { state, svg, buttons, fire } = setup();
  const k0 = state.view.k;
  const before = toWorld(state.view, { x: 300, y: 200 });
  const e = fire('wheel', { target: svg, clientX: 300, clientY: 200, deltaY: -100 });
  assert.equal(e.prevented, true);
  assert.ok(state.view.k > k0, 'scrolling up should zoom in');
  const after = toWorld(state.view, { x: 300, y: 200 });
  assert.ok(Math.abs(before.x - after.x) < 1e-6 && Math.abs(before.y - after.y) < 1e-6);
  const kAfterWheel = state.view.k;
  fire('wheel', { target: svg, clientX: 300, clientY: 200, deltaY: 100 });
  assert.ok(state.view.k < kAfterWheel);
  const outside = fire('wheel', { target: buttons.reset, deltaY: -100 });
  assert.equal(outside.prevented, false);
});

test('a trackpad pinch (ctrl + wheel) zooms more per unit than a plain wheel does', () => {
  const plain = setup();
  const plainStart = plain.state.view.k;
  plain.fire('wheel', { target: plain.svg, clientX: 450, clientY: 280, deltaY: -10 });
  const pinch = setup();
  const pinchStart = pinch.state.view.k;
  pinch.fire('wheel', { target: pinch.svg, clientX: 450, clientY: 280, deltaY: -10, ctrlKey: true });
  assert.ok(plain.state.view.k > plainStart);
  assert.ok(pinch.state.view.k / pinchStart > plain.state.view.k / plainStart);
});

test('Zoom in, Zoom out and Reset view work from the buttons', () => {
  const { state, buttons, fire } = setup();
  const k0 = state.view.k;
  fire('click', { target: buttons['zoom-in'] });
  assert.ok(Math.abs(state.view.k - k0 * 1.25) < 1e-9);
  assert.equal(state.touched, true);
  fire('click', { target: buttons['zoom-out'] });
  assert.ok(Math.abs(state.view.k - k0) < 1e-9);
  fire('pointerdown', { target: state.svg, clientX: 0, clientY: 0 });
  fire('pointermove', { target: state.svg, clientX: 50, clientY: 50 });
  fire('pointerup', { target: state.svg, clientX: 50, clientY: 50 });
  fire('click', { target: buttons.reset });
  assert.equal(state.touched, false);
  assert.ok(Math.abs(state.view.k - k0) < 1e-9);
});

test('links inside the graph cannot be dragged as links by the browser', () => {
  const { nodes, buttons, fire } = setup();
  assert.equal(fire('dragstart', { target: nodes['pattern:array'] }).prevented, true);
  assert.equal(fire('dragstart', { target: buttons.reset }).prevented, false);
});

test('an unsettled layout animates frame by frame, moving the dots and links on screen, and stops when it is at rest', () => {
  const { state, nodes, edges, frames, flush } = setup({ settled: false });
  assert.equal(frames.length, 1, 'the animation should have been scheduled');
  flush();
  assert.equal(state.layout.isSettled(), true);
  assert.equal(frames.length, 0);
  const s = screenOf(state, 'pattern:array');
  assert.equal(nodes['pattern:array'].attrs.transform, `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`);
  assert.ok(Number.isFinite(Number(edges[0].attrs.x1)) && Number.isFinite(Number(edges[0].attrs.y2)));
});

test('a settled layout schedules nothing, and dragging a dot wakes it up', () => {
  const { nodes, frames, fire } = setup();
  assert.equal(frames.length, 0);
  fire('pointerdown', { target: nodes['pattern:array'], clientX: 100, clientY: 100 });
  fire('pointermove', { target: nodes['pattern:array'], clientX: 200, clientY: 200 });
  assert.equal(frames.length, 1);
});
```

- [ ] **Step 2: Run them to see them fail**

```bash
T=/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test; /opt/homebrew/bin/node --test $T/graph-view.test.mjs $T/graph-view-dom.test.mjs 2>&1 | grep -E "^ℹ (tests|pass|fail)|ERR_MODULE_NOT_FOUND"
```

Expected: `ERR_MODULE_NOT_FOUND` for `graph-view.mjs`.

- [ ] **Step 3: Write the module**

Create `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/public/graph-view.mjs`:

```js
import { createLayout } from './force-layout.mjs';
import { edgeEnds, fitView, panIntoView, toScreen, toWorld, zoomAt } from './graph-math.mjs';
import { DEFAULT_SIZE, graphModel } from './render-brain.mjs';

// Keeps the Brain graph alive across redraws. The page replaces #app's HTML on every live update, so everything that
// must survive (positions, zoom, pan, the running layout, what is hovered) lives in one state object made here, and the
// markup is always rendered from it. Nothing at the top level of this module touches the DOM, so Node can import it.

const TICKS_PER_FRAME = 3;
const DRAG_THRESHOLD = 4; // pixels a press must move before it is a drag and not a click
const BUTTON_ZOOM = 1.25;

export function createGraphState() {
  return {
    size: { ...DEFAULT_SIZE },
    view: null,
    touched: false, // true once the user has panned, zoomed or dragged a dot; until then the view keeps fitting the whole graph
    layout: null,
    signature: '',
    // browser-only, filled in by resumeGraph and the event handlers
    svg: null,
    nodes: new Map(),
    edges: [],
    frame: 0,
    drag: null,
    overId: null,
    focusId: null,
    hover: null,
    suppressClick: false,
    observer: null,
  };
}

// Same string for the same graph, whatever order its parts come in. A different string means a node or link appeared,
// disappeared or changed between approved and drafted.
export function signatureOf(model) {
  const nodes = model.nodes.map((n) => n.id).sort().join(',');
  const tags = model.tags.map((t) => `${t.from}>${t.to}`).sort().join(',');
  const prerequisites = model.prerequisites.map((p) => `${p.from}>${p.to}${p.draft ? '?' : ''}`).sort().join(',');
  return `${nodes}|${tags}|${prerequisites}`;
}

// Called before each draw. Returns what the renderer needs ({ positions, view, size }) or null when there is no graph.
// A new graph shape starts a new layout from the old positions, so nothing already on screen jumps.
export function prepareGraph(state, brain, { reduceMotion = false } = {}) {
  if (!brain?.graph?.ok) return null;
  const model = graphModel(brain);
  const signature = signatureOf(model);
  if (!state.layout || signature !== state.signature) {
    const layout = createLayout(model, { previous: state.layout?.positions ?? null });
    if (reduceMotion) layout.settle();
    state.layout = layout;
    state.signature = signature;
  }
  if (!state.view || !state.touched) state.view = fitView([...state.layout.positions.values()], state.size);
  return { positions: state.layout.positions, view: state.view, size: state.size };
}

function paint(state) {
  if (!state.layout || !state.svg) return;
  const { positions } = state.layout;
  for (const [id, node] of state.nodes) {
    const p = positions.get(id);
    if (!p) continue;
    const s = toScreen(state.view, p);
    node.el.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`);
  }
  for (const edge of state.edges) {
    const a = positions.get(edge.a);
    const b = positions.get(edge.b);
    if (!a || !b) continue;
    const from = toScreen(state.view, a);
    const to = toScreen(state.view, b);
    const ends = edge.arrow
      ? edgeEnds(from, to, state.nodes.get(edge.a)?.r ?? 8, state.nodes.get(edge.b)?.r ?? 8)
      : { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
    edge.el.setAttribute('x1', ends.x1.toFixed(1));
    edge.el.setAttribute('y1', ends.y1.toFixed(1));
    edge.el.setAttribute('x2', ends.x2.toFixed(1));
    edge.el.setAttribute('y2', ends.y2.toFixed(1));
  }
}

function fit(state) {
  if (!state.touched && state.layout) state.view = fitView([...state.layout.positions.values()], state.size);
}

function tick(state) {
  state.frame = 0;
  if (!state.svg?.isConnected || !state.layout) return;
  for (let i = 0; i < TICKS_PER_FRAME; i += 1) state.layout.step();
  fit(state);
  paint(state);
  kick(state);
}

// Runs the layout, a few steps per animation frame, until it is at rest.
function kick(state) {
  if (state.frame || !state.svg || !state.layout || state.layout.isSettled()) return;
  state.frame = requestAnimationFrame(() => tick(state));
}

function measure(state) {
  const svg = state.svg;
  if (!svg?.isConnected) return;
  const box = svg.getBoundingClientRect();
  const w = Math.round(box.width);
  const h = Math.round(box.height);
  if (w < 50 || h < 50 || (w === state.size.w && h === state.size.h)) return;
  state.size = { w, h };
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); // one world unit at zoom 1 is one pixel, so text keeps its size
  fit(state);
  paint(state);
}

const nodeIdOf = (target) => target?.closest?.('a.node')?.dataset.id ?? null;

function applyHover(state) {
  const svg = state.svg;
  if (!svg) return;
  const id = state.hover && state.nodes.has(state.hover) ? state.hover : null;
  svg.classList.toggle('has-focus', id !== null);
  const near = new Set(id ? [id, ...(state.nodes.get(id).el.dataset.near ?? '').split(' ').filter(Boolean)] : []);
  for (const [nodeId, node] of state.nodes) node.el.classList.toggle('is-near', near.has(nodeId));
  for (const edge of state.edges) edge.el.classList.toggle('is-near', id !== null && (edge.a === id || edge.b === id));
}

function refreshHover(state) {
  state.hover = state.overId ?? state.focusId;
  applyHover(state);
}

// Called after each draw: finds the new SVG, repaints the spotlight and restarts the layout if it is still moving.
export function resumeGraph(state, root) {
  const svg = root.querySelector('svg.graph');
  state.svg = svg;
  state.nodes = new Map();
  state.edges = [];
  state.observer?.disconnect();
  if (!svg) return;
  for (const el of svg.querySelectorAll('a.node')) state.nodes.set(el.dataset.id, { el, r: Number(el.dataset.r) });
  for (const el of svg.querySelectorAll('line.edge')) {
    state.edges.push({ el, a: el.dataset.a, b: el.dataset.b, arrow: el.classList.contains('edge-prereq') || el.classList.contains('edge-draft') });
  }
  if (typeof ResizeObserver !== 'undefined') {
    state.observer = new ResizeObserver(() => measure(state));
    state.observer.observe(svg);
  }
  applyHover(state);
  kick(state);
}

function act(state, action) {
  if (!state.svg || !state.layout) return;
  if (action === 'reset') {
    state.touched = false;
    fit(state);
  } else {
    const factor = action === 'zoom-in' ? BUTTON_ZOOM : 1 / BUTTON_ZOOM;
    state.view = zoomAt(state.view, factor, state.size.w / 2, state.size.h / 2);
    state.touched = true;
  }
  paint(state);
}

function onPointerDown(state, event) {
  if (event.button !== 0 || !state.svg?.contains(event.target)) return;
  state.drag = { id: nodeIdOf(event.target), pointerId: event.pointerId, x0: event.clientX, y0: event.clientY, view0: { ...state.view }, moved: false };
}

function onPointerMove(state, event) {
  const drag = state.drag;
  if (!drag || event.pointerId !== drag.pointerId || !state.svg) return;
  const dx = event.clientX - drag.x0;
  const dy = event.clientY - drag.y0;
  if (!drag.moved) {
    if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    drag.moved = true;
    state.touched = true;
    state.svg.setPointerCapture?.(event.pointerId);
  }
  if (drag.id) {
    const box = state.svg.getBoundingClientRect();
    const world = toWorld(state.view, { x: event.clientX - box.left, y: event.clientY - box.top });
    state.layout.pin(drag.id, world.x, world.y);
    kick(state);
  } else {
    state.view = { k: drag.view0.k, tx: drag.view0.tx + dx, ty: drag.view0.ty + dy };
    paint(state);
  }
}

function onPointerEnd(state, event) {
  const drag = state.drag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  state.drag = null;
  if (!drag.moved) return;
  if (drag.id) {
    state.layout?.release(drag.id);
    kick(state);
  }
  state.suppressClick = true; // the click that ends a drag must not follow the link under the pointer
  setTimeout(() => {
    state.suppressClick = false;
  }, 50);
}

function onWheel(state, event) {
  if (!state.svg?.contains(event.target) || !state.layout) return;
  event.preventDefault();
  const box = state.svg.getBoundingClientRect();
  const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
  const factor = Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.0015)); // a trackpad pinch arrives as ctrl + wheel with small deltas
  state.view = zoomAt(state.view, factor, event.clientX - box.left, event.clientY - box.top);
  state.touched = true;
  paint(state);
}

function onClick(state, event) {
  if (state.suppressClick && state.svg?.contains(event.target)) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  const button = event.target.closest?.('button[data-graph]');
  if (button) act(state, button.dataset.graph);
}

function onFocusIn(state, event) {
  state.focusId = nodeIdOf(event.target);
  refreshHover(state);
  const p = state.focusId && state.layout?.positions.get(state.focusId);
  if (!p) return;
  const next = panIntoView(state.view, p, state.size, 40); // a dot that takes focus off screen is brought into view
  if (next !== state.view) {
    state.view = next;
    state.touched = true;
    paint(state);
  }
}

// Listeners go on #app itself, which is never replaced, so they survive every redraw.
export function attachGraph(state, root) {
  root.addEventListener('pointerdown', (event) => onPointerDown(state, event));
  root.addEventListener('pointermove', (event) => onPointerMove(state, event));
  root.addEventListener('pointerup', (event) => onPointerEnd(state, event));
  root.addEventListener('pointercancel', (event) => onPointerEnd(state, event));
  root.addEventListener('wheel', (event) => onWheel(state, event), { passive: false });
  root.addEventListener('click', (event) => onClick(state, event), true);
  root.addEventListener('dragstart', (event) => {
    if (event.target.closest?.('svg.graph')) event.preventDefault(); // links are draggable by default and would steal the drag
  });
  root.addEventListener('pointerover', (event) => {
    state.overId = nodeIdOf(event.target);
    refreshHover(state);
  });
  root.addEventListener('pointerleave', () => {
    state.overId = null;
    refreshHover(state);
  });
  root.addEventListener('focusin', (event) => onFocusIn(state, event));
  root.addEventListener('focusout', () => {
    state.focusId = null;
    refreshHover(state);
  });
}
```

- [ ] **Step 4: Run them to see them pass**

```bash
T=/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test; /opt/homebrew/bin/node --test $T/graph-view.test.mjs $T/graph-view-dom.test.mjs 2>&1 | grep -E "^ℹ (tests|pass|fail)|^✖"
```

Expected: `ℹ tests 19` (7 and 12), `ℹ pass 19`, `ℹ fail 0`.

- [ ] **Step 5: Prove the interaction tests have teeth**

Break the module five ways, one at a time, and confirm each break fails a test; then restore it.

```bash
D=/Users/mullaguri.thanuj/leetcode-journey/tools/ui; T=$D/test/graph-view-dom.test.mjs; cp $D/public/graph-view.mjs /tmp/graph-view-backup.mjs
mut() { cp /tmp/graph-view-backup.mjs $D/public/graph-view.mjs; /opt/homebrew/bin/node -e "
const fs=require('fs');const f='$D/public/graph-view.mjs';let t=fs.readFileSync(f,'utf8');const a=process.argv[1],b=process.argv[2];
if(!t.includes(a)) throw new Error('mutation target missing: '+a); fs.writeFileSync(f,t.replace(a,b));" "$1" "$2"; printf '%s -> ' "$3"; /opt/homebrew/bin/node --test $T 2>&1 | grep -E "^ℹ fail" | tr '\n' ' '; echo; }
mut '  state.suppressClick = true; // the click' '  state.suppressClick = false; // the click' 'M1 a dragged dot still follows its link'
mut '  event.preventDefault();
  const box = state.svg.getBoundingClientRect();' '  const box = state.svg.getBoundingClientRect();' 'M2 the wheel no longer stops the page scrolling'
mut '(edge.a === id || edge.b === id)' 'false' 'M3 links are never part of the spotlight'
mut '  const next = panIntoView(state.view, p, state.size, 40);' '  const next = state.view;' 'M4 an off-screen focused dot is not brought into view'
mut 'state.layout.isSettled()) return;
  state.frame' 'false) return;
  state.frame' 'M5 a settled layout keeps animating'
cp /tmp/graph-view-backup.mjs $D/public/graph-view.mjs; rm /tmp/graph-view-backup.mjs; echo "=== restored"; /opt/homebrew/bin/node --test $T 2>&1 | grep -E "^ℹ (pass|fail)" | tr '\n' ' '; echo; git -C /Users/mullaguri.thanuj/leetcode-journey diff --stat -- tools/ui/public/graph-view.mjs | tail -1
```

Expected: each of M1 to M5 prints `ℹ fail` with a number of 1 or more; after the restore, `ℹ pass 12 ℹ fail 0` and no diff output for `graph-view.mjs` (it is still untracked, so the last command prints nothing).

- [ ] **Step 6: Wire it into the page**

```bash
cat > /tmp/brain-app.patch <<'PATCH'
--- a/tools/ui/public/app.mjs
+++ b/tools/ui/public/app.mjs
@@ -1,4 +1,5 @@
 import { focusMain } from './focus.mjs';
+import { attachGraph, createGraphState, prepareGraph, resumeGraph } from './graph-view.mjs';
 import { nextAction } from './live.mjs';
 import { pageTitle, renderPage } from './page.mjs';
 import { statusSummary } from './render.mjs';
@@ -7,7 +8,9 @@
 
 const root = document.getElementById('app');
 const announcer = document.getElementById('status-announce');
-const state = { overview: null, problems: null, detail: null, selected: null, previous: null, brain: null };
+const state = { overview: null, problems: null, detail: null, selected: null, previous: null, brain: null, graph: null };
+const graphState = createGraphState();
+const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 let route = parseRoute(location.hash) ?? { view: 'progress' };
 let live = false;
 let settled = false; // stays false until the stream has opened or failed once, so the first paint is not announced twice
@@ -24,7 +27,9 @@
 }
 
 function draw() {
+  state.graph = route.view === 'brain' ? prepareGraph(graphState, state.brain, { reduceMotion: reducedMotion() }) : null;
   root.innerHTML = renderPage(state, route, { live });
+  if (route.view === 'brain') resumeGraph(graphState, root);
   document.title = pageTitle(route, state);
   announce();
 }
@@ -111,5 +116,6 @@
 });
 
 window.addEventListener('focus', load);
+attachGraph(graphState, root);
 load();
 connect();
PATCH
cd /tmp && git -C /Users/mullaguri.thanuj/leetcode-journey apply --check /tmp/brain-app.patch && git -C /Users/mullaguri.thanuj/leetcode-journey apply /tmp/brain-app.patch && echo applied
for f in app graph-view page; do /opt/homebrew/bin/node --check /Users/mullaguri.thanuj/leetcode-journey/tools/ui/public/$f.mjs && echo "$f.mjs syntax ok"; done
```

Expected: `applied` and three `syntax ok` lines.

- [ ] **Step 7: Run the whole suite**

```bash
find /Users/mullaguri.thanuj/leetcode-journey/tools/ui/test -maxdepth 1 -name '*.test.mjs' ! -name server.test.mjs | sort | xargs /opt/homebrew/bin/node --test 2>&1 | grep -E "^ℹ (tests|pass|fail|cancelled)|^✖"
```

Expected: `ℹ tests 234`, `ℹ pass 234`, `ℹ fail 0`.

- [ ] **Step 8: Commit**

```bash
cd /tmp && git -C /Users/mullaguri.thanuj/leetcode-journey add -- tools/ui/public/graph-view.mjs tools/ui/public/app.mjs tools/ui/test/graph-view.test.mjs tools/ui/test/graph-view-dom.test.mjs && git -C /Users/mullaguri.thanuj/leetcode-journey commit -q -m "ui: Brain graph moves: settling animation, drag, pan, zoom, spotlight, kept across redraws" && git -C /Users/mullaguri.thanuj/leetcode-journey log --oneline -1
```

---

### Task 6: Check it in a real browser, update the docs, and hand it over

The Node tests cover the logic. This task checks the real thing with the interactive browser tools, then records it.

**Files:**
- Modify: `/Users/mullaguri.thanuj/leetcode-journey/CLAUDE.md`, `/Users/mullaguri.thanuj/leetcode-journey/tools/docs/specs/2026-12-31-folder-ui-design.md`, `/Users/mullaguri.thanuj/leetcode-journey/JOURNEY.md`
- Modify (outside the repo): `/Users/mullaguri.thanuj/.claude/projects/-Users-mullaguri-thanuj-leetcode/memory/brain-tab-obsidian-style.md`

**Interfaces:**
- Consumes: everything above, served live by the user's running server at `http://127.0.0.1:4173/`.
- Produces: the verified feature plus its records.

- [ ] **Step 1: Load the interactive browser tools**

Use ToolSearch with `select:mcp__devx-a11y-interactive__browser_navigate,mcp__devx-a11y-interactive__browser_snapshot,mcp__devx-a11y-interactive__browser_hover,mcp__devx-a11y-interactive__browser_click,mcp__devx-a11y-interactive__browser_drag,mcp__devx-a11y-interactive__browser_press_key,mcp__devx-a11y-interactive__browser_take_screenshot,mcp__devx-a11y-interactive__scan_page,mcp__devx-a11y-interactive__audit_keyboard`. If that server cannot reach `127.0.0.1:4173`, say so, run only the scan-only checks (steps 8 and 9) with the `mcp__plugin_devx-a11y_devx-a11y-mcp__*` tools, and list steps 2 to 7 for the user to do by hand. Do not claim they passed.

- [ ] **Step 2: Load the Brain tab and look at it**

Navigate to `http://127.0.0.1:4173/?fresh=g6#/brain`, wait 3 seconds for the graph to settle, take a viewport screenshot. Expected: the dots have settled into a connected cluster centred in the graph area, each problem dot beside its patterns, labels beside the dots, no overlap, all dots inside the frame.

- [ ] **Step 3: Spotlight**

Hover a pattern dot (use the ref from `browser_snapshot`), take a screenshot. Expected: that dot, its problem neighbours and the links between them stay at full strength; every other dot, label and link is dim. Move the pointer onto the empty background and screenshot again. Expected: everything back at full strength. Hover a problem dot. Expected: its full title appears as text beside the number.

- [ ] **Step 4: Drag a dot**

Take a screenshot, drag one problem dot a long way across the graph with `browser_drag` (start ref: the dot; end ref: another dot or the background), wait 2 seconds, screenshot. Expected: the dragged dot moved, the others re-settled around it, and the page did not navigate (the URL still ends in `#/brain`). A plain click on a dot (no drag) must still open its page (`#/problems/<slug>` for a problem, `#/brain/<pattern>` for a pattern).

- [ ] **Step 5: Zoom and pan with the buttons**

Click "Zoom in" twice, screenshot (dots farther apart, labels the same size), click "Zoom out" twice, then drag the background sideways with `browser_drag` and screenshot (the whole cluster shifted). Click "Reset view" and screenshot (back to centred and fitted). Expected: text and dots keep their size through every zoom; only the spacing changes.

- [ ] **Step 6: Keep state across a live redraw**

Zoom in once and drag one dot. Then cause a live redraw without touching the page: the poller rewrites `data/state.json` about every 45 seconds, and the page redraws when it does. Wait up to 60 seconds and screenshot. Expected: the same zoom, the dragged dot in the same place, no re-settling jump, and the hover state still correct if the pointer is on a dot.

- [ ] **Step 7: Keyboard**

Press Tab until a graph dot has focus (`browser_press_key`), screenshot. Expected: a visible focus ring on the dot, the same spotlight as hover, and its full title visible. Press Enter on a pattern dot. Expected: the route becomes `#/brain/<pattern>` and the graph keeps its positions and zoom.

- [ ] **Step 8: Accessibility scan**

Run `scan_page` with `site: "leetcode-journey"` on `#/brain` and on `#/brain/array`. Expected: 0 violations on both. Report every warning (the last scan had 3: the `●` symbol on two contrast rules and the Brain tab link at 38 px). Any new violation is a failure: use `get_rule_context` for the rule, write a failing test first, fix it, and re-scan.

- [ ] **Step 9: Keyboard audit**

Run `audit_keyboard` on `http://127.0.0.1:4173/?fresh=g6b#/brain` (a fresh load). Expected: the skip link found at step 1, no focus trap, no visibility or jump issues, every dot reachable.

- [ ] **Step 10: Clean up what the browser tools wrote**

```bash
ls -la /Users/mullaguri.thanuj/leetcode 2>&1 | head -3; ls -la /Users/mullaguri.thanuj/leetcode-journey/.playwright-mcp 2>&1 | head -10; git -C /Users/mullaguri.thanuj/leetcode-journey status --short
```

Remove only the screenshots and reports you made in this task, then any folder that is now empty and that a tool created (the old `/Users/mullaguri.thanuj/leetcode` path must not exist when you finish). Nothing under `tools/ui/` should show as changed.

- [ ] **Step 11: Update `CLAUDE.md`**

In `/Users/mullaguri.thanuj/leetcode-journey/CLAUDE.md`, in the Folder UI bullet, replace

```
and Brain (the pattern graph,
  pattern notes and prerequisite edges).
```

with

```
and Brain (an Obsidian-style force-directed graph of
  problems and patterns that you can drag, pan and zoom, with a hover spotlight, plus pattern notes and prerequisite edges).
```

- [ ] **Step 12: Note the revision in the UI spec**

In `/Users/mullaguri.thanuj/leetcode-journey/tools/docs/specs/2026-12-31-folder-ui-design.md`, change

```
3. **Brain.** An SVG graph of problems and patterns. Clicking a pattern opens its note.
```

to

```
3. **Brain.** An SVG graph of problems and patterns (revised 2026-12-31 to an Obsidian-style force-directed graph;
   see `2026-12-31-brain-graph-obsidian-design.md`). Clicking a pattern opens its note.
```

- [ ] **Step 13: Journal entry**

Append to `/Users/mullaguri.thanuj/leetcode-journey/JOURNEY.md` an entry headed `## 2026-12-31 (tooling): Obsidian-style Brain graph`, written from what you actually observed. It must say: what was built (force layout, dots sized by links, labels beside, spotlight, drag/pan/zoom/buttons, state kept across redraws, the layered layout retired); that two flaky watcher tests from the hot-reload work were fixed first, with the failure rate seen; the test counts measured (the non-socket UI suite after each task, the final 234, and that the user still has to run `server.test.mjs` and the sync suite); the browser checks that passed and any that did not, with the scan result and warnings; what is **not** verified (wheel and trackpad-pinch zoom, `prefers-reduced-motion`, anything the interactive tools could not reach); the 300-node timing and its limit; and the tooltip that was removed earlier and is back as visible text. Keep "verified here" and "pending your run" separate. Do not write a number you did not see printed.

- [ ] **Step 14: Update the project memory note**

Replace the body of `/Users/mullaguri.thanuj/.claude/projects/-Users-mullaguri-thanuj-leetcode/memory/brain-tab-obsidian-style.md` with:

```
---
name: brain-tab-obsidian-style
description: The Brain tab graph is Obsidian style (force-directed dots, labels beside, drag/pan/zoom, hover spotlight), built 2026-12-31; keep that direction
metadata:
  type: project
---

The Brain tab in `/Users/mullaguri.thanuj/leetcode-journey/tools/ui/` draws problems and patterns as an Obsidian-style
graph: force-directed dots sized by their links, labels beside them, thin links, drag/pan/zoom, and a spotlight that
dims everything except a hovered or focused dot and its neighbours. The user had rejected the first version (layered
boxes in fixed rows) on sight ("bro wtf is that brain"). Spec: `tools/docs/specs/2026-12-31-brain-graph-obsidian-design.md`.

**Why:** the second brain should feel like exploring a knowledge graph, not like reading an org chart.

**How to apply:** keep that look and behaviour when touching the Brain tab. It follows the page's light/dark theme (the
user chose that over an always-dark canvas), a plain wheel zooms, and nothing relies on colour alone. The data side
(`/api/brain`, `lib/brain.mjs`, approved versus `- draft:` edges, pattern notes) is separate and unchanged. Related:
[[leetcode-journey-folder]].
```

- [ ] **Step 15: Final checks, commit and hand over**

```bash
find /Users/mullaguri.thanuj/leetcode-journey/tools/ui/test -maxdepth 1 -name '*.test.mjs' ! -name server.test.mjs | sort | xargs /opt/homebrew/bin/node --test 2>&1 | grep -E "^ℹ (tests|pass|fail|cancelled)|^✖"
cd /tmp && git -C /Users/mullaguri.thanuj/leetcode-journey add -- CLAUDE.md JOURNEY.md tools/docs/specs/2026-12-31-folder-ui-design.md && git -C /Users/mullaguri.thanuj/leetcode-journey commit -q -m "docs: Brain graph is Obsidian style (CLAUDE.md, spec note, journal)" && git -C /Users/mullaguri.thanuj/leetcode-journey log --oneline -6 && git -C /Users/mullaguri.thanuj/leetcode-journey status -sb | head -3
```

Expected: `ℹ tests 234`, `ℹ pass 234`, `ℹ fail 0`; six new commits since the plan commit (tasks 1 to 5 plus docs), none pushed. Then ask the user, in two separate messages with one question each: (1) to run, in their terminal, `/opt/homebrew/bin/node --test "/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/*.test.mjs" "/Users/mullaguri.thanuj/leetcode-journey/tools/sync/test/*.test.mjs"` and paste the `ℹ tests/pass/fail` lines (expect 237 UI plus 78 sync = 315); (2) to try the wheel and a trackpad pinch over the graph by hand, and say whether the look and feel is what they wanted. Push `main` only after both are answered, with the same pre-push checks as before (authors, no secrets in the diff, no `data/`, no attribution lines).
