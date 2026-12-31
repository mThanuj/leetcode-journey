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
