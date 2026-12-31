import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeJourney } from './support/journey-fixture.mjs';
import { createHandler } from '../lib/handler.mjs';

function setup() {
  const j = makeJourney();
  j.put('data/problems/two-sum.json', { frontendId: '1', title: 'Two Sum', titleSlug: 'two-sum', difficulty: 'Easy', topicTags: [] });
  j.put('data/submissions/101.json', {
    id: '101', titleSlug: 'two-sum', statusDisplay: 'Accepted', timestamp: '1800000000', totalCorrect: 66, totalTestcases: 66, code: 'class Solution {}',
  });
  const handle = createHandler({ journeyRoot: j.root, publicDir: j.root });
  const get = (url, method = 'GET') => handle({ method, url, headers: { host: '127.0.0.1:4173' } });
  return { get, j };
}

test('/api/problems returns the summaries as JSON', () => {
  const res = setup().get('/api/problems');
  assert.equal(res.status, 200);
  assert.match(res.headers['Content-Type'], /application\/json/);
  const body = JSON.parse(res.body);
  assert.equal(body.ok, true);
  assert.equal(body.items[0].slug, 'two-sum');
  assert.doesNotMatch(res.body, /class Solution/);
});

test('/api/problems/<slug> returns one problem, and 404 for an unknown or malformed slug', () => {
  const { get } = setup();
  const ok = get('/api/problems/two-sum');
  assert.equal(ok.status, 200);
  assert.equal(JSON.parse(ok.body).problem.title, 'Two Sum');
  assert.equal(get('/api/problems/nope').status, 404);
  assert.equal(JSON.parse(get('/api/problems/nope').body).notFound, true);
  assert.equal(get('/api/problems/Two_Sum').status, 404);
  assert.equal(get('/api/problems/..%2F..%2Fetc%2Fpasswd').status, 404);
  assert.equal(get('/api/problems/two-sum/extra').status, 404);
});

test('/api/submissions/<id> returns the code for digit ids only', () => {
  const { get } = setup();
  const ok = get('/api/submissions/101');
  assert.equal(ok.status, 200);
  assert.equal(JSON.parse(ok.body).submission.code, 'class Solution {}');
  assert.equal(get('/api/submissions/999').status, 404);
  assert.equal(get('/api/submissions/10a').status, 404);
  assert.equal(get('/api/submissions/..%2Fx').status, 404);
  assert.equal(get('/api/submissions/').status, 404);
});

test('the new routes are GET and HEAD only, and still check the Host header', () => {
  const { get } = setup();
  assert.equal(get('/api/problems', 'POST').status, 405);
  assert.equal(get('/api/problems', 'HEAD').status, 200);
  const rebound = createHandler({ journeyRoot: setup().j.root, publicDir: '/x' })({ method: 'GET', url: '/api/problems', headers: { host: 'evil.example' } });
  assert.equal(rebound.status, 421);
});
