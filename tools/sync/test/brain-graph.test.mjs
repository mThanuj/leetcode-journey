import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph, parsePrerequisites } from '../brain/graph.mjs';

const twoSum = {
  titleSlug: 'two-sum', title: 'Two Sum', frontendId: '1', difficulty: 'Easy',
  topicTags: [{ name: 'Array', slug: 'array' }, { name: 'Hash Table', slug: 'hash-table' }],
  similarQuestions: [{ titleSlug: 'three-sum' }, { titleSlug: 'not-synced' }],
};
const threeSum = {
  titleSlug: 'three-sum', title: '3Sum', frontendId: '15', difficulty: 'Medium',
  topicTags: [{ name: 'Array', slug: 'array' }], similarQuestions: [{ titleSlug: 'two-sum' }],
};

test('parsePrerequisites reads arrow lines and ignores prose', () => {
  const text = '# Pattern prerequisites\n\nHand-maintained prose.\n\n- hash-table -> two-pointers\n- array -> hash-table\nnot an edge\n';
  assert.deepEqual(parsePrerequisites(text), [
    { from: 'hash-table', to: 'two-pointers' },
    { from: 'array', to: 'hash-table' },
  ]);
});

test('problems get tag edges and the topic folder from the first tag', () => {
  const g = buildGraph({ problems: [twoSum], prerequisites: [], topics: { array: 'arrays' } });
  const node = g.nodes.find((n) => n.id === 'problem:two-sum');
  assert.equal(node.topic, 'arrays');
  assert.equal(node.titleSlug, 'two-sum');
  assert.deepEqual(
    g.edges.filter((e) => e.kind === 'tag').map((e) => `${e.from}>${e.to}`).sort(),
    ['problem:two-sum>pattern:array', 'problem:two-sum>pattern:hash-table'],
  );
});

test('similar-question edges only connect problems that are synced', () => {
  const g = buildGraph({ problems: [twoSum, threeSum], prerequisites: [], topics: {} });
  const similar = g.edges.filter((e) => e.kind === 'similar').map((e) => `${e.from}>${e.to}`).sort();
  assert.deepEqual(similar, ['problem:three-sum>problem:two-sum', 'problem:two-sum>problem:three-sum']);
});

test('prerequisite edges link pattern nodes, creating them if needed', () => {
  const g = buildGraph({ problems: [], prerequisites: [{ from: 'two-pointers', to: 'sliding-window' }], topics: {} });
  assert.ok(g.nodes.some((n) => n.id === 'pattern:two-pointers'));
  assert.deepEqual(g.edges, [{ from: 'pattern:two-pointers', to: 'pattern:sliding-window', kind: 'prerequisite' }]);
});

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
