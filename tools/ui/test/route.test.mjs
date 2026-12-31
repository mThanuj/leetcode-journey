import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, problemHref, routeKey } from '../public/route.mjs';

test('an empty hash, # and #/ are the Progress view', () => {
  for (const hash of ['', '#', '#/', undefined]) assert.deepEqual(parseRoute(hash), { view: 'progress' }, String(hash));
});

test('#/problems is the list and #/problems/<slug>[/<id>] is one problem', () => {
  assert.deepEqual(parseRoute('#/problems'), { view: 'problems' });
  assert.deepEqual(parseRoute('#/problems/two-sum'), { view: 'problem', slug: 'two-sum', attempt: null });
  assert.deepEqual(parseRoute('#/problems/two-sum/2228813361'), { view: 'problem', slug: 'two-sum', attempt: '2228813361' });
});

test('a malformed slug or attempt id never reaches the page', () => {
  assert.deepEqual(parseRoute('#/problems/Two_Sum'), { view: 'progress' });
  assert.deepEqual(parseRoute('#/problems/../x'), { view: 'progress' });
  assert.deepEqual(parseRoute('#/problems/two-sum/abc'), { view: 'problem', slug: 'two-sum', attempt: null });
});

test('fragments that are not routes (skip link, in-page anchors) are null', () => {
  assert.equal(parseRoute('#main'), null);
  assert.equal(parseRoute('#h-review'), null);
});

test('routeKey ignores which attempt is selected, and problemHref builds hashes', () => {
  assert.equal(routeKey({ view: 'problem', slug: 'a', attempt: '1' }), routeKey({ view: 'problem', slug: 'a', attempt: '2' }));
  assert.notEqual(routeKey({ view: 'problem', slug: 'a', attempt: null }), routeKey({ view: 'problem', slug: 'b', attempt: null }));
  assert.equal(routeKey({ view: 'problems' }), 'problems');
  assert.equal(problemHref('two-sum'), '#/problems/two-sum');
  assert.equal(problemHref('two-sum', '55'), '#/problems/two-sum/55');
});
