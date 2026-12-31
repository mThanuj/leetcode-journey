# LeetCode Journey Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a dependency-free Node poller that backfills and watches the user's LeetCode submissions into `data/`, and a graph builder that writes `brain/` from problem tags, so the socratic-tutor loop can react to real submissions.

**Architecture:** Three layers. `client.mjs` and `leetcode.mjs` talk to LeetCode and validate response shapes. `backfill.mjs` and `watch.mjs` drive the two modes; they share `ingest.mjs` (fetch and save) and `policy.mjs` (retries and failure records). `store.mjs` is the only module that writes files: atomically, and only inside a given root. A separate `brain/` builder reads `data/problems` and writes `brain/`; its graph logic is a pure function so it can be tested without files.

**Tech Stack:** Node 18+ runtime (this Mac has v26.15.1 at `/opt/homebrew/bin/node`), built-in `fetch`, `node:test`, `node:assert/strict`, `node:http` for the fake server. No npm dependencies. Tests need Node 21+ (glob arguments to `node --test`).

**Spec:** `/Users/mullaguri.thanuj/leetcode/tools/docs/specs/2026-12-31-leetcode-sync-design.md`

## Global Constraints

- Node 18+ runtime, built-in `fetch`, `node:test`. Zero npm dependencies.
- Credentials file: `~/.config/leetcode-journey/credentials.env`, mode 600. The poller refuses to start otherwise.
- Cookies go only in the `Cookie` and `x-csrftoken` headers. Never in argv, logs, `state.json`, `events.log`, or `errors/`.
- User-Agent is `leetcode-journey-sync/1`. No other identifying headers.
- Backfill is throttled to at most 1 request per second.
- Watch starts only after `BACKFILL_DONE`. It polls every 90 s plus up to 20% jitter.
- Retry backoff: 90 s, doubling, capped at 15 min. `POLL_ERROR` after 5 consecutive failures.
- Every write is atomic (temp file, then rename). The poller writes only inside `data/`.
- A submission is "seen" when `data/submissions/<id>.json` exists.
- `events.log` lines are tab-separated: `<ISO8601>\t<TYPE>\t<submissionId or ->\t<slug or ->\t<verdict or detail>`.
- Do not touch `arrays/easy/0001-two-sum/`.
- Do not run `git init` in `~/leetcode`. The folder is not a repo.
- Commands handed to the user use absolute paths.

## Deviations from the spec

These are decided in this plan. Approve them with the plan.

1. `state.json` gets a `pending` array of `{id, titleSlug}`. The spec's pending-to-final retry needs somewhere to remember pending ids between backfill and watch runs.
2. Commit steps are checkpoints, not commits. The folder is not a git repo, and the spec says not to init one without asking. If you want git, say so and Task 18 adds it.
3. The list cursor is an `offset`. The real API may page with a `lastKey` instead. The live smoke test (Task 16) decides.
4. Env overrides exist for tests: `LEETCODE_JOURNEY_ROOT`, `LEETCODE_JOURNEY_CREDENTIALS`, `LEETCODE_BASE_URL`, `LEETCODE_MIN_INTERVAL_MS`. Defaults are the production values.
5. Task 1 adds the `tools/` exception to `CLAUDE.md` now, not at spec rollout step 6. Building starts before step 6, and the current `CLAUDE.md` forbids tooling.
6. `policy.mjs` is a separate module, so `backfill.mjs`, `watch.mjs`, and `ingest.mjs` share one retry and failure path.

## Unverified assumptions

These are written as constants and marked `UNVERIFIED` in code. Only these change after the live smoke test (Task 16):

- `SUBMISSION_LIST_QUERY` text and variable names (`leetcode.mjs`).
- `DETAIL_FIELD_MAP` raw key names from `/submissions/detail/<id>/check/` (`leetcode.mjs`).
- Pending detection: a raw `state` of `PENDING` or `STARTED` means not final (`leetcode.mjs`).
- `QUESTION_QUERY` and the `similarQuestions` format. It may arrive as a JSON string; the parser handles both.
- How an expired cookie presents. The client maps 401 to `auth` and 403 to `blocked` until the smoke test shows otherwise (`client.mjs`).

## File Structure

```
tools/
  topics.json                      tag slug -> topic folder (Task 1)
  docs/specs/                      design spec (exists)
  docs/plans/                      this plan
  sync/
    config.mjs                     paths, env overrides, credentials reader        (Task 2)
    store.mjs                      atomic writes, containment, redaction, events,
                                   state, submissions, problems, raw errors        (Task 3)
    client.mjs                     HTTP wrapper, throttle, LeetCodeError           (Task 4)
    policy.mjs                     backoff, withRetry, failure records             (Task 5)
    leetcode.mjs                   endpoints and parsers (UNVERIFIED constants)    (Task 7)
    ingest.mjs                     list items -> saved submissions / pending       (Task 8)
    backfill.mjs                   runBackfill                                     (Task 8)
    watch.mjs                      runWatchOnce, runWatch                          (Task 9)
    smoke.mjs                      key names from one list, detail, question call  (Task 10)
    sync.mjs                       CLI: smoke | backfill | watch                    (Task 10)
    write-credentials.mjs          stdin -> credentials file, mode 600             (Task 11)
    baseline.mjs                   one-time baseline report to stdout              (Task 12)
    brain/graph.mjs                pure: parsePrerequisites, buildGraph            (Task 13)
    brain/patterns.mjs             pattern note renderer, generated block          (Task 14)
    brain/build-brain.mjs          CLI: data/ + prerequisites.md -> brain/         (Task 14)
    test/
      support/common.mjs           shared fixtures and helpers
      support/fake-leetcode.mjs    local fake LeetCode server
      *.test.mjs                   one file per module
```

Run all tests from `/Users/mullaguri.thanuj/leetcode`:

```
node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/*.test.mjs"
```

Run one file the same way, by replacing the glob with the file path.

Each task ends with a **checkpoint**: its tests pass, and the output summary is recorded in the task report. There are no commits, because the folder is not a repo.

---

## Phase 1: Build (no credentials, no network)

### Task 1: Scaffold and CLAUDE.md exception

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/topics.json`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/topics.test.mjs`
- Modify: `/Users/mullaguri.thanuj/leetcode/CLAUDE.md` (the bullet "Only journey material goes here...")

**Interfaces:**
- Consumes: nothing.
- Produces: `tools/topics.json`, a map from LeetCode tag slug to topic folder name. Unmapped tags fall back to the tag slug.

- [ ] **Step 1: Write the failing test**

```js
// tools/sync/test/topics.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const topics = JSON.parse(readFileSync(new URL('../../topics.json', import.meta.url), 'utf8'));

test('topics.json maps the array tag to the arrays folder', () => {
  assert.equal(topics.array, 'arrays');
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/topics.test.mjs"`
Expected: FAIL with `ENOENT` for `tools/topics.json`.

- [ ] **Step 3: Create the file**

```json
{
  "array": "arrays"
}
```

Save it as `/Users/mullaguri.thanuj/leetcode/tools/topics.json`.

- [ ] **Step 4: Run it and confirm it passes**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/topics.test.mjs"`
Expected: PASS, 1 test.

- [ ] **Step 5: Update the CLAUDE.md rule**

Replace this exact bullet in `/Users/mullaguri.thanuj/leetcode/CLAUDE.md`:

```
- Only journey material goes here. No unrelated projects, scratch repos, or tooling.
```

with:

```
- Only journey material goes here. No unrelated projects or scratch repos. The exception is `tools/`: the LeetCode sync poller and brain builder, specified in `tools/docs/specs/`.
```

- [ ] **Step 6: Verify the edit**

Run: `grep -n "exception is" "/Users/mullaguri.thanuj/leetcode/CLAUDE.md"`
Expected: one matching line.

**Checkpoint:** topics test passes. CLAUDE.md has the exception line.

---

### Task 2: Config and credentials parsing

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/config.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/config.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `class ConfigError extends Error`
  - `defaultPaths(env, home) -> { credentialsPath, journeyRoot, baseUrl }`
  - `parseCredentials(text) -> { LEETCODE_SESSION, CSRFTOKEN }`. Accepts `csrftoken` as well as `CSRFTOKEN`. Never echoes values in errors.
  - `readCredentials(path) -> { LEETCODE_SESSION, CSRFTOKEN }`. Throws `ConfigError` unless the mode is exactly 600.
  - `loadConfig(env, home) -> { credentialsPath, journeyRoot, baseUrl, dataDir, cookies }`

- [ ] **Step 1: Write the failing tests**

```js
// tools/sync/test/config.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigError, loadConfig, parseCredentials, readCredentials } from '../config.mjs';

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
```

- [ ] **Step 2: Run and confirm failure**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/config.test.mjs"`
Expected: FAIL, cannot find module `../config.mjs`.

- [ ] **Step 3: Implement**

```js
// tools/sync/config.mjs
import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export class ConfigError extends Error {}

export function defaultPaths(env = process.env, home = homedir()) {
  return {
    credentialsPath: env.LEETCODE_JOURNEY_CREDENTIALS || join(home, '.config', 'leetcode-journey', 'credentials.env'),
    journeyRoot: env.LEETCODE_JOURNEY_ROOT || join(home, 'leetcode'),
    baseUrl: env.LEETCODE_BASE_URL || 'https://leetcode.com',
  };
}

export function parseCredentials(text) {
  const values = {};
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) throw new ConfigError('credentials has a line that is not KEY=VALUE (contents not shown)');
    values[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  const session = values.LEETCODE_SESSION;
  const csrf = values.CSRFTOKEN ?? values.csrftoken;
  if (!session) throw new ConfigError('credentials is missing LEETCODE_SESSION');
  if (!csrf) throw new ConfigError('credentials is missing CSRFTOKEN (or csrftoken)');
  return { LEETCODE_SESSION: session, CSRFTOKEN: csrf };
}

export function readCredentials(path) {
  let st;
  try {
    st = statSync(path);
  } catch {
    throw new ConfigError(`credentials file not found at ${path}`);
  }
  const mode = st.mode & 0o777;
  if (mode !== 0o600) {
    throw new ConfigError(`credentials file must be mode 600 (found ${mode.toString(8)}). Fix: chmod 600 ${path}`);
  }
  return parseCredentials(readFileSync(path, 'utf8'));
}

export function loadConfig(env = process.env, home = homedir()) {
  const paths = defaultPaths(env, home);
  return { ...paths, dataDir: join(paths.journeyRoot, 'data'), cookies: readCredentials(paths.credentialsPath) };
}
```

- [ ] **Step 4: Run and confirm pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/config.test.mjs"`
Expected: PASS, 5 tests.

**Checkpoint:** config tests pass.

---

### Task 3: Store (atomic writes, containment, redaction, events, state, submissions)

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/store.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/store.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `registerSecret(value)`: adds a value that `redact` must hide.
  - `redact(text) -> string`
  - `assertInside(root, target) -> absPath`: throws if target is outside root.
  - `atomicWriteText(root, target, text)`, `atomicWriteJson(root, target, obj)`
  - `formatEvent({at, type, submissionId, slug, detail}) -> line`, `appendEvent(dataDir, event)`
  - `defaultState()`, `readState(dataDir)`, `writeState(dataDir, state)`
  - `submissionSeen(dataDir, id)`, `saveSubmission(dataDir, sub)`
  - `problemExists(dataDir, slug)`, `saveProblem(dataDir, meta)`
  - `saveRawError(dataDir, raw) -> stamp`
  - `readJsonDir(dir) -> object[]` (missing dir gives `[]`)

- [ ] **Step 1: Write the failing tests**

```js
// tools/sync/test/store.test.mjs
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
```

- [ ] **Step 2: Run and confirm failure**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/store.test.mjs"`
Expected: FAIL, cannot find module `../store.mjs`.

- [ ] **Step 3: Implement**

