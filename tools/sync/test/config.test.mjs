import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigError, defaultPaths, loadConfig, parseCredentials, readCredentials } from '../config.mjs';

function credFile(content, mode) {
  const p = join(mkdtempSync(join(tmpdir(), 'lcj-cfg-')), 'credentials.env');
  writeFileSync(p, content);
  chmodSync(p, mode);
  return p;
}

const GOOD = 'LEETCODE_SESSION=sess-A\nCSRFTOKEN=csrf-B\n';

test('reads a mode 600 file', () => {
  assert.deepEqual(readCredentials(credFile(GOOD, 0o600)), { LEETCODE_SESSION: 'sess-A', CSRFTOKEN: 'csrf-B' });
});

test('refuses a mode 644 file without printing its values', () => {
  assert.throws(
    () => readCredentials(credFile(GOOD, 0o644)),
    (e) => e instanceof ConfigError && /mode 600/.test(e.message) && !e.message.includes('sess-A'),
  );
});

test('accepts the lowercase csrftoken name the browser uses', () => {
  assert.deepEqual(parseCredentials('LEETCODE_SESSION=sess-A\ncsrftoken=csrf-B\n'), {
    LEETCODE_SESSION: 'sess-A',
    CSRFTOKEN: 'csrf-B',
  });
});

test('refuses a missing key without printing values', () => {
  assert.throws(() => parseCredentials('LEETCODE_SESSION=sess-A\n'), (e) => e instanceof ConfigError && !e.message.includes('sess-A'));
});

test('loadConfig honours env overrides', () => {
  const cfg = loadConfig(
    { LEETCODE_JOURNEY_CREDENTIALS: credFile(GOOD, 0o600), LEETCODE_JOURNEY_ROOT: '/tmp/jr', LEETCODE_BASE_URL: 'http://127.0.0.1:9' },
    '/home/nobody',
  );
  assert.equal(cfg.dataDir, '/tmp/jr/data');
  assert.equal(cfg.baseUrl, 'http://127.0.0.1:9');
  assert.equal(cfg.cookies.CSRFTOKEN, 'csrf-B');
});

test('the default journey root is ~/leetcode-journey when LEETCODE_JOURNEY_ROOT is not set', () => {
  assert.equal(defaultPaths({}, '/home/tester').journeyRoot, '/home/tester/leetcode-journey');
  assert.equal(defaultPaths({ LEETCODE_JOURNEY_ROOT: '/tmp/elsewhere' }, '/home/tester').journeyRoot, '/tmp/elsewhere');
});
