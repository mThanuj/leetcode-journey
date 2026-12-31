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