```js
// tools/sync/store.mjs
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';

const secrets = new Set();

export function registerSecret(value) {
  if (value) secrets.add(value);
}

export function redact(text) {
  let out = String(text);
  for (const s of secrets) out = out.split(s).join('[redacted]');
  return out;
}

export function assertInside(root, target) {
  const base = resolve(root);
  const abs = resolve(target);
  if (abs !== base && !abs.startsWith(base + sep)) {
    throw new Error(`refusing to write outside ${base}: ${abs}`);
  }
  return abs;
}

export function atomicWriteText(root, target, text) {
  const abs = assertInside(root, target);
  mkdirSync(dirname(abs), { recursive: true });
  const tmp = `${abs}.tmp-${process.pid}-${Math.random().toString(36).slice(2)}`;
  try {
    writeFileSync(tmp, text, { mode: 0o600 });
    renameSync(tmp, abs);
  } catch (err) {
    try {
      unlinkSync(tmp);
    } catch {
      // temp file may not exist; the original error is the one to report
    }
    throw err;
  }
}

export function atomicWriteJson(root, target, obj) {
  atomicWriteText(root, target, `${JSON.stringify(obj, null, 2)}\n`);
}

const clean = (v) => redact(v ?? '-').replace(/[\t\r\n]+/g, ' ') || '-';

export function formatEvent({ at = new Date(), type, submissionId, slug, detail }) {
  return [at.toISOString(), type, clean(submissionId), clean(slug), clean(detail)].join('\t') + '\n';
}

export function appendEvent(dataDir, event) {
  const target = assertInside(dataDir, join(dataDir, 'events.log'));
  mkdirSync(dataDir, { recursive: true });
  appendFileSync(target, formatEvent(event), { mode: 0o600 });
}

export function defaultState() {
  return { status: 'ok', backfill: { complete: false, cursor: 0 }, pending: [], lastPollAt: null, lastError: null };
}

export function readState(dataDir) {
  const p = join(dataDir, 'state.json');
  if (!existsSync(p)) return defaultState();
  const saved = JSON.parse(readFileSync(p, 'utf8'));
  return { ...defaultState(), ...saved, backfill: { ...defaultState().backfill, ...saved.backfill } };
}

export function writeState(dataDir, state) {
  atomicWriteJson(dataDir, join(dataDir, 'state.json'), state);
}

const EXT = { python: 'py', python3: 'py', java: 'java', cpp: 'cpp', c: 'c', javascript: 'js', typescript: 'ts', golang: 'go', kotlin: 'kt', rust: 'rs' };

export function submissionSeen(dataDir, id) {
  return existsSync(join(dataDir, 'submissions', `${id}.json`));
}

// Code file first, JSON last: "seen" means both exist.
export function saveSubmission(dataDir, sub) {
  if (sub.code) {
    atomicWriteText(dataDir, join(dataDir, 'submissions', `${sub.id}.${EXT[sub.lang] ?? 'txt'}`), sub.code);
  }
  atomicWriteJson(dataDir, join(dataDir, 'submissions', `${sub.id}.json`), sub);
}

export function problemExists(dataDir, slug) {
  return existsSync(join(dataDir, 'problems', `${slug}.json`));
}

export function saveProblem(dataDir, meta) {
  atomicWriteJson(dataDir, join(dataDir, 'problems', `${meta.titleSlug}.json`), meta);
}

export function saveRawError(dataDir, raw) {
  const stamp = `${new Date().toISOString().replace(/[:.]/g, '-')}-${Math.random().toString(36).slice(2, 6)}`;
  const text = typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2);
  atomicWriteText(dataDir, join(dataDir, 'errors', `${stamp}.json`), `${redact(text)}\n`);
  return stamp;
}

export function readJsonDir(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
}
```

- [ ] **Step 4: Run and confirm pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/store.test.mjs"`
Expected: PASS, 6 tests.

**Checkpoint:** store tests pass.

---

### Task 4: HTTP client, throttle, error classification

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/client.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/client.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `class LeetCodeError extends Error` with `kind` (`auth` | `blocked` | `rate_limit` | `server` | `network` | `shape`), `status`, `raw`.
  - `createThrottle(minIntervalMs, {now, sleep}) -> async wait()`
  - `classify(status) -> kind | null`
  - `createClient({baseUrl, cookies, fetchImpl, throttle, userAgent}) -> { request(path, {method, body}) }`. `request` returns parsed JSON. It throws `LeetCodeError`.

- [ ] **Step 1: Write the failing tests**

```js
// tools/sync/test/client.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createClient, createThrottle, LeetCodeError } from '../client.mjs';

const cookies = { LEETCODE_SESSION: 'sess-VALUE', CSRFTOKEN: 'csrf-VALUE' };
const noThrottle = async () => {};

function serve(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

test('sends cookies only as headers, with the generic User-Agent', async () => {
  let seen;
  const { server, url } = await serve((req, res) => {
    seen = req.headers;
    res.setHeader('content-type', 'application/json');
    res.end('{"ok":true}');
  });
  try {
    const client = createClient({ baseUrl: url, cookies, throttle: noThrottle });
    assert.deepEqual(await client.request('/x?y=1'), { ok: true });
    assert.match(seen.cookie, /LEETCODE_SESSION=sess-VALUE/);
    assert.match(seen.cookie, /csrftoken=csrf-VALUE/);
    assert.equal(seen['x-csrftoken'], 'csrf-VALUE');
    assert.equal(seen['user-agent'], 'leetcode-journey-sync/1');
  } finally {
    server.close();
  }
});

test('maps HTTP status to error kinds', async () => {
  const cases = { 401: 'auth', 403: 'blocked', 429: 'rate_limit', 503: 'server' };
  for (const [status, kind] of Object.entries(cases)) {
    const { server, url } = await serve((req, res) => {
      res.statusCode = Number(status);
      res.end('{}');
    });
    try {
      const client = createClient({ baseUrl: url, cookies, throttle: noThrottle });
      await assert.rejects(
        client.request('/x'),
        (e) => e instanceof LeetCodeError && e.kind === kind && e.status === Number(status),
      );
    } finally {
      server.close();
    }
  }
});

test('a non-JSON 200 is a shape error that keeps the raw text', async () => {
  const { server, url } = await serve((req, res) => res.end('<html>challenge</html>'));
  try {
    const client = createClient({ baseUrl: url, cookies, throttle: noThrottle });
    await assert.rejects(client.request('/x'), (e) => e.kind === 'shape' && e.raw === '<html>challenge</html>');
  } finally {
    server.close();
  }
});

test('a refused connection is a network error', async () => {
  const client = createClient({ baseUrl: 'http://127.0.0.1:1', cookies, throttle: noThrottle });
  await assert.rejects(client.request('/x'), (e) => e instanceof LeetCodeError && e.kind === 'network');
});

test('throttle waits the remainder of the interval', async () => {
  let t = 0;
  const sleeps = [];
  const wait = createThrottle(1000, {
    now: () => t,
    sleep: async (ms) => {
      sleeps.push(ms);
      t += ms;
    },
  });
  await wait();
  t += 300;
  await wait();
  assert.deepEqual(sleeps, [700]);
});
```

- [ ] **Step 2: Run and confirm failure**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/client.test.mjs"`
Expected: FAIL, cannot find module `../client.mjs`.

- [ ] **Step 3: Implement**

```js
// tools/sync/client.mjs
export class LeetCodeError extends Error {
  constructor(kind, message, { status = null, raw = null } = {}) {
    super(message);
    this.name = 'LeetCodeError';
    this.kind = kind; // auth | blocked | rate_limit | server | network | shape
    this.status = status;
    this.raw = raw;
  }
}

export function createThrottle(minIntervalMs, { now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let last = -Infinity;
  return async function wait() {
    const elapsed = now() - last;
    if (elapsed < minIntervalMs) await sleep(minIntervalMs - elapsed);
    last = now();
  };
}

// UNVERIFIED: how an expired cookie presents. 401 = auth; 403 = blocked (bot challenge).
// Confirm in the live smoke test (Task 16).
export function classify(status) {
  if (status === 401) return 'auth';
  if (status === 403) return 'blocked';
  if (status === 429) return 'rate_limit';
  if (status >= 500) return 'server';
  return null;
}

export function createClient({
  baseUrl,
  cookies,
  fetchImpl = fetch,
  throttle = createThrottle(1000),
  userAgent = 'leetcode-journey-sync/1',
}) {
  const cookieHeader = `LEETCODE_SESSION=${cookies.LEETCODE_SESSION}; csrftoken=${cookies.CSRFTOKEN}`;
  return {
    async request(path, { method = 'GET', body } = {}) {
      await throttle();
      const headers = {
        Cookie: cookieHeader,
        'x-csrftoken': cookies.CSRFTOKEN,
        'User-Agent': userAgent,
        Accept: 'application/json',
      };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      let res;
      try {
        res = await fetchImpl(new URL(path, baseUrl), {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch (err) {
        throw new LeetCodeError('network', `network error on ${path}: ${err.cause?.code ?? err.name}`);
      }
      const kind = classify(res.status);
      if (kind) throw new LeetCodeError(kind, `HTTP ${res.status} on ${path}`, { status: res.status });
      const text = await res.text();
      try {
        return JSON.parse(text);
      } catch {
        throw new LeetCodeError('shape', `non-JSON response on ${path}`, { status: res.status, raw: text });
      }
    },
  };
}
```

- [ ] **Step 4: Run and confirm pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/client.test.mjs"`
Expected: PASS, 5 tests.

**Checkpoint:** client tests pass.

---

### Task 5: Retry policy and failure records

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/policy.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/policy.test.mjs`

**Interfaces:**
- Consumes: `LeetCodeError` (Task 4); `appendEvent`, `redact`, `saveRawError`, `writeState` (Task 3).
- Produces:
  - `BASE_BACKOFF_MS = 90000`, `MAX_BACKOFF_MS = 900000`, `POLL_ERROR_AFTER = 5`
  - `defaultSleep(ms) -> Promise`
  - `backoffMs(failures) -> ms`
  - `withRetry(fn, {sleep, onRetry}) -> Promise<result>`. Retries `rate_limit`, `server`, `network`, `blocked`. Rethrows everything else.
  - `makeRetryHandler(dataDir, state) -> onRetry`. Sets `state.lastError` and `state.status`, emits `POLL_ERROR`, and writes state.
  - `recordFailure(dataDir, state, err)`. Sets status and emits `AUTH_EXPIRED`, `SHAPE_ERROR`, or `POLL_ERROR`. Writes state.

- [ ] **Step 1: Write the failing tests**

```js
// tools/sync/test/policy.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LeetCodeError } from '../client.mjs';
import { backoffMs, makeRetryHandler, recordFailure, withRetry } from '../policy.mjs';
import { defaultState } from '../store.mjs';

const tmpData = () => join(mkdtempSync(join(tmpdir(), 'lcj-policy-')), 'data');

test('backoff doubles from 90 s and caps at 15 min', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(backoffMs), [90000, 180000, 360000, 720000, 900000, 900000]);
});

test('withRetry retries rate limits with backoff, then returns the result', async () => {
  let calls = 0;
  const sleeps = [];
  const result = await withRetry(
    async () => {
      calls += 1;
      if (calls <= 2) throw new LeetCodeError('rate_limit', 'HTTP 429');
      return 'ok';
    },
    { sleep: async (ms) => sleeps.push(ms) },
  );
  assert.equal(result, 'ok');
  assert.deepEqual(sleeps, [90000, 180000]);
});

test('withRetry rethrows auth errors at once, without sleeping', async () => {
  const sleeps = [];
  await assert.rejects(
    withRetry(async () => {
      throw new LeetCodeError('auth', 'HTTP 401');
    }, { sleep: async (ms) => sleeps.push(ms) }),
    (e) => e.kind === 'auth',
  );
  assert.deepEqual(sleeps, []);
});

test('POLL_ERROR is emitted on the fifth consecutive failure only', () => {
  const data = tmpData();
  const state = defaultState();
  const onRetry = makeRetryHandler(data, state);
  for (let failures = 1; failures <= 5; failures += 1) {
    onRetry({ kind: 'rate_limit', failures, waitMs: backoffMs(failures), message: 'HTTP 429 on /graphql' });
  }
  const log = readFileSync(join(data, 'events.log'), 'utf8');
  assert.equal((log.match(/POLL_ERROR/g) ?? []).length, 1);
});

