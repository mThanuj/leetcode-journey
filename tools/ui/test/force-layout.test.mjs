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

test('on a small graph no dot sits under another dot\'s label', () => {
  // Labels are drawn to the right of their dot: patterns by name, problems as "✔ <number>".
  const labelOf = (id) => (id.startsWith('pattern:') ? id.slice(8) : `✔ ${id.slice(8)}`);
  const deg = degrees(real);
  const layout = settled(real);
  const items = real.nodes.map((n) => {
    const p = layout.positions.get(n.id);
    const r = radiusOf(n.type, deg.get(n.id));
    const width = labelOf(n.id).length * (n.type === 'pattern' ? 8 : 7.2);
    return { id: n.id, p, r, box: { x0: p.x + r + 6, x1: p.x + r + 6 + width, y0: p.y - 9, y1: p.y + 9 } };
  });
  for (const a of items) {
    for (const b of items) {
      if (a === b) continue;
      const clear = a.box.x1 <= b.p.x - b.r || a.box.x0 >= b.p.x + b.r || a.box.y1 <= b.p.y - b.r || a.box.y0 >= b.p.y + b.r;
      assert.ok(clear, `the label of ${a.id} runs over the dot of ${b.id}`);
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
