import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as store from '../store.mjs';

const tmpData = () => join(mkdtempSync(join(tmpdir(), 'lcj-store-')), 'data');

test('assertInside refuses paths outside the root', () => {
  const data = tmpData();
  assert.throws(() => store.assertInside(data, join(data, '..', 'escape.txt')), /refusing to write outside/);
  assert.doesNotThrow(() => store.assertInside(data, join(data, 'state.json')));
});

test('atomic JSON write round-trips and leaves no temp files', () => {
  const data = tmpData();
  store.atomicWriteJson(data, join(data, 'state.json'), { a: 1 });
  assert.deepEqual(JSON.parse(readFileSync(join(data, 'state.json'), 'utf8')), { a: 1 });
  assert.deepEqual(readdirSync(data).filter((f) => f.includes('.tmp-')), []);
});

test('events are single-line, tab-separated, and redacted', () => {
  store.registerSecret('SECRET-SESSION-123');
  const line = store.formatEvent({
    at: new Date('2026-12-31T00:00:00Z'),
    type: 'POLL_ERROR',
    submissionId: '42',
    slug: 'two-sum',
    detail: 'bad SECRET-SESSION-123\nnext',
  });
  assert.equal(line, '2026-12-31T00:00:00.000Z\tPOLL_ERROR\t42\ttwo-sum\tbad [redacted] next\n');
});

test('saveSubmission writes the code file and the JSON', () => {
  const data = tmpData();
  store.saveSubmission(data, { id: '7', lang: 'java', code: 'class Solution {}', statusDisplay: 'Accepted' });
  assert.equal(store.submissionSeen(data, '7'), true);
  assert.equal(existsSync(join(data, 'submissions', '7.java')), true);
});

test('readState returns defaults when no file exists', () => {
  const s = store.readState(tmpData());
  assert.equal(s.backfill.complete, false);
  assert.equal(s.backfill.cursor, 0);
  assert.deepEqual(s.pending, []);
});

test('raw error dumps are redacted before they are written', () => {
  store.registerSecret('SECRET-SESSION-123');
  const data = tmpData();
  const stamp = store.saveRawError(data, { leak: 'SECRET-SESSION-123' });
  const text = readFileSync(join(data, 'errors', `${stamp}.json`), 'utf8');
  assert.doesNotMatch(text, /SECRET-SESSION-123/);
});
