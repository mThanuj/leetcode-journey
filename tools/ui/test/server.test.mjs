// These tests open a real port. The sandbox blocks listening (listen EPERM), so the user runs them:
//   node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/server.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { join } from 'node:path';
import { createServer } from '../server.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

async function start() {
  const { root, put } = makeJourney();
  put('public/index.html', '<!doctype html><title>journey</title>');
  put('data/state.json', { status: 'ok', backfill: { complete: true }, pending: [], lastPollAt: new Date().toISOString(), lastError: null });
  const { server, stream } = createServer({ journeyRoot: root, publicDir: join(root, 'public') });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  } catch (err) {
    stream.close(); // nothing may keep the process alive when listening fails (for example listen EPERM)
    throw err;
  }
  const port = server.address().port;
  const stop = async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  };
  return { port, put, stop, stream };
}

function request(port, { method = 'GET', path = '/', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('GET /api/overview over a real socket returns JSON with a matching Content-Length', async () => {
  const { port, stop } = await start();
  try {
    const r = await request(port, { path: '/api/overview' });
    assert.equal(r.status, 200);
    assert.equal(Number(r.headers['content-length']), Buffer.byteLength(r.body));
    assert.equal(JSON.parse(r.body).status.ok, true);
  } finally {
    await stop();
  }
});

test('a bad Host header gets 421 and HEAD returns no body', async () => {
  const { port, stop } = await start();
  try {
    assert.equal((await request(port, { headers: { host: 'evil.example' } })).status, 421);
    const head = await request(port, { method: 'HEAD', path: '/' });
    assert.equal(head.status, 200);
    assert.equal(head.body, '');
  } finally {
    await stop();
  }
});

test('touching progress.json produces a stream event for the progress area', async () => {
  const { port, put, stop } = await start();
  let toucher = null;
  try {
    const seen = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no stream event within 8 s')), 8000);
      http.get({ host: '127.0.0.1', port, path: '/api/stream' }, (res) => {
        let text = '';
        res.on('data', (chunk) => {
          text += chunk;
          if (text.includes('"hello"') && !toucher) {
            // The OS needs a moment before it reports file changes, so one touch can be lost. Touch the file again every
            // 400 ms (longer than the 150 ms debounce) until the first event shows the watcher is live.
            let n = 0;
            put('progress.json', { topics: [], touched: n });
            toucher = setInterval(() => put('progress.json', { topics: [], touched: (n += 1) }), 400);
          }
          if (text.includes('"area":"progress"')) {
            clearTimeout(timer);
            resolve(text);
          }
        });
      }).on('error', reject);
    });
    assert.match(seen, /"type":"changed"/);
  } finally {
    clearInterval(toucher);
    await stop();
  }
});