test('an expired cookie sets status auth_expired and emits AUTH_EXPIRED', () => {
  const data = tmpData();
  const state = defaultState();
  recordFailure(data, state, new LeetCodeError('auth', 'HTTP 401 on /graphql'));
  assert.equal(state.status, 'auth_expired');
  assert.match(readFileSync(join(data, 'events.log'), 'utf8'), /AUTH_EXPIRED/);
});

test('a shape error saves the raw response and emits SHAPE_ERROR', () => {
  const data = tmpData();
  const state = defaultState();
  recordFailure(data, state, new LeetCodeError('shape', 'submissionList: missing hasNext', { raw: { data: {} } }));
  assert.equal(readdirSync(join(data, 'errors')).length, 1);
  assert.match(readFileSync(join(data, 'events.log'), 'utf8'), /SHAPE_ERROR/);
});
```

- [ ] **Step 2: Run and confirm failure**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/policy.test.mjs"`
Expected: FAIL, cannot find module `../policy.mjs`.

- [ ] **Step 3: Implement**

```js
// tools/sync/policy.mjs
import { LeetCodeError } from './client.mjs';
import { appendEvent, redact, saveRawError, writeState } from './store.mjs';

export const BASE_BACKOFF_MS = 90_000;
export const MAX_BACKOFF_MS = 15 * 60_000;
export const POLL_ERROR_AFTER = 5;
const RETRYABLE = new Set(['rate_limit', 'server', 'network', 'blocked']);

export const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function backoffMs(failures) {
  return Math.min(BASE_BACKOFF_MS * 2 ** (failures - 1), MAX_BACKOFF_MS);
}

// Retries transient errors until the call succeeds. Auth and shape errors propagate at once.
export async function withRetry(fn, { sleep = defaultSleep, onRetry = () => {} } = {}) {
  let failures = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      if (!(err instanceof LeetCodeError) || !RETRYABLE.has(err.kind)) throw err;
      failures += 1;
      const waitMs = backoffMs(failures);
      onRetry({ kind: err.kind, failures, waitMs, message: err.message });
      await sleep(waitMs);
    }
  }
}

// POLL_ERROR: the first 'blocked' failure, then every POLL_ERROR_AFTER-th consecutive failure.
export function makeRetryHandler(dataDir, state) {
  return ({ kind, failures, waitMs, message }) => {
    state.lastError = { kind, message: redact(message), at: new Date().toISOString() };
    if (kind === 'blocked') state.status = 'blocked';
    if ((kind === 'blocked' && failures === 1) || failures === POLL_ERROR_AFTER) {
      appendEvent(dataDir, {
        type: 'POLL_ERROR',
        detail: `${kind}: ${message}; retry in ${Math.round(waitMs / 1000)}s`,
      });
    }
    writeState(dataDir, state);
  };
}

export function recordFailure(dataDir, state, err) {
  const at = new Date().toISOString();
  if (err instanceof LeetCodeError && err.kind === 'auth') {
    state.status = 'auth_expired';
    state.lastError = { kind: 'auth', message: 'LeetCode rejected the cookies', at };
    appendEvent(dataDir, { type: 'AUTH_EXPIRED', detail: 'LeetCode rejected the cookies; re-paste credentials' });
  } else if (err instanceof LeetCodeError && err.kind === 'shape') {
    const dump = saveRawError(dataDir, err.raw ?? err.message);
    state.lastError = { kind: 'shape', message: redact(err.message), at };
    appendEvent(dataDir, { type: 'SHAPE_ERROR', detail: `${err.message}; raw saved to errors/${dump}.json` });
  } else {
    state.lastError = { kind: 'unexpected', message: redact(err.message), at };
    appendEvent(dataDir, { type: 'POLL_ERROR', detail: `unexpected: ${err.message}` });
  }
  writeState(dataDir, state);
}
```

- [ ] **Step 4: Run and confirm pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/policy.test.mjs"`
Expected: PASS, 6 tests.

**Checkpoint:** policy tests pass.

---

### Task 6: Fake LeetCode server and shared test helpers

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/support/common.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/support/fake-leetcode.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/fake-leetcode.test.mjs`

**Interfaces:**
- Consumes: `createClient` (Task 4).
- Produces:
  - `common.mjs`: `COOKIES`, `noThrottle`, `noSleep`, `tmpData() -> dataDir` (not yet created), `listItem(id, slug)`, `finalDetail(id)`, `PENDING_DETAIL`, `QUESTION`, `makeSubmissions(n)` (newest first, ids `n..1`), `makeDetails(n)`, `readAll(dir) -> text`, `countJson(dir)`, `clientFor(fake, cookies)`.
  - `fake-leetcode.mjs`: `startFakeLeetCode({submissions, details, questions, validSession, brokenList}) -> {url, requests, failNext, detailRequests(), close()}`.

The fake holds references to the arrays and objects passed in. Tests can mutate them mid-run to simulate new submissions.

The fake's raw shapes mirror the parser's assumptions, which are UNVERIFIED until Task 16. A test that passes against the fake proves only that the code matches those assumptions.

- [ ] **Step 1: Write the failing self-check test**

```js
// tools/sync/test/fake-leetcode.test.mjs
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
```

- [ ] **Step 2: Run and confirm failure**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/fake-leetcode.test.mjs"`
Expected: FAIL, cannot find module `./support/fake-leetcode.mjs`.

- [ ] **Step 3: Implement the shared helpers**

```js
// tools/sync/test/support/common.mjs
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '../../client.mjs';

export const COOKIES = { LEETCODE_SESSION: 'good-session', CSRFTOKEN: 'csrf-test' };
export const noThrottle = async () => {};
export const noSleep = async () => {};

export const tmpData = () => join(mkdtempSync(join(tmpdir(), 'lcj-')), 'data');

export function listItem(id, titleSlug = 'two-sum') {
  return { id: String(id), titleSlug, statusDisplay: 'Accepted', timestamp: '1767225600' };
}

export function finalDetail(id) {
  return {
    state: 'SUCCESS',
    status_msg: 'Accepted',
    lang: 'java',
    code: `class Solution { /* ${id} */ }`,
    status_runtime: '1 ms',
    status_memory: '40 MB',
  };
}

export const PENDING_DETAIL = { state: 'PENDING' };

export const QUESTION = {
  questionFrontendId: '1',
  title: 'Two Sum',
  titleSlug: 'two-sum',
  difficulty: 'Easy',
  topicTags: [
    { name: 'Array', slug: 'array' },
    { name: 'Hash Table', slug: 'hash-table' },
  ],
  similarQuestions: '[]',
};

// Newest first: ids n, n-1, ..., 1
export function makeSubmissions(n) {
  return Array.from({ length: n }, (_, i) => listItem(n - i));
}

export function makeDetails(n) {
  const details = {};
  for (let i = 1; i <= n; i += 1) details[String(i)] = [finalDetail(i)];
  return details;
}

export function readAll(dir) {
  let out = '';
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    out += entry.isDirectory() ? readAll(p) : readFileSync(p, 'utf8');
  }
  return out;
}

export function countJson(dir) {
  try {
    return readdirSync(dir).filter((f) => f.endsWith('.json')).length;
  } catch {
    return 0;
  }
}

export const clientFor = (fake, cookies = COOKIES) => createClient({ baseUrl: fake.url, cookies, throttle: noThrottle });
```

- [ ] **Step 4: Implement the fake server**

```js
// tools/sync/test/support/fake-leetcode.mjs
import http from 'node:http';

// Shapes mirror the parser's assumptions. UNVERIFIED until the live smoke test (Task 16).
export async function startFakeLeetCode({
  submissions = [], // newest first: {id, titleSlug, statusDisplay, timestamp}
  details = {}, // id -> array of raw detail bodies served in order; the last one repeats
  questions = {}, // titleSlug -> raw question meta
  validSession = 'good-session',
  brokenList = false, // return a malformed submissionList
} = {}) {
  const requests = [];
  const failNext = []; // statuses to return for the next requests, in order
  const detailCalls = {};

  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    requests.push({
      method: req.method,
      path: req.url,
      cookie: req.headers.cookie ?? '',
      csrf: req.headers['x-csrftoken'] ?? '',
      ua: req.headers['user-agent'] ?? '',
    });
    const send = (status, obj) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(obj));
    };

    const scripted = failNext.shift();
    if (scripted) return send(scripted, { error: 'scripted failure' });
    if (!(req.headers.cookie ?? '').includes(`LEETCODE_SESSION=${validSession}`)) {
      return send(401, { error: 'not logged in' });
    }

    if (req.method === 'POST' && req.url === '/graphql') {
      const { query, variables = {} } = JSON.parse(body || '{}');
      if (query.includes('submissionList')) {
        if (brokenList) return send(200, { data: {} });
        const { offset = 0, limit = 20 } = variables;
        const slice = submissions.slice(offset, offset + limit);
        return send(200, {
          data: { submissionList: { hasNext: offset + limit < submissions.length, submissions: slice } },
        });
      }
      if (query.includes('question(')) {
        return send(200, { data: { question: questions[variables.titleSlug] ?? null } });
      }
      return send(400, { error: 'unknown query' });
    }

    const m = req.url.match(/^\/submissions\/detail\/(\d+)\/check\/$/);
    if (req.method === 'GET' && m) {
      const seq = details[m[1]];
      if (!seq) return send(404, { error: 'no such submission' });
      const n = detailCalls[m[1]] ?? 0;
      detailCalls[m[1]] = n + 1;
      return send(200, seq[Math.min(n, seq.length - 1)]);
    }
    return send(404, { error: 'no route' });
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    requests,
    failNext,
    detailRequests: () => requests.filter((r) => r.path.includes('/submissions/detail/')).length,
    close: () => new Promise((r) => server.close(r)),
  };
}
```

- [ ] **Step 5: Run and confirm pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/fake-leetcode.test.mjs"`
Expected: PASS, 1 test.

**Checkpoint:** fake server self-check passes.

---

### Task 7: LeetCode endpoints and parsers

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/leetcode.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/leetcode.test.mjs`

**Interfaces:**
- Consumes: `LeetCodeError` (Task 4); `startFakeLeetCode` and helpers (Task 6).
- Produces:
  - `listSubmissions(client, {offset, limit}) -> {hasNext, submissions: [{id, titleSlug, statusDisplay, timestamp, lang}]}`
  - `submissionDetail(client, id) -> {final: false} | {final: true, detail}`. `detail` has `id` plus the normalized keys in `DETAIL_FIELD_MAP`.
  - `questionMeta(client, titleSlug) -> {frontendId, title, titleSlug, difficulty, topicTags, similarQuestions, fetchedAt}`
  - Every parser throws `LeetCodeError('shape', msg, {raw})` on a bad shape.

- [ ] **Step 1: Write the failing tests**

```js
// tools/sync/test/leetcode.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LeetCodeError } from '../client.mjs';
import { listSubmissions, questionMeta, submissionDetail } from '../leetcode.mjs';
import { startFakeLeetCode } from './support/fake-leetcode.mjs';
import { clientFor, finalDetail, makeSubmissions, PENDING_DETAIL, QUESTION } from './support/common.mjs';

test('listSubmissions returns items and hasNext', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(3) });
  try {
    const page = await listSubmissions(clientFor(fake), { offset: 0, limit: 2 });
    assert.equal(page.hasNext, true);
    assert.deepEqual(page.submissions.map((s) => s.id), ['3', '2']);
  } finally {
    await fake.close();
  }
});

test('submissionDetail reports a pending submission as not final', async () => {
  const fake = await startFakeLeetCode({ details: { 9: [PENDING_DETAIL] } });
  try {
    assert.deepEqual(await submissionDetail(clientFor(fake), '9'), { final: false });
  } finally {
    await fake.close();
  }
});

test('submissionDetail maps raw keys to the normalized shape', async () => {
  const fake = await startFakeLeetCode({ details: { 9: [finalDetail('9')] } });
  try {
    const r = await submissionDetail(clientFor(fake), '9');
    assert.equal(r.final, true);
    assert.equal(r.detail.id, '9');
    assert.equal(r.detail.statusDisplay, 'Accepted');
    assert.equal(r.detail.lang, 'java');
    assert.match(r.detail.code, /class Solution/);
  } finally {
    await fake.close();
  }
});

