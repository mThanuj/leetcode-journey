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
