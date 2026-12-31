import { test } from 'node:test';
import assert from 'node:assert/strict';
import { focusMain } from '../public/focus.mjs';

test('focusMain puts focus on the main landmark without scrolling the page to it', () => {
  const calls = [];
  const doc = { getElementById: (id) => (id === 'main' ? { focus: (options) => calls.push(options) } : null) };
  focusMain(doc);
  assert.deepEqual(calls, [{ preventScroll: true }]);
});

test('focusMain does nothing when the page has no main', () => {
  assert.doesNotThrow(() => focusMain({ getElementById: () => null }));
});
