import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startFakeLeetCode } from './support/fake-leetcode.mjs';

test('fake rejects a wrong session with 401', async () => {
  const fake = await startFakeLeetCode({});
  try {
    const r = await fetch(`${fake.url}/submissions/detail/1/check/`, { headers: { cookie: 'LEETCODE_SESSION=nope' } });
    assert.equal(r.status, 401);
  } finally {
    await fake.close();
  }
});
