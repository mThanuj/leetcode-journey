// Wiring check that needs no port: createServer() builds the server without listening, so this runs in the sandbox.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { join } from 'node:path';
import { createServer } from '../server.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

class FakeRes extends EventEmitter {
  constructor() {
    super();
    this.chunks = [];
  }
  writeHead() {}
  write(chunk) {
    this.chunks.push(chunk);
    return true;
  }
  end() {}
  get text() {
    return this.chunks.join('');
  }
}

test('the default stream watches the server\'s publicDir, so editing a page file sends a reload', async () => {
  const { root, put } = makeJourney();
  put('public/index.html', '<!doctype html><title>journey</title>');
  const { stream } = createServer({ journeyRoot: root, publicDir: join(root, 'public') });
  try {
    const res = new FakeRes();
    stream.add(res);
    assert.match(res.text, /"type":"hello","boot":"/);
    put('public/index.html', '<!doctype html><title>changed</title>');
    const end = Date.now() + 3000;
    while (Date.now() < end && !res.text.includes('"type":"reload"')) await new Promise((resolve) => setTimeout(resolve, 25));
    assert.match(res.text, /"type":"reload"/);
  } finally {
    stream.close();
  }
});