test('a detail missing required fields is a shape error that keeps the raw body', async () => {
  const fake = await startFakeLeetCode({ details: { 9: [{ state: 'SUCCESS', lang: 'java' }] } });
  try {
    await assert.rejects(
      submissionDetail(clientFor(fake), '9'),
      (e) => e instanceof LeetCodeError && e.kind === 'shape' && e.raw.state === 'SUCCESS',
    );
  } finally {
    await fake.close();
  }
});

test('questionMeta parses similarQuestions sent as a JSON string', async () => {
  const similar = '[{"titleSlug":"three-sum","title":"3Sum","difficulty":"Medium"}]';
  const fake = await startFakeLeetCode({ questions: { 'two-sum': { ...QUESTION, similarQuestions: similar } } });
  try {
    const meta = await questionMeta(clientFor(fake), 'two-sum');
    assert.equal(meta.frontendId, '1');
    assert.deepEqual(meta.similarQuestions, [{ titleSlug: 'three-sum', title: '3Sum', difficulty: 'Medium' }]);
    assert.deepEqual(meta.topicTags.map((t) => t.slug), ['array', 'hash-table']);
  } finally {
    await fake.close();
  }
});

test('a missing question is a shape error', async () => {
  const fake = await startFakeLeetCode({ questions: {} });
  try {
    await assert.rejects(questionMeta(clientFor(fake), 'nope'), (e) => e.kind === 'shape');
  } finally {
    await fake.close();
  }
});
```

- [ ] **Step 2: Run and confirm failure**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/leetcode.test.mjs"`
Expected: FAIL, cannot find module `../leetcode.mjs`.

- [ ] **Step 3: Implement**

```js
// tools/sync/leetcode.mjs
import { LeetCodeError } from './client.mjs';

// UNVERIFIED: query text and variable names are from memory. Task 16 replaces them with the confirmed form.
export const SUBMISSION_LIST_QUERY = `query submissionList($offset: Int!, $limit: Int!) {
  submissionList(offset: $offset, limit: $limit) {
    hasNext
    submissions { id titleSlug statusDisplay timestamp lang }
  }
}`;

// UNVERIFIED: raw key names from /submissions/detail/<id>/check/. Left side is the raw key, right side is normalized.
export const DETAIL_FIELD_MAP = {
  status_msg: 'statusDisplay',
  lang: 'lang',
  status_runtime: 'runtime',
  status_memory: 'memory',
  runtime_percentile: 'runtimePercentile',
  memory_percentile: 'memoryPercentile',
  total_correct: 'totalCorrect',
  total_testcases: 'totalTestcases',
  last_testcase: 'lastTestcase',
  expected_output: 'expectedOutput',
  code_output: 'codeOutput',
  compile_error: 'compileError',
  runtime_error: 'runtimeError',
  code: 'code',
};

// UNVERIFIED: a raw `state` of PENDING or STARTED means the submission is not final yet.
const NOT_FINAL = new Set(['PENDING', 'STARTED']);
const REQUIRED_DETAIL = ['statusDisplay', 'code'];

// UNVERIFIED: similarQuestions may arrive as a JSON string or as an array. Both are handled.
export const QUESTION_QUERY = `query questionMeta($titleSlug: String!) {
  question(titleSlug: $titleSlug) {
    questionFrontendId title titleSlug difficulty
    topicTags { name slug }
    similarQuestions
  }
}`;

const shapeError = (message, raw) => new LeetCodeError('shape', message, { raw });
const missing = (obj, fields) => fields.filter((f) => obj?.[f] === undefined);

export async function listSubmissions(client, { offset, limit }) {
  const data = await client.request('/graphql', {
    method: 'POST',
    body: { query: SUBMISSION_LIST_QUERY, variables: { offset, limit } },
  });
  const page = data?.data?.submissionList;
  const gone = missing(page, ['hasNext', 'submissions']);
  if (gone.length || !Array.isArray(page.submissions)) {
    throw shapeError(`submissionList: missing ${gone.join(', ') || 'submissions array'}`, data);
  }
  for (const [i, s] of page.submissions.entries()) {
    const g = missing(s, ['id', 'titleSlug', 'statusDisplay', 'timestamp']);
    if (g.length) throw shapeError(`submissions[${i}]: missing ${g.join(', ')}`, data);
  }
  return {
    hasNext: Boolean(page.hasNext),
    submissions: page.submissions.map((s) => ({
      id: String(s.id),
      titleSlug: s.titleSlug,
      statusDisplay: s.statusDisplay,
      timestamp: s.timestamp,
      lang: s.lang ?? null,
    })),
  };
}

export async function submissionDetail(client, id) {
  const raw = await client.request(`/submissions/detail/${id}/check/`);
  if (typeof raw?.state !== 'string') throw shapeError(`detail ${id}: missing state`, raw);
  if (NOT_FINAL.has(raw.state)) return { final: false };
  const detail = { id: String(id) };
  for (const [rawKey, key] of Object.entries(DETAIL_FIELD_MAP)) detail[key] = raw[rawKey] ?? null;
  const absent = REQUIRED_DETAIL.filter((k) => detail[k] == null);
  if (absent.length) throw shapeError(`detail ${id}: missing ${absent.join(', ')}`, raw);
  return { final: true, detail };
}

export async function questionMeta(client, titleSlug) {
  const data = await client.request('/graphql', {
    method: 'POST',
    body: { query: QUESTION_QUERY, variables: { titleSlug } },
  });
  const q = data?.data?.question;
  const gone = missing(q, ['questionFrontendId', 'title', 'titleSlug', 'difficulty', 'topicTags']);
  if (gone.length || !Array.isArray(q.topicTags)) {
    throw shapeError(`question ${titleSlug}: missing ${gone.join(', ') || 'topicTags array'}`, data);
  }
  let similar;
  try {
    similar = typeof q.similarQuestions === 'string' ? JSON.parse(q.similarQuestions || '[]') : (q.similarQuestions ?? []);
  } catch {
    throw shapeError(`question ${titleSlug}: similarQuestions is not JSON`, data);
  }
  if (!Array.isArray(similar)) throw shapeError(`question ${titleSlug}: similarQuestions is not a list`, data);
  return {
    frontendId: String(q.questionFrontendId),
    title: q.title,
    titleSlug: q.titleSlug,
    difficulty: q.difficulty,
    topicTags: q.topicTags.map((t) => ({ name: t.name, slug: t.slug })),
    similarQuestions: similar.map((s) => ({ titleSlug: s.titleSlug, title: s.title, difficulty: s.difficulty })),
    fetchedAt: new Date().toISOString(),
  };
}
```

- [ ] **Step 4: Run and confirm pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/leetcode.test.mjs"`
Expected: PASS, 6 tests.

**Checkpoint:** endpoint tests pass.

---

### Task 8: Ingest and backfill

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/ingest.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/backfill.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/backfill.test.mjs`

**Interfaces:**
- Consumes: `listSubmissions`, `submissionDetail`, `questionMeta` (Task 7); store functions (Task 3); `withRetry`, `makeRetryHandler`, `recordFailure`, `defaultSleep` (Task 5); fake server and helpers (Task 6).
- Produces:
  - `ingestItems({client, dataDir, items}) -> {saved: [merged], pending: [{id, titleSlug}]}`. Skips seen ids. Writes problem meta on first sight of a slug. Emits no events.
  - `dedupeById(items) -> items`. First occurrence wins.
  - `runBackfill({client, dataDir, sleep, pageSize}) -> state`. Resumes from `state.backfill.cursor`. Writes state after each page. Emits `BACKFILL_DONE` on completion. Throws on stop-errors after recording them.

- [ ] **Step 1: Write the failing tests**

```js
// tools/sync/test/backfill.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runBackfill } from '../backfill.mjs';
import { readState, registerSecret, writeState } from '../store.mjs';
import { startFakeLeetCode } from './support/fake-leetcode.mjs';
import {
  clientFor, countJson, finalDetail, makeDetails, makeSubmissions, noSleep, PENDING_DETAIL, QUESTION, readAll, tmpData,
} from './support/common.mjs';

const questions = { 'two-sum': QUESTION };

test('backfill pages to the end and saves every final submission', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(45), details: makeDetails(45), questions });
  const data = tmpData();
  try {
    const state = await runBackfill({ client: clientFor(fake), dataDir: data, sleep: noSleep });
    assert.equal(state.backfill.complete, true);
    assert.equal(countJson(join(data, 'submissions')), 45);
    assert.equal(existsSync(join(data, 'problems', 'two-sum.json')), true);
    const log = readFileSync(join(data, 'events.log'), 'utf8');
    assert.match(log, /BACKFILL_DONE/);
    assert.doesNotMatch(log, /SUBMISSION/);
  } finally {
    await fake.close();
  }
});

test('running a full pass again creates no duplicates and refetches nothing', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(45), details: makeDetails(45), questions });
  const data = tmpData();
  try {
    const client = clientFor(fake);
    await runBackfill({ client, dataDir: data, sleep: noSleep });
    const detailsBefore = fake.detailRequests();
    const s = readState(data);
    writeState(data, { ...s, backfill: { complete: false, cursor: 0 } });
    await runBackfill({ client, dataDir: data, sleep: noSleep });
    assert.equal(fake.detailRequests(), detailsBefore);
    assert.equal(countJson(join(data, 'submissions')), 45);
  } finally {
    await fake.close();
  }
});

test('a mid-run crash resumes from the saved cursor without refetching page one', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(45), details: makeDetails(45), questions });
  const data = tmpData();
  try {
    const real = clientFor(fake);
    let listCalls = 0;
    const crashing = {
      request: async (path, opts) => {
        if (path === '/graphql' && opts?.body?.query.includes('submissionList')) {
          listCalls += 1;
          if (listCalls === 2) throw new Error('simulated crash');
        }
        return real.request(path, opts);
      },
    };
    await assert.rejects(runBackfill({ client: crashing, dataDir: data, sleep: noSleep }), /simulated crash/);
    assert.equal(readState(data).backfill.cursor, 20);

    const state = await runBackfill({ client: real, dataDir: data, sleep: noSleep });
    assert.equal(state.backfill.complete, true);
    assert.equal(countJson(join(data, 'submissions')), 45);
    assert.equal(fake.detailRequests(), 45);
  } finally {
    await fake.close();
  }
});

test('a 429 is retried with backoff, then the run succeeds', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(3), details: makeDetails(3), questions });
  const data = tmpData();
  try {
    fake.failNext.push(429, 429);
    const sleeps = [];
    await runBackfill({ client: clientFor(fake), dataDir: data, sleep: async (ms) => sleeps.push(ms) });
    assert.deepEqual(sleeps, [90000, 180000]);
    assert.equal(countJson(join(data, 'submissions')), 3);
  } finally {
    await fake.close();
  }
});

test('an expired cookie stops the run and records AUTH_EXPIRED', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(3), details: makeDetails(3), questions });
  const data = tmpData();
  try {
    const stale = clientFor(fake, { LEETCODE_SESSION: 'stale', CSRFTOKEN: 'x' });
    await assert.rejects(runBackfill({ client: stale, dataDir: data, sleep: noSleep }), (e) => e.kind === 'auth');
    assert.equal(readState(data).status, 'auth_expired');
    assert.match(readFileSync(join(data, 'events.log'), 'utf8'), /AUTH_EXPIRED/);
  } finally {
    await fake.close();
  }
});

test('a malformed list is a shape error: raw saved, SHAPE_ERROR, nothing written', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(3), details: makeDetails(3), questions, brokenList: true });
  const data = tmpData();
  try {
    await assert.rejects(runBackfill({ client: clientFor(fake), dataDir: data, sleep: noSleep }), (e) => e.kind === 'shape');
    assert.match(readFileSync(join(data, 'events.log'), 'utf8'), /SHAPE_ERROR/);
    assert.equal(countJson(join(data, 'errors')), 1);
    assert.equal(countJson(join(data, 'submissions')), 0);
  } finally {
    await fake.close();
  }
});

