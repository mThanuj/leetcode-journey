#!/usr/bin/env node
// tools/ui/server.mjs: read-only, localhost-only UI for the journey folder.
import http from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultPaths } from '../sync/config.mjs';
import { createHandler } from './lib/handler.mjs';
import { createStream } from './lib/stream.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_PORT = 4173;

export function createServer({
  journeyRoot,
  publicDir = join(HERE, 'public'),
  now = Date.now,
  stream = createStream({ journeyRoot, publicDir }),
}) {
  const handle = createHandler({ journeyRoot, publicDir, now });
  const server = http.createServer((req, res) => {
    let result;
    try {
      result = handle({ method: req.method, url: req.url, headers: req.headers });
    } catch {
      result = { status: 500, headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: '{"error":"internal error"}' };
    }
    if (result.stream) {
      stream.add(res);
      return;
    }
    const body = Buffer.from(result.body ?? '');
    res.writeHead(result.status, { ...result.headers, 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  server.on('close', () => stream.close());
  return { server, stream };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { journeyRoot } = defaultPaths();
  const port = Number(process.env.UI_PORT ?? DEFAULT_PORT);
  const { server, stream } = createServer({ journeyRoot });
  server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE' ? `port ${port} is in use; set UI_PORT to another port` : `error: ${err.message}`);
    stream.close();
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`LeetCode journey UI: http://127.0.0.1:${server.address().port}/`);
  });
}
