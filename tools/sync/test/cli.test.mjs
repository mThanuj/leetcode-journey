import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { startFakeLeetCode } from './support/fake-leetcode.mjs';
import { COOKIES, makeDetails, makeSubmissions, QUESTION, readAll, tmpData } from './support/common.mjs';

const exec = promisify(execFile);
const SYNC = new URL('../sync.mjs', import.meta.url).pathname;

function credFile(mode = 0o600) {
  const p = join(mkdtempSync(join(tmpdir(), 'lcj-cli-')), 'credentials.env');
  writeFileSync(p, `LEETCODE_SESSION=${COOKIES.LEETCODE_SESSION}\nCSRFTOKEN=${COOKIES.CSRFTOKEN}\n`);
  chmodSync(p, mode);
  return p;
}

function run(args, env) {
  return exec(process.execPath, [SYNC, ...args], { env: { PATH: process.env.PATH, ...env } }).then(
    (r) => ({ code: 0, stdout: r.stdout, stderr: r.stderr }),
    (e) => ({ code: e.code, stdout: e.stdout ?? '', stderr: e.stderr ?? '' }),
  );
}

const envFor = (fake, root, cred) => ({
  LEETCODE_BASE_URL: fake.url,
  LEETCODE_JOURNEY_ROOT: root,
  LEETCODE_JOURNEY_CREDENTIALS: cred,
  LEETCODE_MIN_INTERVAL_MS: '0',
});

test('smoke prints key names and counts, and never the cookie', async () => {
  const fake = await startFakeLeetCode({
    submissions: makeSubmissions(3),
    details: makeDetails(3),
    questions: { 'two-sum': QUESTION },
    validSession: COOKIES.LEETCODE_SESSION,
  });
  try {
    const root = dirname(tmpData());
    const r = await run(['smoke'], envFor(fake, root, credFile()));
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /list: 3 items/);
    assert.match(r.stdout, /detail: final=true/);
    assert.doesNotMatch(r.stdout + r.stderr, new RegExp(COOKIES.LEETCODE_SESSION));
  } finally {
    await fake.close();
  }
});

test('refuses a credentials file that is not mode 600', async () => {
  const r = await run(['smoke'], { LEETCODE_JOURNEY_CREDENTIALS: credFile(0o644), LEETCODE_JOURNEY_ROOT: '/tmp/none' });
  assert.equal(r.code, 2);
  assert.match(r.stderr, /mode 600/);
});

test('watch refuses to run before the backfill finishes', async () => {
  const fake = await startFakeLeetCode({
    submissions: makeSubmissions(2),
    details: makeDetails(2),
    questions: { 'two-sum': QUESTION },
    validSession: COOKIES.LEETCODE_SESSION,
  });
  try {
    const r = await run(['watch'], envFor(fake, dirname(tmpData()), credFile()));
    assert.equal(r.code, 1);
    assert.match(r.stderr, /finished backfill/);
  } finally {
    await fake.close();
  }
});

test('backfill through the CLI writes data and leaks no cookie', async () => {
  const fake = await startFakeLeetCode({
    submissions: makeSubmissions(3),
    details: makeDetails(3),
    questions: { 'two-sum': QUESTION },
    validSession: COOKIES.LEETCODE_SESSION,
  });
  try {
    const data = tmpData();
    const r = await run(['backfill'], envFor(fake, dirname(data), credFile()));
    assert.equal(r.code, 0, r.stderr);
    const files = readAll(data);
    assert.match(files, /BACKFILL_DONE/);
    assert.doesNotMatch(files + r.stdout + r.stderr, new RegExp(COOKIES.LEETCODE_SESSION));
    assert.doesNotMatch(files + r.stdout + r.stderr, new RegExp(COOKIES.CSRFTOKEN));
  } finally {
    await fake.close();
  }
});
