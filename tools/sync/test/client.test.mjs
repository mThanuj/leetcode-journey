import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createClient, createThrottle, LeetCodeError } from '../client.mjs';

const cookies = { LEETCODE_SESSION: 'sess-VALUE', CSRFTOKEN: 'csrf-VALUE' };
const noThrottle = async () => {};

function serve(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

test('sends cookies only as headers, with the generic User-Agent', async () => {
  let seen;
  const { server, url } = await serve((req, res) => {
    seen = req.headers;
    res.setHeader('content-type', 'application/json');
    res.end('{"ok":true}');
  });
  try {
    const client = createClient({ baseUrl: url, cookies, throttle: noThrottle });
    assert.deepEqual(await client.request('/x?y=1'), { ok: true });
    assert.match(seen.cookie, /LEETCODE_SESSION=sess-VALUE/);
    assert.match(seen.cookie, /csrftoken=csrf-VALUE/);
    assert.equal(seen['x-csrftoken'], 'csrf-VALUE');
    assert.equal(seen['user-agent'], 'leetcode-journey-sync/1');
  } finally {
    server.close();
  }
});

test('maps HTTP status to error kinds', async () => {
  const cases = { 401: 'auth', 403: 'blocked', 429: 'rate_limit', 503: 'server' };
  for (const [status, kind] of Object.entries(cases)) {
    const { server, url } = await serve((req, res) => {
      res.statusCode = Number(status);
      res.end('{}');
    });
    try {
      const client = createClient({ baseUrl: url, cookies, throttle: noThrottle });
      await assert.rejects(
        client.request('/x'),
        (e) => e instanceof LeetCodeError && e.kind === kind && e.status === Number(status),
      );
    } finally {
      server.close();
    }
  }
});

test('a non-JSON 200 is a shape error that keeps the raw text', async () => {
  const { server, url } = await serve((req, res) => res.end('<html>challenge</html>'));
  try {
    const client = createClient({ baseUrl: url, cookies, throttle: noThrottle });
    await assert.rejects(client.request('/x'), (e) => e.kind === 'shape' && e.raw === '<html>challenge</html>');
  } finally {
    server.close();
  }
});

test('a refused connection is a network error', async () => {
  const client = createClient({ baseUrl: 'http://127.0.0.1:1', cookies, throttle: noThrottle });
  await assert.rejects(client.request('/x'), (e) => e instanceof LeetCodeError && e.kind === 'network');
});

test('throttle waits the remainder of the interval', async () => {
  let t = 0;
  const sleeps = [];
  const wait = createThrottle(1000, {
    now: () => t,
    sleep: async (ms) => {
      sleeps.push(ms);
      t += ms;
    },
  });
  await wait();
  t += 300;
  await wait();
  assert.deepEqual(sleeps, [700]);
});
