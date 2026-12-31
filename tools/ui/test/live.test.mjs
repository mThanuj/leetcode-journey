import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextAction } from '../public/live.mjs';

test('the first hello only remembers the boot id', () => {
  assert.deepEqual(nextAction({ type: 'hello', boot: 'a' }, null), { action: 'none', boot: 'a' });
});

test('a later hello with the same boot id does nothing (the connection only dropped)', () => {
  assert.deepEqual(nextAction({ type: 'hello', boot: 'a' }, 'a'), { action: 'none', boot: 'a' });
});

test('a later hello with a different boot id means the server restarted: reload', () => {
  assert.deepEqual(nextAction({ type: 'hello', boot: 'b' }, 'a'), { action: 'reload', boot: 'a' });
});

test('a hello without a usable boot id never reloads and keeps what was remembered', () => {
  assert.deepEqual(nextAction({ type: 'hello' }, 'a'), { action: 'none', boot: 'a' });
  assert.deepEqual(nextAction({ type: 'hello', boot: 7 }, 'a'), { action: 'none', boot: 'a' });
  assert.deepEqual(nextAction({ type: 'hello' }, null), { action: 'none', boot: null });
});

test('a reload message reloads, whatever was remembered', () => {
  assert.deepEqual(nextAction({ type: 'reload' }, null), { action: 'reload', boot: null });
  assert.deepEqual(nextAction({ type: 'reload' }, 'a'), { action: 'reload', boot: 'a' });
});

test('a changed message re-fetches the data', () => {
  assert.deepEqual(nextAction({ type: 'changed', area: 'status' }, 'a'), { action: 'load', boot: 'a' });
});

test('anything else is ignored', () => {
  for (const message of [null, undefined, 'x', 3, [], {}, { type: 'unknown' }]) {
    assert.deepEqual(nextAction(message, 'a'), { action: 'none', boot: 'a' }, JSON.stringify(message));
  }
});
