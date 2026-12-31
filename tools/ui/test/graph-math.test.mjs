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
