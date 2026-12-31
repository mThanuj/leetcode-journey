import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createHandler } from '../lib/handler.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

const GOOD = { host: '127.0.0.1:4173' };

function setup() {
  const { root, put } = makeJourney();
  put('public/index.html', '<!doctype html><title>journey</title>');
  put('public/app.mjs', 'export {};');
  put('public/notes.txt', 'not an allowed type');
  put('secret.txt', 'top secret');
  put('data/state.json', { status: 'ok', backfill: { complete: true }, pending: [], lastPollAt: '2026-12-31T11:59:30.000Z', lastError: null });
  const handle = createHandler({
    journeyRoot: root,
    publicDir: join(root, 'public'),
    now: () => Date.parse('2026-12-31T12:00:00.000Z'),
  });
  return { handle };
}

const get = (handle, url, headers = GOOD) => handle({ method: 'GET', url, headers });

test('GET /api/overview returns JSON with the security headers', () => {
  const { handle } = setup();
  const r = get(handle, '/api/overview');
  assert.equal(r.status, 200);
  assert.equal(r.headers['Content-Type'], 'application/json; charset=utf-8');
  assert.equal(r.headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(r.headers['Cache-Control'], 'no-store');
  assert.match(r.headers['Content-Security-Policy'], /default-src 'self'/);
  const body = JSON.parse(r.body);
  assert.equal(body.status.ok, true);
  assert.equal(body.progress.ok, false);
});

test('GET / serves index.html and static files get their content type', () => {
  const { handle } = setup();
  const index = get(handle, '/');
  assert.equal(index.status, 200);
  assert.equal(index.headers['Content-Type'], 'text/html; charset=utf-8');
  assert.match(index.body.toString(), /<title>journey<\/title>/);
  assert.equal(get(handle, '/app.mjs').headers['Content-Type'], 'text/javascript; charset=utf-8');
});

test('HEAD is allowed and other methods get 405 with an Allow header', () => {
  const { handle } = setup();
  assert.equal(handle({ method: 'HEAD', url: '/', headers: GOOD }).status, 200);
  const post = handle({ method: 'POST', url: '/api/overview', headers: GOOD });
  assert.equal(post.status, 405);
  assert.equal(post.headers.Allow, 'GET, HEAD');
});

test('a Host header that is not localhost or 127.0.0.1 gets 421', () => {
  const { handle } = setup();
  assert.equal(get(handle, '/', { host: 'evil.example' }).status, 421);
  assert.equal(get(handle, '/', { host: 'evil.example:4173' }).status, 421);
  assert.equal(get(handle, '/', {}).status, 421);
  assert.equal(get(handle, '/', { host: 'localhost:4173' }).status, 200);
});

test('path tricks never reach files outside public/', () => {
  const { handle } = setup();
  for (const url of ['/../secret.txt', '/..%2fsecret.txt', '/%2e%2e/secret.txt', '/..%5csecret.txt', '/%00']) {
    const r = get(handle, url);
    assert.notEqual(r.status, 200, url);
    assert.doesNotMatch(String(r.body), /top secret/, url);
  }
});

test('unknown routes, disallowed extensions and the stage-2 routes answer 404', () => {
  const { handle } = setup();
  assert.equal(get(handle, '/nope.css').status, 404);
  assert.equal(get(handle, '/notes.txt').status, 404);
  assert.equal(get(handle, '/api/submissions/1').status, 404);
  assert.equal(get(handle, '/api/problems').status, 404);
  assert.equal(get(handle, '/api/brain').status, 404);
});

test('/api/stream hands the socket to the server', () => {
  const { handle } = setup();
  const r = get(handle, '/api/stream');
  assert.equal(r.status, 200);
  assert.equal(r.stream, true);
});
