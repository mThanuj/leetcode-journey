import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeCredentials } from '../write-credentials.mjs';

const target = () => join(mkdtempSync(join(tmpdir(), 'lcj-wc-')), 'nested', 'credentials.env');

test('writes a mode 600 file and accepts the browser csrftoken name', () => {
  const p = target();
  writeCredentials(p, 'LEETCODE_SESSION=sess-A\ncsrftoken=csrf-B\n');
  assert.equal(statSync(p).mode & 0o777, 0o600);
  assert.equal(readFileSync(p, 'utf8'), 'LEETCODE_SESSION=sess-A\nCSRFTOKEN=csrf-B\n');
});

test('rejects incomplete input without echoing the value and writes nothing', () => {
  const p = target();
  assert.throws(() => writeCredentials(p, 'LEETCODE_SESSION=sess-A\n'), (e) => !String(e.message).includes('sess-A'));
  assert.equal(existsSync(p), false);
});
