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
