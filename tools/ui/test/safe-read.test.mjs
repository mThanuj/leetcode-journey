import { test } from 'node:test';
import assert from 'node:assert/strict';
import { utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readJsonCached, readJsonFile, readTextFile } from '../lib/safe-read.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

test('readJsonFile reports a missing file without throwing', () => {
  const { root } = makeJourney();
  assert.deepEqual(readJsonFile(join(root, 'nope.json')), { ok: false, reason: 'file not found' });
});

test('readJsonFile reports invalid JSON', () => {
  const { put } = makeJourney();
  assert.deepEqual(readJsonFile(put('bad.json', '{ not json')), { ok: false, reason: 'not valid JSON' });
});

test('readJsonFile parses valid JSON', () => {
  const { put } = makeJourney();
  assert.deepEqual(readJsonFile(put('ok.json', { a: 1 })), { ok: true, value: { a: 1 } });
});

test('readTextFile returns the text or a reason', () => {
  const { root, put } = makeJourney();
  assert.deepEqual(readTextFile(put('a.md', 'hello')), { ok: true, value: 'hello' });
  assert.deepEqual(readTextFile(join(root, 'missing.md')), { ok: false, reason: 'file not found' });
});

test('readJsonCached returns the same result while the file is unchanged and re-reads after it changes', () => {
  const { put } = makeJourney();
  const path = put('c.json', { n: 1 });
  const first = readJsonCached(path);
  assert.equal(readJsonCached(path), first);

  writeFileSync(path, JSON.stringify({ n: 2 }));
  const later = new Date(Date.now() + 5000);
  utimesSync(path, later, later);
  assert.deepEqual(readJsonCached(path).value, { n: 2 });
});
