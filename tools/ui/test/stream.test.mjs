import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { join } from 'node:path';
import { areaFor, createStream } from '../lib/stream.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

class FakeRes extends EventEmitter {
  constructor() {
    super();
    this.chunks = [];
    this.head = null;
    this.ended = false;
  }
  writeHead(status, headers) {
    this.head = { status, headers };
  }
  write(chunk) {
    this.chunks.push(chunk);
    return true;
  }
  end() {
    this.ended = true;
  }
  get text() {
    return this.chunks.join('');
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('areaFor maps watched files to an area and ignores everything else', () => {
  const cases = [
    ['data/state.json', 'status'],
    ['data/events.log', 'status'],
    ['data/submissions/1.json', 'submissions'],
    ['data/problems/two-sum.json', 'problems'],
    ['progress.json', 'progress'],
    ['skill-map.md', 'progress'],
    ['JOURNEY.md', 'journey'],
    ['brain/graph.json', 'brain'],
    ['arrays/easy/0001-two-sum/NOTES.md', 'problems'],
    ['.git/index', null],
    ['tools/sync/watch.mjs', null],
    ['data/errors/x.json', null],
  ];
  for (const [rel, area] of cases) assert.equal(areaFor(rel), area, rel);
});

test('add() sends the SSE headers, a retry hint and a hello event', () => {
  const { root } = makeJourney();
  const stream = createStream({ journeyRoot: root });
  try {
    const res = new FakeRes();
    stream.add(res);
    assert.equal(res.head.status, 200);
    assert.equal(res.head.headers['Content-Type'], 'text/event-stream; charset=utf-8');
    assert.match(res.text, /retry: 3000/);
    assert.match(res.text, /"type":"hello"/);
  } finally {
    stream.close();
  }
});

test('emit() is debounced per area and reaches every client', async () => {
  const { root } = makeJourney();
  const stream = createStream({ journeyRoot: root, debounceMs: 10 });
  try {
    const a = new FakeRes();
    const b = new FakeRes();
    stream.add(a);
    stream.add(b);
    stream.emit('status');
    stream.emit('status');
    stream.emit('brain');
    await sleep(60);
    for (const res of [a, b]) {
      assert.equal(res.text.split('"area":"status"').length - 1, 1);
      assert.equal(res.text.split('"area":"brain"').length - 1, 1);
    }
  } finally {
    stream.close();
  }
});

test('a heartbeat comment is sent on an interval', async () => {
  const { root } = makeJourney();
  const stream = createStream({ journeyRoot: root, heartbeatMs: 15 });
  try {
    const res = new FakeRes();
    stream.add(res);
    await sleep(60);
    assert.match(res.text, /: ping/);
  } finally {
    stream.close();
  }
});

test('close() ends the clients and a closed client is dropped', async () => {
  const { root } = makeJourney();
  const stream = createStream({ journeyRoot: root, debounceMs: 5 });
  const gone = new FakeRes();
  const kept = new FakeRes();
  stream.add(gone);
  stream.add(kept);
  gone.emit('close');
  stream.emit('journey');
  await sleep(40);
  assert.doesNotMatch(gone.text, /"area":"journey"/);
  assert.match(kept.text, /"area":"journey"/);
  stream.close();
  assert.equal(kept.ended, true);
});

const hello = (res) => JSON.parse(res.text.match(/data: (\{"type":"hello"[^\n]*\})/)[1]);

async function until(check, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return true;
    await sleep(25);
  }
  return check();
}

test('the hello event carries a boot id that is the same for every client of one stream and differs between streams', () => {
  const { root } = makeJourney();
  const first = createStream({ journeyRoot: root });
  const second = createStream({ journeyRoot: root });
  try {
    const a = new FakeRes();
    const b = new FakeRes();
    const c = new FakeRes();
    first.add(a);
    first.add(b);
    second.add(c);
    assert.equal(typeof hello(a).boot, 'string');
    assert.ok(hello(a).boot.length > 0);
    assert.equal(hello(a).boot, hello(b).boot);
    assert.notEqual(hello(a).boot, hello(c).boot);
  } finally {
    first.close();
    second.close();
  }
});

test('a change inside publicDir sends one debounced reload event to every client', async () => {
  const { root, put } = makeJourney();
  put('public/styles.css', 'a {}');
  const stream = createStream({ journeyRoot: root, publicDir: join(root, 'public'), debounceMs: 40 });
  try {
    const a = new FakeRes();
    const b = new FakeRes();
    stream.add(a);
    stream.add(b);
    // The OS needs a moment before it reports file changes, so touch the file until the first reload shows the watcher is live.
    const end = Date.now() + 5000;
    for (let n = 0; Date.now() < end && !(a.text.includes('"type":"reload"') && b.text.includes('"type":"reload"')); n += 1) {
      put('public/styles.css', `a { color: #${n} }`);
      await sleep(100);
    }
    assert.ok(a.text.includes('"type":"reload"') && b.text.includes('"type":"reload"'), 'reload reached both clients');
    await sleep(300); // let trailing events and the debounce flush, then count a fresh burst
    a.chunks.length = 0;
    b.chunks.length = 0;
    put('public/styles.css', 'a { color: red }');
    put('public/app.mjs', 'export {};');
    put('public/styles.css', 'a { color: blue }');
    assert.ok(await until(() => a.text.includes('"type":"reload"') && b.text.includes('"type":"reload"')), 'the burst reached both clients');
    await sleep(200);
    for (const res of [a, b]) assert.equal(res.text.split('"type":"reload"').length - 1, 1);
  } finally {
    stream.close();
  }
});

test('without publicDir a file change under public/ sends no reload', async () => {
  const { root, put } = makeJourney();
  put('public/styles.css', 'a {}');
  const stream = createStream({ journeyRoot: root, debounceMs: 20 });
  try {
    const res = new FakeRes();
    stream.add(res);
    put('public/styles.css', 'a { color: red }');
    await sleep(300);
    assert.doesNotMatch(res.text, /"type":"reload"/);
  } finally {
    stream.close();
  }
});

test('a missing publicDir does not stop the stream from starting', () => {
  const { root } = makeJourney();
  const stream = createStream({ journeyRoot: root, publicDir: join(root, 'does-not-exist') });
  try {
    const res = new FakeRes();
    stream.add(res);
    assert.match(res.text, /"type":"hello"/);
  } finally {
    stream.close();
  }
});
