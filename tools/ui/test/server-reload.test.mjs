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
    // The OS needs a moment before it reports file changes, so touch the file until the first reload shows it is live.
    // The pause is longer than the stream's 150 ms debounce, so each touch can produce its own reload.
    const end = Date.now() + 8000;
    for (let n = 0; Date.now() < end && !res.text.includes('"type":"reload"'); n += 1) {
      put('public/index.html', `<!doctype html><title>changed ${n}</title>`);
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
    assert.match(res.text, /"type":"reload"/);
  } finally {
    stream.close();
  }
});
