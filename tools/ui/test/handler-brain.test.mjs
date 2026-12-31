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
