import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const topics = JSON.parse(readFileSync(new URL('../../topics.json', import.meta.url), 'utf8'));

test('topics.json maps the array tag to the arrays folder', () => {
  assert.equal(topics.array, 'arrays');
});