test('a pending submission is retried on the next page until it is final', async () => {
  const details = { ...makeDetails(25), 25: [PENDING_DETAIL, finalDetail(25)] };
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(25), details, questions });
  const data = tmpData();
  try {
    await runBackfill({ client: clientFor(fake), dataDir: data, sleep: noSleep });
    assert.equal(existsSync(join(data, 'submissions', '25.json')), true);
    assert.deepEqual(readState(data).pending, []);
  } finally {
    await fake.close();
  }
});

test('cookie values never appear in data, state, or error dumps', async () => {
  const secret = 'SECRET-COOKIE-VALUE';
  registerSecret(secret); // the CLI does this at startup; the test does it explicitly
  const fake = await startFakeLeetCode({
    submissions: makeSubmissions(3),
    details: makeDetails(3),
    questions,
    validSession: secret,
    brokenList: true, // forces a SHAPE_ERROR, which writes an errors/ dump
  });
  const data = tmpData();
  try {
    const client = clientFor(fake, { LEETCODE_SESSION: secret, CSRFTOKEN: 'csrf-test' });
    await assert.rejects(runBackfill({ client, dataDir: data, sleep: noSleep }), (e) => e.kind === 'shape');
    assert.equal(countJson(join(data, 'errors')), 1); // the dump exists, so the check below is meaningful
    assert.doesNotMatch(readAll(data), new RegExp(secret));
  } finally {
    await fake.close();
  }
});
```

- [ ] **Step 2: Run and confirm failure**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/backfill.test.mjs"`
Expected: FAIL, cannot find module `../backfill.mjs`.

- [ ] **Step 3: Implement ingest**

```js
// tools/sync/ingest.mjs
import { questionMeta, submissionDetail } from './leetcode.mjs';
import { problemExists, saveProblem, saveSubmission, submissionSeen } from './store.mjs';

// items: list entries or state.pending entries. Returns saved (merged) and still-pending.
// Idempotent: seen ids are skipped, so a retried page never duplicates a file.
export async function ingestItems({ client, dataDir, items }) {
  const saved = [];
  const pending = [];
  for (const item of items) {
    if (submissionSeen(dataDir, item.id)) continue;
    const res = await submissionDetail(client, item.id);
    if (!res.final) {
      pending.push({ id: item.id, titleSlug: item.titleSlug });
      continue;
    }
    if (!problemExists(dataDir, item.titleSlug)) {
      saveProblem(dataDir, await questionMeta(client, item.titleSlug));
    }
    const merged = { ...item, ...res.detail };
    saveSubmission(dataDir, merged);
    saved.push(merged);
  }
  return { saved, pending };
}

export function dedupeById(items) {
  const seen = new Map();
  for (const item of items) if (!seen.has(item.id)) seen.set(item.id, item);
  return [...seen.values()];
}
```

- [ ] **Step 4: Implement backfill**

```js
// tools/sync/backfill.mjs
import { listSubmissions } from './leetcode.mjs';
import { dedupeById, ingestItems } from './ingest.mjs';
import { appendEvent, readState, writeState } from './store.mjs';
import { defaultSleep, makeRetryHandler, recordFailure, withRetry } from './policy.mjs';

export const PAGE_SIZE = 20;

export async function runBackfill({ client, dataDir, sleep = defaultSleep, pageSize = PAGE_SIZE }) {
  const state = readState(dataDir);
  if (state.backfill.complete) return state;
  const retry = { sleep, onRetry: makeRetryHandler(dataDir, state) };
  try {
    for (;;) {
      const offset = state.backfill.cursor;
      const page = await withRetry(() => listSubmissions(client, { offset, limit: pageSize }), retry);
      const work = dedupeById([...state.pending, ...page.submissions]);
      const result = await withRetry(() => ingestItems({ client, dataDir, items: work }), retry);
      state.pending = result.pending;
      state.status = 'ok';
      state.lastError = null;
      const done = page.submissions.length === 0 || !page.hasNext;
      if (done) state.backfill.complete = true;
      else state.backfill.cursor = offset + page.submissions.length;
      writeState(dataDir, state);
      if (done) break;
    }
    appendEvent(dataDir, { type: 'BACKFILL_DONE', detail: 'complete' });
    return state;
  } catch (err) {
    recordFailure(dataDir, state, err);
    throw err;
  }
}
```

- [ ] **Step 5: Run and confirm pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/backfill.test.mjs"`
Expected: PASS, 8 tests.

If the crash-resume test reports more than 45 detail requests, the cursor was not saved before the crash. Check `writeState` placement in `runBackfill`.

**Checkpoint:** backfill tests pass.

---

### Task 9: Watch

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/watch.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/watch.test.mjs`

**Interfaces:**
- Consumes: `listSubmissions` (Task 7); `ingestItems`, `dedupeById` (Task 8); `appendEvent`, `readState`, `writeState` (Task 3); `withRetry`, `makeRetryHandler`, `recordFailure`, `defaultSleep` (Task 5); `runBackfill` for test setup (Task 8).
- Produces:
  - `WATCH_INTERVAL_MS = 90000`, `JITTER_RATIO = 0.2`
  - `runWatchOnce({client, dataDir, sleep, pageSize}) -> saved[]`. Throws if the backfill is not complete. Emits one `SUBMISSION` per newly final submission.
  - `runWatch({client, dataDir, sleep, random, intervalMs, maxPolls, pageSize}) -> 'auth_expired' | 'stopped'`. Sleeps `intervalMs + floor(random() * JITTER_RATIO * intervalMs)` between polls.

- [ ] **Step 1: Write the failing tests**

```js
// tools/sync/test/watch.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runBackfill } from '../backfill.mjs';
import { runWatch, runWatchOnce } from '../watch.mjs';
import { readState } from '../store.mjs';
import { startFakeLeetCode } from './support/fake-leetcode.mjs';
import {
  clientFor, finalDetail, listItem, makeDetails, makeSubmissions, noSleep, PENDING_DETAIL, QUESTION, tmpData,
} from './support/common.mjs';

const questions = { 'two-sum': QUESTION };

async function backfilled(n) {
  const submissions = makeSubmissions(n);
  const details = makeDetails(n);
  const fake = await startFakeLeetCode({ submissions, details, questions });
  const data = tmpData();
  await runBackfill({ client: clientFor(fake), dataDir: data, sleep: noSleep });
  return { fake, data, submissions, details };
}

const events = (data) => readFileSync(join(data, 'events.log'), 'utf8');

test('watch refuses to run before the backfill is complete', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(2), details: makeDetails(2), questions });
  try {
    await assert.rejects(runWatchOnce({ client: clientFor(fake), dataDir: tmpData(), sleep: noSleep }), /finished backfill/);
  } finally {
    await fake.close();
  }
});

test('a new final submission produces exactly one SUBMISSION event', async () => {
  const { fake, data, submissions, details } = await backfilled(2);
  try {
    submissions.unshift(listItem('3'));
    details['3'] = [finalDetail('3')];
    const saved = await runWatchOnce({ client: clientFor(fake), dataDir: data, sleep: noSleep });
    assert.deepEqual(saved.map((s) => s.id), ['3']);
    const lines = events(data).split('\n').filter((l) => l.includes('\tSUBMISSION\t'));
    assert.equal(lines.length, 1);
    assert.match(lines[0], /\tSUBMISSION\t3\ttwo-sum\tAccepted$/);
  } finally {
    await fake.close();
  }
});

test('a pending submission is kept and emitted only once it is final', async () => {
  const { fake, data, submissions, details } = await backfilled(2);
  try {
    submissions.unshift(listItem('3'));
    details['3'] = [PENDING_DETAIL, finalDetail('3')];
    const client = clientFor(fake);

    assert.deepEqual(await runWatchOnce({ client, dataDir: data, sleep: noSleep }), []);
    assert.deepEqual(readState(data).pending, [{ id: '3', titleSlug: 'two-sum' }]);
    assert.doesNotMatch(events(data), /SUBMISSION/);

    const saved = await runWatchOnce({ client, dataDir: data, sleep: noSleep });
    assert.deepEqual(saved.map((s) => s.id), ['3']);
    assert.equal((events(data).match(/\tSUBMISSION\t/g) ?? []).length, 1);
    assert.deepEqual(readState(data).pending, []);
  } finally {
    await fake.close();
  }
});

test('the poll interval is 90 s plus up to 20% jitter', async () => {
  const { fake, data } = await backfilled(2);
  try {
    const randoms = [0, 0.999];
    const sleeps = [];
    await runWatch({
      client: clientFor(fake),
      dataDir: data,
      sleep: async (ms) => sleeps.push(ms),
      random: () => randoms.shift(),
      maxPolls: 2,
    });
    assert.deepEqual(sleeps, [90000, 107982]);
  } finally {
    await fake.close();
  }
});

test('an expired cookie stops the watch loop with auth_expired', async () => {
  const { fake, data } = await backfilled(2);
  try {
    const stale = clientFor(fake, { LEETCODE_SESSION: 'stale', CSRFTOKEN: 'x' });
    const outcome = await runWatch({ client: stale, dataDir: data, sleep: noSleep, maxPolls: 3 });
    assert.equal(outcome, 'auth_expired');
    assert.equal(readState(data).status, 'auth_expired');
  } finally {
    await fake.close();
  }
});
```

- [ ] **Step 2: Run and confirm failure**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/watch.test.mjs"`
Expected: FAIL, cannot find module `../watch.mjs`.

- [ ] **Step 3: Implement**

```js
// tools/sync/watch.mjs
import { LeetCodeError } from './client.mjs';
import { listSubmissions } from './leetcode.mjs';
import { dedupeById, ingestItems } from './ingest.mjs';
import { appendEvent, readState, writeState } from './store.mjs';
import { defaultSleep, makeRetryHandler, recordFailure, withRetry } from './policy.mjs';

export const WATCH_INTERVAL_MS = 90_000;
export const JITTER_RATIO = 0.2;

export async function runWatchOnce({ client, dataDir, sleep = defaultSleep, pageSize = 20 }) {
  const state = readState(dataDir);
  if (!state.backfill.complete) {
    throw new Error('watch needs a finished backfill; run `sync.mjs backfill` first');
  }
  const retry = { sleep, onRetry: makeRetryHandler(dataDir, state) };
  try {
    const page = await withRetry(() => listSubmissions(client, { offset: 0, limit: pageSize }), retry);
    const work = dedupeById([...state.pending, ...page.submissions]);
    const result = await withRetry(() => ingestItems({ client, dataDir, items: work }), retry);
    for (const s of result.saved) {
      appendEvent(dataDir, { type: 'SUBMISSION', submissionId: s.id, slug: s.titleSlug, detail: s.statusDisplay });
    }
    state.pending = result.pending;
    state.status = 'ok';
    state.lastError = null;
    state.lastPollAt = new Date().toISOString();
    writeState(dataDir, state);
    return result.saved;
  } catch (err) {
    recordFailure(dataDir, state, err);
    throw err;
  }
}

export async function runWatch({
  client,
  dataDir,
  sleep = defaultSleep,
  random = Math.random,
  intervalMs = WATCH_INTERVAL_MS,
  maxPolls = Infinity,
  pageSize = 20,
}) {
  for (let i = 0; i < maxPolls; i += 1) {
    try {
      await runWatchOnce({ client, dataDir, sleep, pageSize });
    } catch (err) {
      if (err instanceof LeetCodeError && err.kind === 'auth') return 'auth_expired';
      throw err;
    }
    await sleep(intervalMs + Math.floor(random() * JITTER_RATIO * intervalMs));
  }
  return 'stopped';
}
```

- [ ] **Step 4: Run and confirm pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/watch.test.mjs"`
Expected: PASS, 5 tests.

**Checkpoint:** watch tests pass.

---

### Task 10: Smoke check and CLI

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/smoke.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/sync.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/cli.test.mjs`

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `runSmoke({client, out}) -> void`. Prints field names and counts only. Never prints values.
  - `main(argv, env) -> exitCode`. Modes: `smoke`, `backfill`, `watch`. Exit codes: 0 ok, 1 run failed or auth expired, 2 usage or config error.
  - The default throttle is 1000 ms (`LEETCODE_MIN_INTERVAL_MS` overrides it, for tests only).

- [ ] **Step 1: Write the failing CLI tests**

```js
// tools/sync/test/cli.test.mjs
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
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(2), details: makeDetails(2), questions: { 'two-sum': QUESTION }, validSession: COOKIES.LEETCODE_SESSION });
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
```

- [ ] **Step 2: Run and confirm failure**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/cli.test.mjs"`
Expected: FAIL, cannot find `sync.mjs`.

- [ ] **Step 3: Implement the smoke check**

```js
// tools/sync/smoke.mjs
import { listSubmissions, questionMeta, submissionDetail } from './leetcode.mjs';

// Prints key names and counts only. Never prints values, code, or cookies.
export async function runSmoke({ client, out = console.log }) {
  const page = await listSubmissions(client, { offset: 0, limit: 5 });
  const keys = Object.keys(page.submissions[0] ?? {}).join(', ') || '(none)';
  out(`list: ${page.submissions.length} items, keys: ${keys}, hasNext: ${page.hasNext}`);
  if (page.submissions.length === 0) {
    out('no submissions on this account; detail and question checks skipped');
    return;
  }
  const first = page.submissions[0];
  const det = await submissionDetail(client, first.id);
  out(`detail: final=${det.final}${det.final ? `, keys: ${Object.keys(det.detail).join(', ')}` : ''}`);
  const q = await questionMeta(client, first.titleSlug);
  out(`question: keys: ${Object.keys(q).join(', ')}`);
}
```

- [ ] **Step 4: Implement the CLI**

```js
#!/usr/bin/env node
// tools/sync/sync.mjs
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigError, loadConfig } from './config.mjs';
import { createClient, createThrottle } from './client.mjs';
import { redact, registerSecret } from './store.mjs';
import { runBackfill } from './backfill.mjs';
import { runWatch } from './watch.mjs';
import { runSmoke } from './smoke.mjs';
import { defaultSleep } from './policy.mjs';

const MODES = ['smoke', 'backfill', 'watch'];

export async function main(argv, env = process.env) {
  const mode = argv[2];
  if (!MODES.includes(mode)) {
    console.error(`usage: sync.mjs ${MODES.join('|')}`);
    return 2;
  }
  let config;
  try {
    config = loadConfig(env);
  } catch (err) {
    if (err instanceof ConfigError) {
      console.error(`config: ${err.message}`);
      return 2;
    }
    throw err;
  }
  Object.values(config.cookies).forEach((v) => registerSecret(v));
  const client = createClient({
    baseUrl: config.baseUrl,
    cookies: config.cookies,
    throttle: createThrottle(Number(env.LEETCODE_MIN_INTERVAL_MS ?? 1000)),
  });
  try {
    if (mode === 'smoke') {
      await runSmoke({ client });
      return 0;
    }
    if (mode === 'backfill') {
      const state = await runBackfill({ client, dataDir: config.dataDir, sleep: defaultSleep });
      return state.backfill.complete ? 0 : 1;
    }
    const outcome = await runWatch({ client, dataDir: config.dataDir, sleep: defaultSleep });
    return outcome === 'auth_expired' ? 1 : 0;
  } catch (err) {
    console.error(`error: ${redact(err.message)}`);
    return 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main(process.argv).then((code) => {
    process.exitCode = code;
  });
}
```

- [ ] **Step 5: Run and confirm pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/cli.test.mjs"`
Expected: PASS, 4 tests.

Then run the full suite: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/*.test.mjs"`
Expected: every earlier file still passes.

**Checkpoint:** CLI tests and full suite pass. Record the full-suite count.

---

### Task 11: Credentials writer (stdin to mode-600 file)

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/write-credentials.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/write-credentials.test.mjs`

**Interfaces:**
- Consumes: `parseCredentials`, `defaultPaths`, `ConfigError` (Task 2).
- Produces: `writeCredentials(path, text) -> void`. Creates the directory with mode 700 and writes the file with mode 600 via temp file and rename. Writes the normalized `LEETCODE_SESSION` and `CSRFTOKEN` lines. Throws `ConfigError` on bad input without echoing values.

- [ ] **Step 1: Write the failing tests**

```js
// tools/sync/test/write-credentials.test.mjs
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
```

- [ ] **Step 2: Run and confirm failure**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/write-credentials.test.mjs"`
Expected: FAIL, cannot find module `../write-credentials.mjs`.

- [ ] **Step 3: Implement**

```js
#!/usr/bin/env node
// tools/sync/write-credentials.mjs
// Usage (user's terminal, after copying the two cookie lines):
//   pbpaste | /opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode/tools/sync/write-credentials.mjs
import { chmodSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultPaths, parseCredentials } from './config.mjs';

export function writeCredentials(path, text) {
  const cookies = parseCredentials(text); // throws ConfigError; never echoes values
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const body = `LEETCODE_SESSION=${cookies.LEETCODE_SESSION}\nCSRFTOKEN=${cookies.CSRFTOKEN}\n`;
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, body, { mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, path);
}

async function cli() {
  let text = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) text += chunk;
  try {
    writeCredentials(defaultPaths().credentialsPath, text);
    console.log('credentials written (values not shown)');
    return 0;
  } catch (err) {
    console.error(`credentials: ${err.message}`);
    return 2;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  cli().then((code) => {
    process.exitCode = code;
  });
}
```

- [ ] **Step 4: Run and confirm pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/write-credentials.test.mjs"`
Expected: PASS, 2 tests.

**Checkpoint:** credentials writer tests pass.

---

### Task 12: Baseline script

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/baseline.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/baseline.test.mjs`

**Interfaces:**
- Consumes: `readJsonDir` (Task 3), `defaultPaths` (Task 2).
- Produces:
  - `buildBaseline(dataDir) -> {submissions, accepted, acceptance, solvedProblems, byDifficulty, byTopic, verdicts}`. Topic is the first tag, as in the spec.
  - `renderBaseline(report) -> markdown string`
  - CLI prints the markdown to stdout. It writes nothing.

- [ ] **Step 1: Write the failing test**

```js
// tools/sync/test/baseline.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildBaseline, renderBaseline } from '../baseline.mjs';
import { tmpData } from './support/common.mjs';

function seed(data) {
  mkdirSync(join(data, 'submissions'), { recursive: true });
  mkdirSync(join(data, 'problems'), { recursive: true });
  writeFileSync(join(data, 'problems', 'two-sum.json'), JSON.stringify({
    titleSlug: 'two-sum', difficulty: 'Easy', topicTags: [{ slug: 'array' }, { slug: 'hash-table' }],
  }));
  writeFileSync(join(data, 'submissions', '1.json'), JSON.stringify({ id: '1', titleSlug: 'two-sum', statusDisplay: 'Wrong Answer' }));
  writeFileSync(join(data, 'submissions', '2.json'), JSON.stringify({ id: '2', titleSlug: 'two-sum', statusDisplay: 'Accepted' }));
  writeFileSync(join(data, 'submissions', '3.json'), JSON.stringify({ id: '3', titleSlug: 'two-sum', statusDisplay: 'Accepted' }));
}

test('baseline counts submissions, acceptance, solved problems, and verdicts', () => {
  const data = tmpData();
  seed(data);
  const b = buildBaseline(data);
  assert.equal(b.submissions, 3);
  assert.equal(b.accepted, 2);
  assert.equal(b.solvedProblems, 1);
  assert.deepEqual(b.byDifficulty, { Easy: 1 });
  assert.deepEqual(b.byTopic, { array: 1 });
  assert.deepEqual(b.verdicts, { 'Wrong Answer': 1, Accepted: 2 });
  assert.match(renderBaseline(b), /Acceptance: 66\.7%/);
});
```

- [ ] **Step 2: Run and confirm failure**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/baseline.test.mjs"`
Expected: FAIL, cannot find module `../baseline.mjs`.

- [ ] **Step 3: Implement**

```js
#!/usr/bin/env node
// tools/sync/baseline.mjs
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultPaths } from './config.mjs';
import { readJsonDir } from './store.mjs';

export function buildBaseline(dataDir) {
  const subs = readJsonDir(join(dataDir, 'submissions'));
  const problems = new Map(readJsonDir(join(dataDir, 'problems')).map((p) => [p.titleSlug, p]));
  const verdicts = {};
  const solved = new Set();
  let accepted = 0;
  for (const s of subs) {
    verdicts[s.statusDisplay] = (verdicts[s.statusDisplay] ?? 0) + 1;
    if (s.statusDisplay === 'Accepted') {
      accepted += 1;
      solved.add(s.titleSlug);
    }
  }
  const byDifficulty = {};
  const byTopic = {};
  for (const slug of solved) {
    const p = problems.get(slug);
    if (!p) continue;
    byDifficulty[p.difficulty] = (byDifficulty[p.difficulty] ?? 0) + 1;
    const topic = p.topicTags?.[0]?.slug ?? 'untagged';
    byTopic[topic] = (byTopic[topic] ?? 0) + 1;
  }
  return {
    submissions: subs.length,
    accepted,
    acceptance: subs.length ? accepted / subs.length : 0,
    solvedProblems: solved.size,
    byDifficulty,
    byTopic,
    verdicts,
  };
}

export function renderBaseline(report) {
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  const table = (obj) =>
    Object.entries(obj)
      .sort((x, y) => y[1] - x[1])
      .map(([k, v]) => `| ${k} | ${v} |`)
      .join('\n');
  return [
    '# Baseline',
    '',
    `Submissions: ${report.submissions}  Accepted: ${report.accepted}  Acceptance: ${pct(report.acceptance)}  Solved problems: ${report.solvedProblems}`,
    '',
    '## Solved by difficulty',
    '| difficulty | count |',
    '| --- | --- |',
    table(report.byDifficulty),
    '',
    '## Solved by topic (first tag)',
    '| topic | count |',
    '| --- | --- |',
    table(report.byTopic),
    '',
    '## Verdicts',
    '| verdict | count |',
    '| --- | --- |',
    table(report.verdicts),
    '',
  ].join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { journeyRoot } = defaultPaths();
  process.stdout.write(renderBaseline(buildBaseline(join(journeyRoot, 'data'))));
}
```

- [ ] **Step 4: Run and confirm pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/baseline.test.mjs"`
Expected: PASS, 1 test.

**Checkpoint:** baseline test passes.

---

### Task 13: Brain graph (pure functions)

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/brain/graph.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/brain-graph.test.mjs`

**Interfaces:**
- Consumes: nothing (pure).
- Produces:
  - `parsePrerequisites(text) -> [{from, to}]`. Reads lines of the form `- <prereq> -> <pattern>`. Ignores everything else.
  - `buildGraph({problems, prerequisites, topics}) -> {nodes, edges}`.
    - Problem node: `problem:<titleSlug>` with `titleSlug`, `title`, `difficulty`, `frontendId`, `topic`.
    - Pattern node: `pattern:<tagSlug>` with `name`.
    - Edges: `tag` (problem to pattern), `similar` (problem to problem, only when both are known), `prerequisite` (pattern to pattern).
    - `topic` is the first tag mapped through `topics`, falling back to the tag slug.

- [ ] **Step 1: Write the failing tests**

```js
// tools/sync/test/brain-graph.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph, parsePrerequisites } from '../brain/graph.mjs';

const twoSum = {
  titleSlug: 'two-sum', title: 'Two Sum', frontendId: '1', difficulty: 'Easy',
  topicTags: [{ name: 'Array', slug: 'array' }, { name: 'Hash Table', slug: 'hash-table' }],
  similarQuestions: [{ titleSlug: 'three-sum' }, { titleSlug: 'not-synced' }],
};
const threeSum = {
  titleSlug: 'three-sum', title: '3Sum', frontendId: '15', difficulty: 'Medium',
  topicTags: [{ name: 'Array', slug: 'array' }], similarQuestions: [{ titleSlug: 'two-sum' }],
};

test('parsePrerequisites reads arrow lines and ignores prose', () => {
  const text = '# Pattern prerequisites\n\nHand-maintained prose.\n\n- hash-table -> two-pointers\n- array -> hash-table\nnot an edge\n';
  assert.deepEqual(parsePrerequisites(text), [
    { from: 'hash-table', to: 'two-pointers' },
    { from: 'array', to: 'hash-table' },
  ]);
});

test('problems get tag edges and the topic folder from the first tag', () => {
  const g = buildGraph({ problems: [twoSum], prerequisites: [], topics: { array: 'arrays' } });
  const node = g.nodes.find((n) => n.id === 'problem:two-sum');
  assert.equal(node.topic, 'arrays');
  assert.equal(node.titleSlug, 'two-sum');
  assert.deepEqual(
    g.edges.filter((e) => e.kind === 'tag').map((e) => `${e.from}>${e.to}`).sort(),
    ['problem:two-sum>pattern:array', 'problem:two-sum>pattern:hash-table'],
  );
});

test('similar-question edges only connect problems that are synced', () => {
  const g = buildGraph({ problems: [twoSum, threeSum], prerequisites: [], topics: {} });
  const similar = g.edges.filter((e) => e.kind === 'similar').map((e) => `${e.from}>${e.to}`).sort();
  assert.deepEqual(similar, ['problem:three-sum>problem:two-sum', 'problem:two-sum>problem:three-sum']);
});

test('prerequisite edges link pattern nodes, creating them if needed', () => {
  const g = buildGraph({ problems: [], prerequisites: [{ from: 'two-pointers', to: 'sliding-window' }], topics: {} });
  assert.ok(g.nodes.some((n) => n.id === 'pattern:two-pointers'));
  assert.deepEqual(g.edges, [{ from: 'pattern:two-pointers', to: 'pattern:sliding-window', kind: 'prerequisite' }]);
});
```

- [ ] **Step 2: Run and confirm failure**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/brain-graph.test.mjs"`
Expected: FAIL, cannot find module `../brain/graph.mjs`.

- [ ] **Step 3: Implement**

```js
// tools/sync/brain/graph.mjs
export function parsePrerequisites(text) {
  const edges = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*-\s+([a-z0-9-]+)\s+->\s+([a-z0-9-]+)\s*$/);
    if (m) edges.push({ from: m[1], to: m[2] });
  }
  return edges;
}

export function buildGraph({ problems, prerequisites, topics = {} }) {
  const nodes = new Map();
  const edges = [];
  const known = new Set(problems.map((p) => p.titleSlug));
  const addNode = (id, attrs) => {
    if (!nodes.has(id)) nodes.set(id, { id, ...attrs });
  };

  for (const p of problems) {
    const tags = p.topicTags ?? [];
    const pid = `problem:${p.titleSlug}`;
    addNode(pid, {
      type: 'problem',
      titleSlug: p.titleSlug,
      title: p.title,
      frontendId: p.frontendId,
      difficulty: p.difficulty,
      topic: tags[0] ? (topics[tags[0].slug] ?? tags[0].slug) : 'untagged',
    });
    for (const t of tags) {
      addNode(`pattern:${t.slug}`, { type: 'pattern', name: t.slug });
      edges.push({ from: pid, to: `pattern:${t.slug}`, kind: 'tag' });
    }
    for (const s of p.similarQuestions ?? []) {
      if (known.has(s.titleSlug)) edges.push({ from: pid, to: `problem:${s.titleSlug}`, kind: 'similar' });
    }
  }

  for (const e of prerequisites) {
    addNode(`pattern:${e.from}`, { type: 'pattern', name: e.from });
    addNode(`pattern:${e.to}`, { type: 'pattern', name: e.to });
    edges.push({ from: `pattern:${e.from}`, to: `pattern:${e.to}`, kind: 'prerequisite' });
  }

  return { nodes: [...nodes.values()], edges };
}
```

- [ ] **Step 4: Run and confirm pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/brain-graph.test.mjs"`
Expected: PASS, 4 tests.

**Checkpoint:** graph tests pass.

---

### Task 14: Pattern notes and the build-brain CLI

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/brain/patterns.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/brain/build-brain.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/sync/test/brain-build.test.mjs`

**Interfaces:**
- Consumes: `buildGraph`, `parsePrerequisites` (Task 13); `atomicWriteText`, `atomicWriteJson`, `readJsonDir` (Task 3); `defaultPaths` (Task 2).
- Produces:
  - `GEN_START`, `GEN_END`: markers around the generated block.
  - `renderPatternNote({existing, pattern, generatedBody}) -> text`. A new note gets a stub. An existing note gets only its generated block replaced. An existing note with no markers gets the block appended. Hand-written text is never altered.
  - `patternBody({problems, prereqs, unlocks}) -> markdown`. `problems` items have `topic`, `titleSlug`, `frontendId`, `difficulty`.
  - `buildBrain({journeyRoot, dataDir, brainDir, topicsPath}) -> {graph}`. Writes `brain/graph.json`, `brain/patterns/<pattern>.md`, and `brain/prerequisites.md` only if it is missing. `brain/` is the only root it writes to.

- [ ] **Step 1: Write the failing tests**

```js
// tools/sync/test/brain-build.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GEN_END, GEN_START, renderPatternNote } from '../brain/patterns.mjs';
import { buildBrain } from '../brain/build-brain.mjs';
import { tmpData } from './support/common.mjs';

test('a new pattern note gets a stub with a generated block and a hand-written section', () => {
  const text = renderPatternNote({ existing: null, pattern: 'array', generatedBody: '## Problems (generated)\n- none yet' });
  assert.match(text, /^# array/);
  assert.ok(text.includes(GEN_START) && text.includes(GEN_END));
  assert.match(text, /## Hand-written notes/);
});

test('re-rendering replaces only the generated block; hand-written text is byte-identical', () => {
  const before = `# array\n\nMy own notes, untouched.\n\n${GEN_START}\nold\n${GEN_END}\n\nMore of mine.\n`;
  const after = renderPatternNote({ existing: before, pattern: 'array', generatedBody: 'new' });
  assert.equal(after, `# array\n\nMy own notes, untouched.\n\n${GEN_START}\nnew\n${GEN_END}\n\nMore of mine.\n`);
});

test('an existing note without markers keeps its text and gets a block appended', () => {
  const before = '# array\n\nHand-written only.\n';
  const after = renderPatternNote({ existing: before, pattern: 'array', generatedBody: 'gen' });
  assert.ok(after.startsWith('# array\n\nHand-written only.'));
  assert.ok(after.includes(`${GEN_START}\ngen\n${GEN_END}`));
});

test('buildBrain writes graph.json and pattern notes, and keeps prerequisites the user owns', () => {
  const root = tmpData().replace(/\/data$/, '');
  const data = join(root, 'data');
  mkdirSync(join(data, 'problems'), { recursive: true });
  writeFileSync(join(data, 'problems', 'two-sum.json'), JSON.stringify({
    titleSlug: 'two-sum', title: 'Two Sum', frontendId: '1', difficulty: 'Easy',
    topicTags: [{ name: 'Array', slug: 'array' }], similarQuestions: [],
  }));
  const topicsPath = join(root, 'tools', 'topics.json');
  mkdirSync(join(root, 'tools'), { recursive: true });
  writeFileSync(topicsPath, JSON.stringify({ array: 'arrays' }));
  const brainDir = join(root, 'brain');

  buildBrain({ journeyRoot: root, dataDir: data, brainDir, topicsPath });
  assert.ok(existsSync(join(brainDir, 'graph.json')));
  const note = readFileSync(join(brainDir, 'patterns', 'array.md'), 'utf8');
  assert.match(note, /\[\[arrays\/easy\/0001-two-sum\/NOTES\]\]/);
  assert.ok(existsSync(join(brainDir, 'prerequisites.md')));

  // The user edits prerequisites and adds notes. A rebuild must keep both.
  writeFileSync(join(brainDir, 'prerequisites.md'), '- array -> hash-table\n');
  writeFileSync(join(brainDir, 'patterns', 'array.md'), `${note}\nMy mistake log.\n`);
  buildBrain({ journeyRoot: root, dataDir: data, brainDir, topicsPath });
  assert.equal(readFileSync(join(brainDir, 'prerequisites.md'), 'utf8'), '- array -> hash-table\n');
  assert.match(readFileSync(join(brainDir, 'patterns', 'array.md'), 'utf8'), /My mistake log\./);
  const graph = JSON.parse(readFileSync(join(brainDir, 'graph.json'), 'utf8'));
  assert.ok(graph.edges.some((e) => e.kind === 'prerequisite' && e.from === 'pattern:array' && e.to === 'pattern:hash-table'));
});
```

- [ ] **Step 2: Run and confirm failure**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/brain-build.test.mjs"`
Expected: FAIL, cannot find module `../brain/patterns.mjs`.

- [ ] **Step 3: Implement the pattern renderer**

```js
// tools/sync/brain/patterns.mjs
export const GEN_START = '<!-- GENERATED:START -->';
export const GEN_END = '<!-- GENERATED:END -->';

// Only the text between the markers is rewritten. Everything else in the note is left as it was.
export function renderPatternNote({ existing, pattern, generatedBody }) {
  const block = `${GEN_START}\n${generatedBody.trimEnd()}\n${GEN_END}`;
  if (existing == null) return `# ${pattern}\n\n${block}\n\n## Hand-written notes\n\n`;
  const s = existing.indexOf(GEN_START);
  const e = existing.indexOf(GEN_END);
  if (s !== -1 && e > s) return existing.slice(0, s) + block + existing.slice(e + GEN_END.length);
  return `${existing.trimEnd()}\n\n${block}\n`;
}

// problems: [{topic, titleSlug, frontendId, difficulty}]. Links use the journey folder layout.
export function patternBody({ problems, prereqs, unlocks }) {
  const link = (p) =>
    `[[${p.topic}/${p.difficulty.toLowerCase()}/${String(p.frontendId).padStart(4, '0')}-${p.titleSlug}/NOTES]]`;
  const list = (items, fmt) => (items.length ? items.map(fmt).join('\n') : '- none yet');
  return [
    '## Problems (generated)',
    list(problems, (p) => `- ${link(p)} (${p.difficulty})`),
    '',
    '## Prerequisites (generated)',
    list(prereqs, (x) => `- [[${x}]]`),
    '',
    '## Unlocks (generated)',
    list(unlocks, (x) => `- [[${x}]]`),
  ].join('\n');
}
```

- [ ] **Step 4: Implement the build-brain CLI**

```js
#!/usr/bin/env node
// tools/sync/brain/build-brain.mjs
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultPaths } from '../config.mjs';
import { atomicWriteJson, atomicWriteText, readJsonDir } from '../store.mjs';
import { buildGraph, parsePrerequisites } from './graph.mjs';
import { patternBody, renderPatternNote } from './patterns.mjs';

const PREREQ_TEMPLATE =
  '# Pattern prerequisites\n\nHand-maintained. Claude drafts edges, you approve them. Format: `- <prerequisite> -> <pattern>`.\n\n';

export function buildBrain({ journeyRoot, dataDir = join(journeyRoot, 'data'), brainDir = join(journeyRoot, 'brain'), topicsPath = join(journeyRoot, 'tools', 'topics.json') }) {
  const problems = readJsonDir(join(dataDir, 'problems'));
  const topics = existsSync(topicsPath) ? JSON.parse(readFileSync(topicsPath, 'utf8')) : {};
  const prereqPath = join(brainDir, 'prerequisites.md');
  if (!existsSync(prereqPath)) atomicWriteText(brainDir, prereqPath, PREREQ_TEMPLATE);
  const prerequisites = parsePrerequisites(readFileSync(prereqPath, 'utf8'));
  const graph = buildGraph({ problems, prerequisites, topics });
  atomicWriteJson(brainDir, join(brainDir, 'graph.json'), graph);

  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const tagged = new Map();
  const prereqsFor = new Map();
  const unlocksFor = new Map();
  const push = (m, k, v) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(v);
  };
  for (const e of graph.edges) {
    if (e.kind === 'tag') push(tagged, e.to, byId.get(e.from));
    if (e.kind === 'prerequisite') {
      push(prereqsFor, e.to, e.from.slice('pattern:'.length));
      push(unlocksFor, e.from, e.to.slice('pattern:'.length));
    }
  }
  for (const node of graph.nodes.filter((n) => n.type === 'pattern')) {
    const name = node.id.slice('pattern:'.length);
    const body = patternBody({
      problems: tagged.get(node.id) ?? [],
      prereqs: prereqsFor.get(node.id) ?? [],
      unlocks: unlocksFor.get(node.id) ?? [],
    });
    const file = join(brainDir, 'patterns', `${name}.md`);
    const existing = existsSync(file) ? readFileSync(file, 'utf8') : null;
    atomicWriteText(brainDir, file, renderPatternNote({ existing, pattern: name, generatedBody: body }));
  }
  return { graph };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { journeyRoot } = defaultPaths();
  buildBrain({ journeyRoot });
  console.log('brain built: brain/graph.json and brain/patterns/*.md');
}
```

- [ ] **Step 5: Run and confirm pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/brain-build.test.mjs"`
Expected: PASS, 4 tests.

Then run the full suite: `node --test "/Users/mullaguri.thanuj/leetcode/tools/sync/test/*.test.mjs"`
Expected: all files pass. Record the total.

**Checkpoint:** Phase 1 complete. Full suite passes, and the output summary goes in the report.

---

## Phase 2: Live (gated: needs credentials, network, and your Done / Not done)

Do these in order. Each gate must pass before the next one starts.

### Task 15: Credentials setup (manual, one step at a time)

Ask the user **one step at a time**. After each step, ask Done / Not done before the next.

- [ ] **Step 1:** In Chrome, log in to leetcode.com. Open DevTools, then Application, then Cookies, then `https://leetcode.com`. Copy the values of `LEETCODE_SESSION` and `csrftoken` into your clipboard as two lines, in the form `LEETCODE_SESSION=<value>` and `csrftoken=<value>`. Ask: Done / Not done.

- [ ] **Step 2:** In Terminal, run:

```
pbpaste | /opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode/tools/sync/write-credentials.mjs
```

Expected output: `credentials written (values not shown)`. Ask: Done / Not done.

- [ ] **Step 3:** Confirm the file mode. Run:

```
stat -f '%Lp' /Users/mullaguri.thanuj/.config/leetcode-journey/credentials.env
```

Expected output: `600`. Send back only that output. Cookie values never come into the chat.

**Checkpoint:** credentials file exists with mode 600.

---

### Task 16: Live smoke test and fixes to UNVERIFIED constants

- [ ] **Step 1:** Run the smoke check against the real site:

```
/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode/tools/sync/sync.mjs smoke
```

If the sandbox blocks the network, retry with the sandbox disabled. If it is still blocked, give the user this command to run, and wait for the output.

Expected output, all key names and counts with no values:
- `list: N items, keys: ..., hasNext: ...`
- `detail: final=true, keys: ...`
- `question: keys: ...`

- [ ] **Step 2:** Compare the keys with the assumptions in `leetcode.mjs`. If they differ:
  1. Add a failing test in `leetcode.test.mjs` that uses the confirmed shape.
  2. Change only the `UNVERIFIED` constants or mappings: `SUBMISSION_LIST_QUERY`, `DETAIL_FIELD_MAP`, `NOT_FINAL`, `QUESTION_QUERY`, and the `similarQuestions` handling.
  3. Update `fake-leetcode.mjs` so the fake matches the confirmed shape.
  4. Run the full suite again.

- [ ] **Step 3:** Record in `tools/docs/plans/` (a short notes file next to this plan) which constants changed and why. Record the open question: how an expired cookie presents. This stays open until it happens.

- [ ] **Step 4:** Ask the user to confirm the smoke output looks right before Task 17.

**Checkpoint:** smoke passes. The full suite still passes after any constant changes.

---

### Task 17: Backfill, baseline, and brain build

- [ ] **Step 1:** Run the backfill in the background:

```
/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode/tools/sync/sync.mjs backfill
```

Run it with `run_in_background`. Watch `/Users/mullaguri.thanuj/leetcode/data/events.log` with Monitor. Pagination runs at about 1 request per second. Expect roughly the number of submissions plus one request per page.

Expected end state: a `BACKFILL_DONE` line in `events.log`, and `data/state.json` with `backfill.complete: true`.

If an `AUTH_EXPIRED` or `SHAPE_ERROR` appears, stop and report. For `SHAPE_ERROR`, name the `errors/` file. Do not guess the fix.

- [ ] **Step 2:** Run the baseline:

```
/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode/tools/sync/baseline.mjs
```

Show the output to the user. Ask whether the starting skill map should follow it.

- [ ] **Step 3:** Build the brain:

```
/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode/tools/sync/brain/build-brain.mjs
```

Claude drafts the edges in `brain/prerequisites.md`. The user approves them one line at a time before they count. Do not treat the draft as approved.

**Checkpoint:** backfill is complete, the baseline is reviewed, and the prerequisites edges are approved by the user.

---

## Phase 3: Wiring (after the baseline and prerequisites are approved)

### Task 18: Watch, Monitor, and the workflow rules

**Files:**
- Modify: `/Users/mullaguri.thanuj/leetcode/CLAUDE.md`
- Modify: `/Users/mullaguri.thanuj/.claude/projects/-Users-mullaguri-thanuj-leetcode/memory/leetcode-journey-folder.md`

- [ ] **Step 1:** Start the watch in the background:

```
/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode/tools/sync/sync.mjs watch
```

- [ ] **Step 2:** Start the Monitor on the event log. Use the tool with this command:

```
tail -n 0 -F /Users/mullaguri.thanuj/leetcode/data/events.log
```

To verify the Monitor without touching real data, write a test line to a copy of the log, not to `data/`.

- [ ] **Step 3:** Update `CLAUDE.md`. Add a "Sync workflow" section with these rules:
  - `data/` is written only by `tools/sync/sync.mjs`. Never hand-edit it.
  - `brain/graph.json` and the generated blocks in `brain/patterns/*.md` come from `build-brain.mjs`. `prerequisites.md` and the hand-written sections belong to the user.
  - On a `SUBMISSION` event: analyze per the spec's tutoring loop. Failures get a narrow question and no answer. Accepted submissions get one check question.
  - On `AUTH_EXPIRED`: tell the user, then walk through re-pasting credentials, one step at a time (Task 15).
  - On `SHAPE_ERROR`: stop and report the `errors/` file.
  - On `POLL_ERROR`: record it and do nothing else.
  - New problems: create `<topic>/<difficulty>/<NNNN>-<slug>/NOTES.md` on first analysis. Synced problems get no `Solution.java` stub. The stub flow applies only to problems solved locally.

- [ ] **Step 4:** Update the memory note `leetcode-journey-folder.md` to say the stub flow is retired for synced problems, and to point to `tools/` and `data/`.

- [ ] **Step 5:** The parked Two Sum question (why overwriting an old index is safe) stays in `skill-map.md` until the first real submission.

**Checkpoint:** watch runs, Monitor delivers a test event, `CLAUDE.md` and the memory note are updated.

---

## Self-Review

**1. Spec coverage**

| Spec section | Where it is implemented |
|---|---|
| Authentication, credentials file, mode 600 | Task 2 (refuse non-600), Task 11 (writer), Task 4 (headers only), Task 15 |
| Sync trigger, backfill then incremental | Task 8 (backfill), Task 9 (watch), Task 10 (CLI) |
| Problem metadata on first sight | Task 7 (`questionMeta`), Task 8 (`ingestItems` saves once) |
| Submission files and code file | Task 3 (`saveSubmission`), Task 8 |
| Atomic writes, seen = JSON exists | Task 3, Task 8 (`submissionSeen`) |
| `state.json` fields | Task 3 (defaults, `pending` added, see deviation 1) |
| `events.log` format and types | Task 3 (format), Task 5 (`AUTH_EXPIRED`, `SHAPE_ERROR`, `POLL_ERROR`), Task 8 (`BACKFILL_DONE`), Task 9 (`SUBMISSION`) |
| Poller writes only to `data/` | Task 3 (`assertInside`), tested in Task 3 |
| Throttle 1 req/s during backfill | Task 4 (`createThrottle`), Task 10 (1000 ms default) |
| Watch every 90 s, up to 20% jitter | Task 9 (`runWatch`, jitter test) |
| Backoff 90 s to 15 min; `POLL_ERROR` after 5 | Task 5 (`backoffMs`, `makeRetryHandler`) |
| Cookie expired: stop, `AUTH_EXPIRED` | Task 5 (`recordFailure`), Task 8 and Task 9 tests |
| Bot challenge / 403: `blocked`, keep retrying | Task 4 (`classify`), Task 5 (retryable, `POLL_ERROR` on first) |
| Unexpected shape: raw to `errors/`, `SHAPE_ERROR`, no guessing | Task 7 (shape errors), Task 5 (`recordFailure`), Task 8 test |
| Cookies never in logs, args, or files | Task 3 (`redact`), Task 8 (secret test), Task 10 (CLI test) |
| Testing list: pagination, no duplicates, resume, 429 backoff, expired cookie, pending to final, atomic writes, cookies never leaked | Task 8 (pagination, duplicates, resume, 429, expired cookie, pending, cookie secrecy), Task 3 (atomic writes), Task 9 (pending to final, expired cookie) |
| Graph builder: expected edges, no overwrite of hand-written sections | Task 13 (edges), Task 14 (marker-preserving renderer and rebuild test) |
| Live smoke test before any backfill | Task 16 (gate before Task 17) |
| Rollout: credentials Done / Not done | Task 15 |
| Rollout: baseline, first graph build, prerequisites approval | Task 17 |
| Rollout: start watch and Monitor, update CLAUDE.md and memory | Task 18 |
| Rollout step 6: `CLAUDE.md` exception | Moved earlier to Task 1 (deviation 5) |
| Open item: `data/` git-ignore if git is ever init | Not built. Only relevant if git is ever added (see Open Decisions). |

**2. Placeholder scan.** Searched the plan for TBD, TODO, "fill in", "add appropriate", "similar to", and "handle edge cases". None remain. The `UNVERIFIED` markers are deliberate: they name the unknowns the live smoke test resolves, and each has a concrete value now and a task that replaces it.

**3. Type and name consistency.** Checked every cross-task name:
- `LeetCodeError` kinds (`auth`, `blocked`, `rate_limit`, `server`, `network`, `shape`) match in Tasks 4, 5, 7, 8, 9.
- `withRetry(fn, {sleep, onRetry})` and `makeRetryHandler(dataDir, state)` match in Tasks 5, 8, 9.
- `ingestItems({client, dataDir, items})` returns `{saved, pending}` in Tasks 8 and 9.
- `runBackfill`, `runWatchOnce`, `runWatch` signatures match their call sites in `sync.mjs` (Task 10).
- `atomicWriteText(root, target, text)` is called with the root first in Tasks 3, 11, and 14.
- `readJsonDir` is defined in Task 3 and used in Tasks 12 and 14.
- Store exports used by `policy.mjs` (`appendEvent`, `redact`, `saveRawError`, `writeState`) all exist in Task 3.
- The test helper `COOKIES` is used in Tasks 8 and 10. The unused import in Task 8 is noted in that task.

**Known gaps, by design:**
- The `UNVERIFIED` constants can only be confirmed against the real site. Until Task 16 passes, every test proves the code matches the assumed shapes, not LeetCode's real API.
- The expired-cookie response (401 vs 403 vs GraphQL error) is not yet observed. Task 16 Step 3 keeps it open.

## Open Decisions

These need your answer. They do not block Phase 1.

1. **Git.** The folder is not a repo, so commits are replaced by checkpoints. Do you want `git init` at some point? If yes, `data/` must be git-ignored first.
2. **Execution style.** This plan has 18 tasks. Subagent-driven gives each task a fresh implementer plus a review pass, so about 36 agent runs at minimum. Inline execution in batches, one batch per phase, uses far fewer. Inline is my recommendation for the budget.
3. **Scope.** The poller and the brain builder are separable. You could ship Phase 1 and Phase 2's poller first, and leave the brain for later.
