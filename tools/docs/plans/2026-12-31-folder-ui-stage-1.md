# Folder UI, Stage 1 (Foundation and Progress) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A read-only, live, zero-dependency local web UI for the journey folder, with the server, the readers, the always-visible sync status strip, and the Progress tab.

**Architecture:** A thin `node:http` server on `127.0.0.1` calls read-only readers (`tools/ui/lib/`) through a pure `handle()` function, so almost everything is testable without a socket. Page rendering is pure string-building (`public/render.mjs`) that Node and the browser both import, so escaping and layout logic are unit-tested. Live updates use Server-Sent Events fed by one recursive `fs.watch`.

**Tech Stack:** Node 26 (`/opt/homebrew/bin/node`), `node:http`, `node:fs`, `node:test`, plain HTML/CSS/ES modules. No npm dependencies, no `package.json`, no build step.

**Spec:** `/Users/mullaguri.thanuj/leetcode/tools/docs/specs/2026-12-31-folder-ui-design.md`

## Scope of this plan

Stage 1 of 3 from the spec: the server, the readers, the status strip, the live stream, the Progress tab, the first `progress.json`, and the `CLAUDE.md` changes. **Not in this plan:** the Problems tab (stage 2), the Brain tab and the `- draft:` parser test (stage 3), the markdown renderer (stage 2, it is only needed for notes), `/api/problems`, `/api/submissions/<id>` and `/api/brain`. In this stage those routes answer 404.

## Global Constraints

- Node ES modules (`.mjs`), no npm dependencies, no `package.json`, no build step.
- Listens on `127.0.0.1` only (default port 4173, `UI_PORT` overrides). Requests whose `Host` header is not `localhost` or `127.0.0.1` get 421. No CORS headers. No cookies.
- GET and HEAD only; anything else is 405.
- Read-only: no module under `tools/ui/` imports a file-writing function (a test enforces it). `assertInside` from `tools/sync/store.mjs` is the only import allowed from that module.
- Routes are named; no file path ever comes from the request. Static files are resolved with `assertInside` against `tools/ui/public/`.
- Everything rendered from files is untrusted and escaped. The page uses no inline `style=` and no inline event-handler attributes (the Content-Security-Policy forbids them).
- Verdicts always carry text and a symbol, never color alone. Light and dark mode follow `prefers-color-scheme`.
- `data/errors/` raw dumps and the credentials file are never read or served. Nothing under `data/` is ever written.
- The sandbox blocks listening sockets (`listen EPERM`). Tests that open a port live in `server.test.mjs` only, and the user runs them.
- Every command uses absolute paths. Commit locally with the repo-local identity already set; no AI attribution in commit messages.
- Test command: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs"`.

## File Structure

```
tools/ui/
  server.mjs               createServer(), start-up when run directly
  lib/
    safe-read.mjs          readJsonFile, readJsonCached, readTextFile, reasonFor
    status.mjs             readStatus
    alerts.mjs             readAlerts
    progress.mjs           validateProgress, readProgress
    journey.mjs            parseJourney, readJourney
    recent.mjs             readRecentSubmissions
    overview.mjs           localDate, readOverview
    handler.mjs            createHandler -> handle({ method, url, headers })
    stream.mjs             areaFor, createStream
  public/
    index.html
    styles.css
    app.mjs                browser entry: fetch, EventSource, draw
    levels.mjs             levelWidth, overallPercent, weakest, isOverdue
    render.mjs             escapeHtml, statusSummary, render* functions
  test/
    support/journey-fixture.mjs
    levels.test.mjs  safe-read.test.mjs  status.test.mjs  alerts.test.mjs
    progress.test.mjs  journey.test.mjs  recent.test.mjs  overview.test.mjs
    handler.test.mjs  stream.test.mjs  render.test.mjs  no-writes.test.mjs
    server.test.mjs        opens a port: the user runs it
progress.json              repo root, first version written in Task 8
```

---

### Task 1: Page-logic helpers and the test fixture

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/levels.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/support/journey-fixture.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/levels.test.mjs`

**Interfaces:**
- Produces: `levelWidth(level, width = 100) -> number`, `overallPercent(subskills) -> number`, `weakest(subskills) -> subskill | null`, `isOverdue(due, today) -> boolean`, `makeJourney() -> { root, put(relPath, content) -> absPath }`.

- [ ] **Step 1: Write the fixture helper and the failing test**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/support/journey-fixture.mjs`

```js
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// A throwaway journey folder. put() writes a file (objects become pretty JSON) and returns its path.
export function makeJourney() {
  const root = mkdtempSync(join(tmpdir(), 'lcj-ui-'));
  const put = (rel, content) => {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
    return full;
  };
  return { root, put };
}
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/levels.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOverdue, levelWidth, overallPercent, weakest } from '../public/levels.mjs';

test('levelWidth scales a 0-5 level to the bar width and clamps outside the range', () => {
  assert.equal(levelWidth(0), 0);
  assert.equal(levelWidth(3), 60);
  assert.equal(levelWidth(5), 100);
  assert.equal(levelWidth(4, 50), 40);
  assert.equal(levelWidth(-2), 0);
  assert.equal(levelWidth(9), 100);
});

test('overallPercent is the sum of levels over the maximum, rounded', () => {
  const levels = [4, 4, 3, 3, 3, 2].map((level) => ({ level }));
  assert.equal(overallPercent(levels), 63);
  assert.equal(overallPercent([]), 0);
});

test('weakest returns the first subskill with the lowest level, or null', () => {
  const skills = [{ name: 'a', level: 3 }, { name: 'b', level: 2 }, { name: 'c', level: 2 }];
  assert.equal(weakest(skills).name, 'b');
  assert.equal(weakest([]), null);
});

test('isOverdue compares ISO dates and ignores a missing due date', () => {
  assert.equal(isOverdue('2027-01-02', '2027-01-03'), true);
  assert.equal(isOverdue('2027-01-03', '2027-01-03'), false);
  assert.equal(isOverdue(null, '2027-01-03'), false);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/levels.test.mjs"`
Expected: FAIL, `Cannot find module '.../public/levels.mjs'`.

- [ ] **Step 3: Write the minimal implementation**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/levels.mjs`

```js
export const MAX_LEVEL = 5;

// Width of the filled part of a bar, for a level on the 0-5 scale.
export function levelWidth(level, width = 100) {
  const clamped = Math.min(Math.max(Number(level), 0), MAX_LEVEL);
  return Math.round((clamped / MAX_LEVEL) * width);
}

export function overallPercent(subskills) {
  if (subskills.length === 0) return 0;
  const sum = subskills.reduce((total, s) => total + s.level, 0);
  return Math.round((sum / (MAX_LEVEL * subskills.length)) * 100);
}

// The first subskill with the lowest level; ties keep the earlier one.
export function weakest(subskills) {
  if (subskills.length === 0) return null;
  return subskills.reduce((low, s) => (s.level < low.level ? s : low));
}

// ISO dates (YYYY-MM-DD) compare correctly as strings. A missing date is never overdue.
export function isOverdue(due, today) {
  return typeof due === 'string' && due < today;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/levels.test.mjs"`
Expected: `ℹ pass 4`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: page-logic helpers and the journey test fixture"
```

---

### Task 2: Safe readers, sync status and alerts

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/safe-read.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/status.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/alerts.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/safe-read.test.mjs`, `status.test.mjs`, `alerts.test.mjs`

**Interfaces:**
- Consumes: `makeJourney` (Task 1).
- Produces:
  - `reasonFor(err) -> string`
  - `readJsonFile(path) -> { ok: true, value } | { ok: false, reason }` (retries once on a parse failure)
  - `readJsonCached(path)` same shape; returns the same object while the file's mtime is unchanged. Callers must not mutate the result.
  - `readTextFile(path) -> { ok: true, value: string } | { ok: false, reason }`
  - `readStatus(journeyRoot, now = Date.now()) -> { ok: true, status, backfillComplete, lastPollAt, lastPollAgeSec, lastErrorKind, pending } | { ok: false, reason }`
  - `readAlerts(journeyRoot, now = Date.now(), windowMs = 86400000, limit = 5) -> { ok: true, alerts: [{ at, type, detail }] } | { ok: false, reason }` (newest first)

- [ ] **Step 1: Write the failing tests**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/safe-read.test.mjs`

```js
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
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/status.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readStatus } from '../lib/status.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

const STATE = {
  status: 'ok',
  backfill: { complete: true, cursor: 0 },
  pending: [{ id: '1' }],
  lastPollAt: '2026-12-31T10:00:00.000Z',
  lastError: null,
};

test('readStatus summarises state.json', () => {
  const { root, put } = makeJourney();
  put('data/state.json', STATE);
  const now = Date.parse('2026-12-31T10:00:31.000Z');
  assert.deepEqual(readStatus(root, now), {
    ok: true,
    status: 'ok',
    backfillComplete: true,
    lastPollAt: '2026-12-31T10:00:00.000Z',
    lastPollAgeSec: 31,
    lastErrorKind: null,
    pending: 1,
  });
});

test('readStatus reports the last error kind and a null age before the first poll', () => {
  const { root, put } = makeJourney();
  put('data/state.json', { ...STATE, lastPollAt: null, lastError: { kind: 'network' } });
  const s = readStatus(root, Date.now());
  assert.equal(s.lastErrorKind, 'network');
  assert.equal(s.lastPollAgeSec, null);
});

test('readStatus reports a missing state.json as not ok', () => {
  const { root } = makeJourney();
  assert.deepEqual(readStatus(root), { ok: false, reason: 'file not found' });
});
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/alerts.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readAlerts } from '../lib/alerts.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

const LOG = [
  '2026-12-31T10:00:00.000Z\tSUBMISSION\t1\ttwo-sum\tAccepted',
  '2026-12-31T11:00:00.000Z\tBRAIN_ERROR\t-\t-\tbrain rebuild failed: disk full',
  '2026-12-29T11:00:00.000Z\tAUTH_EXPIRED\t-\t-\told',
  '',
].join('\n');

test('readAlerts returns recent alert events only, newest first', () => {
  const { root, put } = makeJourney();
  put('data/events.log', LOG);
  const now = Date.parse('2026-12-31T12:00:00.000Z');
  assert.deepEqual(readAlerts(root, now), {
    ok: true,
    alerts: [{ at: '2026-12-31T11:00:00.000Z', type: 'BRAIN_ERROR', detail: 'brain rebuild failed: disk full' }],
  });
});

test('readAlerts keeps at most the limit, newest first', () => {
  const { root, put } = makeJourney();
  const lines = [1, 2, 3].map((n) => `2026-12-31T0${n}:00:00.000Z\tPOLL_ERROR\t-\t-\te${n}`);
  put('data/events.log', lines.join('\n'));
  const now = Date.parse('2026-12-31T12:00:00.000Z');
  assert.deepEqual(readAlerts(root, now, 86400000, 2).alerts.map((a) => a.detail), ['e3', 'e2']);
});

test('readAlerts reports a missing log as not ok', () => {
  const { root } = makeJourney();
  assert.deepEqual(readAlerts(root), { ok: false, reason: 'file not found' });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/safe-read.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/status.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/alerts.test.mjs"`
Expected: FAIL, `Cannot find module` for each lib file.

- [ ] **Step 3: Write the minimal implementation**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/safe-read.mjs`

```js
import { readFileSync, statSync } from 'node:fs';

export function reasonFor(err) {
  return err.code === 'ENOENT' ? 'file not found' : `cannot read: ${err.code ?? err.message}`;
}

// One more try after a parse failure: the poller writes atomically, but a read can still race a rename.
export function readJsonFile(path) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let text;
    try {
      text = readFileSync(path, 'utf8');
    } catch (err) {
      return { ok: false, reason: reasonFor(err) };
    }
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch {
      // fall through and try once more
    }
  }
  return { ok: false, reason: 'not valid JSON' };
}

export function readTextFile(path) {
  try {
    return { ok: true, value: readFileSync(path, 'utf8') };
  } catch (err) {
    return { ok: false, reason: reasonFor(err) };
  }
}

const cache = new Map();

// Same result object while the file's modification time is unchanged. Callers must not mutate it.
export function readJsonCached(path) {
  let mtimeMs;
  try {
    mtimeMs = statSync(path).mtimeMs;
  } catch (err) {
    cache.delete(path);
    return { ok: false, reason: reasonFor(err) };
  }
  const hit = cache.get(path);
  if (hit && hit.mtimeMs === mtimeMs) return hit.result;
  const result = readJsonFile(path);
  if (result.ok) cache.set(path, { mtimeMs, result });
  return result;
}
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/status.mjs`

```js
import { join } from 'node:path';
import { readJsonFile } from './safe-read.mjs';

export function readStatus(journeyRoot, now = Date.now()) {
  const r = readJsonFile(join(journeyRoot, 'data', 'state.json'));
  if (!r.ok) return { ok: false, reason: r.reason };
  const s = r.value;
  const polled = s.lastPollAt ? Date.parse(s.lastPollAt) : Number.NaN;
  return {
    ok: true,
    status: s.status ?? 'unknown',
    backfillComplete: Boolean(s.backfill?.complete),
    lastPollAt: s.lastPollAt ?? null,
    lastPollAgeSec: Number.isNaN(polled) ? null : Math.max(0, Math.round((now - polled) / 1000)),
    lastErrorKind: s.lastError?.kind ?? null,
    pending: Array.isArray(s.pending) ? s.pending.length : 0,
  };
}
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/alerts.mjs`

```js
import { join } from 'node:path';
import { readTextFile } from './safe-read.mjs';

const ALERT_TYPES = new Set(['AUTH_EXPIRED', 'SHAPE_ERROR', 'POLL_ERROR', 'BRAIN_ERROR']);

// events.log lines are: <iso time> TAB <type> TAB <submission id> TAB <slug> TAB <detail>.
export function readAlerts(journeyRoot, now = Date.now(), windowMs = 24 * 3600 * 1000, limit = 5) {
  const r = readTextFile(join(journeyRoot, 'data', 'events.log'));
  if (!r.ok) return { ok: false, reason: r.reason };
  const alerts = [];
  for (const line of r.value.split('\n')) {
    const [at, type, , , detail = ''] = line.split('\t');
    if (!ALERT_TYPES.has(type)) continue;
    const time = Date.parse(at);
    if (Number.isNaN(time) || now - time > windowMs) continue;
    alerts.push({ at, type, detail });
  }
  return { ok: true, alerts: alerts.slice(-limit).reverse() };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/safe-read.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/status.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/alerts.test.mjs"`
Expected: `ℹ pass 11`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: safe readers, sync status and alerts"
```

---

### Task 3: The progress reader

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/progress.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/progress.test.mjs`

**Interfaces:**
- Consumes: `readJsonCached`, `readTextFile` (Task 2), `makeJourney` (Task 1).
- Produces:
  - `validateProgress(value) -> string | null` (the first problem found, or null)
  - `readProgress(journeyRoot) -> { ok: true, progress: { savedAt, goal, topics: [{ id, slug, title, target, subskills: [{ name, level, note }], evidence, misconceptions }], reviewQueue: [{ due, topic, item }] } } | { ok: false, reason, fallbackText }` where `fallbackText` is the text of `skill-map.md` or null.

- [ ] **Step 1: Write the failing test**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/progress.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readProgress, validateProgress } from '../lib/progress.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

const VALID = {
  savedAt: '2026-12-31',
  goal: 'pattern mastery',
  topics: [
    {
      id: '1',
      title: 'Two Sum',
      subskills: [{ name: 'Hash-map idea', level: 4 }, { name: 'Overflow', level: 2, note: 'weak' }],
    },
  ],
  reviewQueue: [
    { due: '2027-01-03', topic: '1', item: 'Re-derive it' },
    { due: null, item: 'No date set' },
  ],
};

test('readProgress returns a normalised copy with defaults filled in', () => {
  const { root, put } = makeJourney();
  put('progress.json', VALID);
  const r = readProgress(root);
  assert.equal(r.ok, true);
  const topic = r.progress.topics[0];
  assert.equal(topic.target, 4);
  assert.deepEqual(topic.evidence, []);
  assert.deepEqual(topic.misconceptions, []);
  assert.equal(topic.slug, null);
  assert.deepEqual(topic.subskills[0], { name: 'Hash-map idea', level: 4, note: null });
  assert.deepEqual(r.progress.reviewQueue[1], { due: null, topic: null, item: 'No date set' });
});

test('readProgress falls back to skill-map.md text when progress.json is missing', () => {
  const { root, put } = makeJourney();
  put('skill-map.md', '# Skill map\nlevels here');
  const r = readProgress(root);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'progress.json has not been written yet');
  assert.equal(r.fallbackText, '# Skill map\nlevels here');
});

test('readProgress reports invalid content with a reason and still offers the fallback', () => {
  const { root, put } = makeJourney();
  put('progress.json', { topics: [{ id: '1', title: 'T', subskills: [{ name: 'x', level: 9 }] }] });
  const r = readProgress(root);
  assert.equal(r.ok, false);
  assert.match(r.reason, /level must be an integer 0-5/);
  assert.equal(r.fallbackText, null);
});

test('validateProgress names the first problem it finds', () => {
  assert.equal(validateProgress(VALID), null);
  assert.equal(validateProgress(null), 'not an object');
  assert.equal(validateProgress({}), 'topics must be an array');
  assert.match(validateProgress({ topics: [{ id: 1, title: 'x', subskills: [] }] }), /needs string id and title/);
  assert.match(validateProgress({ topics: [], reviewQueue: [{ item: 'x', due: '3 Jan' }] }), /due must be YYYY-MM-DD or null/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/progress.test.mjs"`
Expected: FAIL, `Cannot find module '.../lib/progress.mjs'`.

- [ ] **Step 3: Write the minimal implementation**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/progress.mjs`

```js
import { join } from 'node:path';
import { readJsonCached, readTextFile } from './safe-read.mjs';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_TARGET = 4;

export function validateProgress(p) {
  if (!p || typeof p !== 'object') return 'not an object';
  if (!Array.isArray(p.topics)) return 'topics must be an array';
  for (const [i, t] of p.topics.entries()) {
    if (typeof t.id !== 'string' || typeof t.title !== 'string') return `topics[${i}] needs string id and title`;
    if (!Array.isArray(t.subskills)) return `topics[${i}].subskills must be an array`;
    for (const [j, s] of t.subskills.entries()) {
      if (typeof s.name !== 'string') return `topics[${i}].subskills[${j}] needs a name`;
      if (!Number.isInteger(s.level) || s.level < 0 || s.level > 5) {
        return `topics[${i}].subskills[${j}].level must be an integer 0-5`;
      }
    }
  }
  const queue = p.reviewQueue ?? [];
  if (!Array.isArray(queue)) return 'reviewQueue must be an array';
  for (const [i, q] of queue.entries()) {
    if (typeof q.item !== 'string') return `reviewQueue[${i}] needs an item`;
    if (q.due !== null && !(typeof q.due === 'string' && DATE.test(q.due))) {
      return `reviewQueue[${i}].due must be YYYY-MM-DD or null`;
    }
  }
  return null;
}

function fallbackText(journeyRoot) {
  const t = readTextFile(join(journeyRoot, 'skill-map.md'));
  return t.ok ? t.value : null;
}

export function readProgress(journeyRoot) {
  const r = readJsonCached(join(journeyRoot, 'progress.json'));
  if (!r.ok) {
    const reason = r.reason === 'file not found' ? 'progress.json has not been written yet' : `progress.json: ${r.reason}`;
    return { ok: false, reason, fallbackText: fallbackText(journeyRoot) };
  }
  const problem = validateProgress(r.value);
  if (problem) return { ok: false, reason: `progress.json: ${problem}`, fallbackText: fallbackText(journeyRoot) };
  const p = r.value;
  return {
    ok: true,
    progress: {
      savedAt: p.savedAt ?? null,
      goal: p.goal ?? null,
      topics: p.topics.map((t) => ({
        id: t.id,
        slug: t.slug ?? null,
        title: t.title,
        target: Number.isInteger(t.target) ? t.target : DEFAULT_TARGET,
        subskills: t.subskills.map((s) => ({ name: s.name, level: s.level, note: s.note ?? null })),
        evidence: t.evidence ?? [],
        misconceptions: t.misconceptions ?? [],
      })),
      reviewQueue: (p.reviewQueue ?? []).map((q) => ({ due: q.due, topic: q.topic ?? null, item: q.item })),
    },
  };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/progress.test.mjs"`
Expected: `ℹ pass 4`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: progress.json reader with validation and a skill-map.md fallback"
```

---

### Task 4: Journey timeline and recent submissions

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/journey.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/recent.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/journey.test.mjs`, `recent.test.mjs`

**Interfaces:**
- Consumes: `readTextFile`, `readJsonCached`, `reasonFor` (Task 2), `makeJourney` (Task 1).
- Produces:
  - `parseJourney(text) -> [{ heading, date, title, outcome }]` newest first; `outcome` is the text of the `**Outcome:**` paragraph (at most 240 characters) or null.
  - `readJourney(journeyRoot) -> { ok: true, entries } | { ok: false, reason }`
  - `readRecentSubmissions(journeyRoot, limit = 10) -> { ok: true, skipped, items: [{ id, slug, title, verdict, passed, total, runtimeDisplay, at }] } | { ok: false, reason }` newest first; `verdict` is `'Pending'` when the record has no verdict text; `at` is an ISO time or null.

- [ ] **Step 1: Write the failing tests**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/journey.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseJourney, readJourney } from '../lib/journey.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

const SAMPLE = [
  '# LeetCode journey',
  '',
  'Chronological log.',
  '',
  '## 2026-12-31: Two Sum (#1), first tutored session',
  '',
  '**Worked on:** arrays.',
  '',
  '**Outcome:** Accepted on the first real submission',
  '(2228807144, 66/66, 2 ms). A second Accepted followed.',
  '',
  '**What was hard:**',
  '- something',
  '',
  '## 2026-12-31 (second problem): LeetCode 3942, Minimum Operations',
  '',
  '**Outcome:** Five submissions.',
  '',
].join('\n');

test('parseJourney returns the entries newest first, with date, title and outcome', () => {
  const entries = parseJourney(SAMPLE);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0], {
    heading: '2026-12-31 (second problem): LeetCode 3942, Minimum Operations',
    date: '2026-12-31',
    title: '(second problem): LeetCode 3942, Minimum Operations',
    outcome: 'Five submissions.',
  });
  assert.equal(entries[1].title, 'Two Sum (#1), first tutored session');
  assert.equal(
    entries[1].outcome,
    'Accepted on the first real submission (2228807144, 66/66, 2 ms). A second Accepted followed.',
  );
});

test('parseJourney truncates a long outcome and returns null when there is none', () => {
  const long = `## 2026-01-01: A\n\n**Outcome:** ${'x'.repeat(300)}\n\n## 2026-01-02: B\n\nno outcome here\n`;
  const [b, a] = parseJourney(long);
  assert.equal(a.outcome.length, 240);
  assert.ok(a.outcome.endsWith('...'));
  assert.equal(b.outcome, null);
});

test('readJourney reads JOURNEY.md or reports why it cannot', () => {
  const { root, put } = makeJourney();
  assert.deepEqual(readJourney(root), { ok: false, reason: 'file not found' });
  put('JOURNEY.md', SAMPLE);
  assert.equal(readJourney(root).entries.length, 2);
});
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/recent.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readRecentSubmissions } from '../lib/recent.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

test('readRecentSubmissions returns summaries newest first and counts unreadable files', () => {
  const { root, put } = makeJourney();
  put('data/problems/two-sum.json', { titleSlug: 'two-sum', title: 'Two Sum' });
  put('data/submissions/10.json', {
    id: '10', titleSlug: 'two-sum', statusDisplay: 'Accepted', timestamp: '1000',
    totalCorrect: 66, totalTestcases: 66, runtimeDisplay: '2 ms', code: 'class Solution {}',
  });
  put('data/submissions/20.json', {
    id: '20', titleSlug: 'two-sum', statusDisplay: 'Wrong Answer', timestamp: '2000',
    totalCorrect: 1, totalTestcases: 66, runtimeDisplay: 'N/A',
  });
  put('data/submissions/30.json', '{ broken');
  put('data/submissions/20.java', 'ignored: not a .json record');

  const r = readRecentSubmissions(root, 10);
  assert.equal(r.ok, true);
  assert.equal(r.skipped, 1);
  assert.deepEqual(r.items[0], {
    id: '20', slug: 'two-sum', title: 'Two Sum', verdict: 'Wrong Answer',
    passed: 1, total: 66, runtimeDisplay: 'N/A', at: '1970-01-01T00:33:20.000Z',
  });
  assert.equal(r.items[1].id, '10');
  assert.ok(!('code' in r.items[1]));
});

test('readRecentSubmissions respects the limit, labels a missing verdict Pending and survives an unknown problem', () => {
  const { root, put } = makeJourney();
  put('data/submissions/1.json', { id: '1', titleSlug: 'mystery', statusDisplay: '', timestamp: '5' });
  put('data/submissions/2.json', { id: '2', titleSlug: 'mystery', statusDisplay: 'Accepted', timestamp: '6' });
  const r = readRecentSubmissions(root, 1);
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].id, '2');
  assert.equal(r.items[0].title, 'mystery');
  const all = readRecentSubmissions(root, 5);
  assert.equal(all.items[1].verdict, 'Pending');
});

test('readRecentSubmissions reports a missing folder as not ok', () => {
  const { root } = makeJourney();
  assert.deepEqual(readRecentSubmissions(root), { ok: false, reason: 'file not found' });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/journey.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/recent.test.mjs"`
Expected: FAIL, `Cannot find module` for each lib file.

- [ ] **Step 3: Write the minimal implementation**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/journey.mjs`

```js
import { join } from 'node:path';
import { readTextFile } from './safe-read.mjs';

const OUTCOME_MAX = 240;

function extractOutcome(lines) {
  const start = lines.findIndex((l) => l.startsWith('**Outcome:**'));
  if (start < 0) return null;
  const parts = [];
  for (let i = start; i < lines.length && lines[i].trim() !== ''; i += 1) parts.push(lines[i].trim());
  const text = parts.join(' ').replace(/^\*\*Outcome:\*\*\s*/, '').replace(/\s+/g, ' ');
  return text.length > OUTCOME_MAX ? `${text.slice(0, OUTCOME_MAX - 3)}...` : text;
}

// JOURNEY.md is chronological with one "## " heading per entry; the UI shows newest first.
export function parseJourney(text) {
  const sections = [];
  let current = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) {
      if (current) sections.push(current);
      current = { heading: line.slice(3).trim(), lines: [] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) sections.push(current);
  return sections
    .map(({ heading, lines }) => ({
      heading,
      date: heading.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? null,
      title: heading.replace(/^\d{4}-\d{2}-\d{2}\s*:?\s*/, ''),
      outcome: extractOutcome(lines),
    }))
    .reverse();
}

export function readJourney(journeyRoot) {
  const r = readTextFile(join(journeyRoot, 'JOURNEY.md'));
  return r.ok ? { ok: true, entries: parseJourney(r.value) } : { ok: false, reason: r.reason };
}
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/recent.mjs`

```js
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readJsonCached, reasonFor } from './safe-read.mjs';

const SLUG = /^[a-z0-9-]+$/;

function problemTitle(journeyRoot, slug) {
  if (typeof slug !== 'string' || !SLUG.test(slug)) return slug ?? '';
  const r = readJsonCached(join(journeyRoot, 'data', 'problems', `${slug}.json`));
  return r.ok && typeof r.value.title === 'string' ? r.value.title : slug;
}

function summarise(journeyRoot, s) {
  const seconds = Number(s.timestamp);
  return {
    id: String(s.id),
    slug: s.titleSlug ?? null,
    title: problemTitle(journeyRoot, s.titleSlug),
    verdict: s.statusDisplay || 'Pending',
    passed: s.totalCorrect ?? null,
    total: s.totalTestcases ?? null,
    runtimeDisplay: s.runtimeDisplay ?? null,
    at: Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toISOString() : null,
  };
}

// Summaries only: the code is never included. Files that cannot be read are counted, not fatal.
export function readRecentSubmissions(journeyRoot, limit = 10) {
  const dir = join(journeyRoot, 'data', 'submissions');
  let names;
  try {
    names = readdirSync(dir).filter((n) => /^\d+\.json$/.test(n));
  } catch (err) {
    return { ok: false, reason: reasonFor(err) };
  }
  const records = [];
  let skipped = 0;
  for (const name of names) {
    const r = readJsonCached(join(dir, name));
    if (r.ok && r.value && typeof r.value === 'object') records.push(r.value);
    else skipped += 1;
  }
  records.sort((a, b) => Number(b.timestamp ?? 0) - Number(a.timestamp ?? 0));
  return { ok: true, skipped, items: records.slice(0, limit).map((s) => summarise(journeyRoot, s)) };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/journey.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/recent.test.mjs"`
Expected: `ℹ pass 6`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: journey timeline and recent submissions readers"
```

---

### Task 5: Overview, the request handler and the read-only guard

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/overview.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/handler.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/overview.test.mjs`, `handler.test.mjs`, `no-writes.test.mjs`

**Interfaces:**
- Consumes: `readStatus`, `readAlerts`, `readProgress`, `readJourney`, `readRecentSubmissions` (Tasks 2-4); `assertInside(root, target)` from `/Users/mullaguri.thanuj/leetcode/tools/sync/store.mjs`; `makeJourney`.
- Produces:
  - `localDate(now) -> 'YYYY-MM-DD'` (local calendar date)
  - `readOverview(journeyRoot, now = Date.now()) -> { generatedAt, today, status, alerts, progress, journey, recent }`; each part is `{ ok, ... }` and a failing part never breaks the others.
  - `createHandler({ journeyRoot, publicDir, now = Date.now }) -> handle({ method, url, headers }) -> { status, headers, body }`. `body` is a string or Buffer. `/api/stream` returns `{ status: 200, headers, body: '', stream: true }`; the server wires the socket.

- [ ] **Step 1: Write the failing tests**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/overview.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localDate, readOverview } from '../lib/overview.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

test('readOverview combines every panel, and one failing panel does not break the others', () => {
  const { root, put } = makeJourney();
  put('data/state.json', { status: 'ok', backfill: { complete: true }, pending: [], lastPollAt: '2026-12-31T11:59:30.000Z', lastError: null });
  put('JOURNEY.md', '## 2026-12-31: A\n\n**Outcome:** x.\n');
  const o = readOverview(root, Date.parse('2026-12-31T12:00:00.000Z'));
  assert.equal(o.generatedAt, '2026-12-31T12:00:00.000Z');
  assert.match(o.today, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(o.status.ok, true);
  assert.equal(o.status.lastPollAgeSec, 30);
  assert.equal(o.journey.ok, true);
  assert.equal(o.progress.ok, false); // progress.json not written
  assert.equal(o.recent.ok, false); // no submissions folder
  assert.equal(o.alerts.ok, false); // no events log
});

test('localDate formats the local calendar date', () => {
  assert.equal(localDate(new Date(2026, 11, 31, 23, 59).getTime()), '2026-12-31');
  assert.equal(localDate(new Date(2027, 0, 3, 0, 5).getTime()), '2027-01-03');
});
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createHandler } from '../lib/handler.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

const GOOD = { host: '127.0.0.1:4173' };

function setup() {
  const { root, put } = makeJourney();
  put('public/index.html', '<!doctype html><title>journey</title>');
  put('public/app.mjs', 'export {};');
  put('public/notes.txt', 'not an allowed type');
  put('secret.txt', 'top secret');
  put('data/state.json', { status: 'ok', backfill: { complete: true }, pending: [], lastPollAt: '2026-12-31T11:59:30.000Z', lastError: null });
  const handle = createHandler({
    journeyRoot: root,
    publicDir: join(root, 'public'),
    now: () => Date.parse('2026-12-31T12:00:00.000Z'),
  });
  return { handle };
}

const get = (handle, url, headers = GOOD) => handle({ method: 'GET', url, headers });

test('GET /api/overview returns JSON with the security headers', () => {
  const { handle } = setup();
  const r = get(handle, '/api/overview');
  assert.equal(r.status, 200);
  assert.equal(r.headers['Content-Type'], 'application/json; charset=utf-8');
  assert.equal(r.headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(r.headers['Cache-Control'], 'no-store');
  assert.match(r.headers['Content-Security-Policy'], /default-src 'self'/);
  const body = JSON.parse(r.body);
  assert.equal(body.status.ok, true);
  assert.equal(body.progress.ok, false);
});

test('GET / serves index.html and static files get their content type', () => {
  const { handle } = setup();
  const index = get(handle, '/');
  assert.equal(index.status, 200);
  assert.equal(index.headers['Content-Type'], 'text/html; charset=utf-8');
  assert.match(index.body.toString(), /<title>journey<\/title>/);
  assert.equal(get(handle, '/app.mjs').headers['Content-Type'], 'text/javascript; charset=utf-8');
});

test('HEAD is allowed and other methods get 405 with an Allow header', () => {
  const { handle } = setup();
  assert.equal(handle({ method: 'HEAD', url: '/', headers: GOOD }).status, 200);
  const post = handle({ method: 'POST', url: '/api/overview', headers: GOOD });
  assert.equal(post.status, 405);
  assert.equal(post.headers.Allow, 'GET, HEAD');
});

test('a Host header that is not localhost or 127.0.0.1 gets 421', () => {
  const { handle } = setup();
  assert.equal(get(handle, '/', { host: 'evil.example' }).status, 421);
  assert.equal(get(handle, '/', { host: 'evil.example:4173' }).status, 421);
  assert.equal(get(handle, '/', {}).status, 421);
  assert.equal(get(handle, '/', { host: 'localhost:4173' }).status, 200);
});

test('path tricks never reach files outside public/', () => {
  const { handle } = setup();
  for (const url of ['/../secret.txt', '/..%2fsecret.txt', '/%2e%2e/secret.txt', '/..%5csecret.txt', '/%00']) {
    const r = get(handle, url);
    assert.notEqual(r.status, 200, url);
    assert.doesNotMatch(String(r.body), /top secret/, url);
  }
});

test('unknown routes, disallowed extensions and the stage-2 routes answer 404', () => {
  const { handle } = setup();
  assert.equal(get(handle, '/nope.css').status, 404);
  assert.equal(get(handle, '/notes.txt').status, 404);
  assert.equal(get(handle, '/api/submissions/1').status, 404);
  assert.equal(get(handle, '/api/problems').status, 404);
  assert.equal(get(handle, '/api/brain').status, 404);
});

test('/api/stream hands the socket to the server', () => {
  const { handle } = setup();
  const r = get(handle, '/api/stream');
  assert.equal(r.status, 200);
  assert.equal(r.stream, true);
});
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/no-writes.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const WRITE_NAMES = new Set([
  'writeFile', 'writeFileSync', 'appendFile', 'appendFileSync', 'createWriteStream', 'mkdir', 'mkdirSync',
  'rm', 'rmSync', 'rmdir', 'rmdirSync', 'unlink', 'unlinkSync', 'rename', 'renameSync', 'copyFile',
  'copyFileSync', 'truncate', 'truncateSync', 'symlink', 'symlinkSync', 'chmod', 'chmodSync', 'utimes',
  'utimesSync', 'open', 'openSync',
]);
const STORE_ALLOWED = new Set(['assertInside']);
const FS_MODULES = new Set(['fs', 'node:fs', 'fs/promises', 'node:fs/promises']);
const IMPORT = /import\s+(\*\s+as\s+\w+|\{[^}]*\}|\w+)\s+from\s+'([^']+)'/g;

const namesIn = (braces) =>
  braces.slice(1, -1).split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean);

export function findOffences(text, file) {
  const offences = [];
  for (const [, what, from] of text.matchAll(IMPORT)) {
    if (FS_MODULES.has(from)) {
      if (!what.startsWith('{')) {
        offences.push(`${file}: "${what}" from ${from} (name the imports)`);
        continue;
      }
      for (const name of namesIn(what)) if (WRITE_NAMES.has(name)) offences.push(`${file}: ${name} from ${from}`);
    }
    if (from.endsWith('/store.mjs') && what.startsWith('{')) {
      for (const name of namesIn(what)) if (!STORE_ALLOWED.has(name)) offences.push(`${file}: ${name} from ${from}`);
    }
  }
  return offences;
}

function sources(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'test') out.push(...sources(path));
    } else if (entry.name.endsWith('.mjs')) {
      out.push(path);
    }
  }
  return out;
}

test('the guard flags file-writing imports and store.mjs imports other than assertInside', () => {
  assert.deepEqual(findOffences("import { readFileSync, writeFileSync } from 'node:fs';", 'x'), ['x: writeFileSync from node:fs']);
  assert.deepEqual(findOffences("import * as fs from 'node:fs';", 'x'), ['x: "* as fs" from node:fs (name the imports)']);
  assert.deepEqual(findOffences("import { assertInside, appendEvent } from '../../sync/store.mjs';", 'x'), ['x: appendEvent from ../../sync/store.mjs']);
  assert.deepEqual(findOffences("import { readFileSync, statSync, watch } from 'node:fs';", 'x'), []);
});

test('no module under tools/ui imports a file-writing function', () => {
  const files = sources(ROOT);
  assert.ok(files.length > 0);
  const offences = files.flatMap((file) => findOffences(readFileSync(file, 'utf8'), file));
  assert.deepEqual(offences, []);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/overview.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler.test.mjs"`
Expected: FAIL, `Cannot find module` for `overview.mjs` and `handler.mjs`. (`no-writes.test.mjs` already passes: the files exist and none import a writer.)

- [ ] **Step 3: Write the minimal implementation**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/overview.mjs`

```js
import { readAlerts } from './alerts.mjs';
import { readJourney } from './journey.mjs';
import { readProgress } from './progress.mjs';
import { readRecentSubmissions } from './recent.mjs';
import { readStatus } from './status.mjs';

export function localDate(now) {
  const d = new Date(now);
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

// Every part reports { ok, ... } on its own, so one unreadable file only affects its panel.
export function readOverview(journeyRoot, now = Date.now()) {
  return {
    generatedAt: new Date(now).toISOString(),
    today: localDate(now),
    status: readStatus(journeyRoot, now),
    alerts: readAlerts(journeyRoot, now),
    progress: readProgress(journeyRoot),
    journey: readJourney(journeyRoot),
    recent: readRecentSubmissions(journeyRoot, 10),
  };
}
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/handler.mjs`

```js
import { readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { assertInside } from '../../sync/store.mjs';
import { readOverview } from './overview.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};
const TEXT = 'text/plain; charset=utf-8';
const JSON_TYPE = 'application/json; charset=utf-8';
const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};
const HOSTS = new Set(['localhost', '127.0.0.1']);

const reply = (status, headers, body) => ({ status, headers: { ...BASE_HEADERS, ...headers }, body });
const text = (status, body) => reply(status, { 'Content-Type': TEXT }, body);
const notFound = () => text(404, 'Not Found');

function hostnameOf(host) {
  if (typeof host !== 'string' || host === '') return null;
  return host.split(':')[0].toLowerCase();
}

function serveStatic(publicDir, pathname) {
  let rel;
  try {
    rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
  } catch {
    return text(400, 'Bad Request');
  }
  if (rel.includes('\0')) return text(400, 'Bad Request');
  const type = TYPES[extname(rel).toLowerCase()];
  if (!type) return notFound();
  let file;
  try {
    file = assertInside(publicDir, join(publicDir, rel));
  } catch {
    return notFound();
  }
  try {
    if (!statSync(file).isFile()) return notFound();
    return reply(200, { 'Content-Type': type }, readFileSync(file));
  } catch {
    return notFound();
  }
}

// Stage 1 routes: /api/overview, /api/stream and static files. Everything else under /api/ is 404.
export function createHandler({ journeyRoot, publicDir, now = Date.now }) {
  return function handle({ method, url, headers = {} }) {
    if (method !== 'GET' && method !== 'HEAD') return reply(405, { Allow: 'GET, HEAD', 'Content-Type': TEXT }, 'Method Not Allowed');
    if (!HOSTS.has(hostnameOf(headers.host))) return text(421, 'Misdirected Request');
    let pathname;
    try {
      pathname = new URL(url, 'http://localhost').pathname;
    } catch {
      return text(400, 'Bad Request');
    }
    if (pathname === '/api/overview') return reply(200, { 'Content-Type': JSON_TYPE }, JSON.stringify(readOverview(journeyRoot, now())));
    if (pathname === '/api/stream') return { status: 200, headers: BASE_HEADERS, body: '', stream: true };
    if (pathname.startsWith('/api/')) return reply(404, { 'Content-Type': JSON_TYPE }, JSON.stringify({ error: 'not found' }));
    return serveStatic(publicDir, pathname);
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/overview.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/handler.test.mjs" "/Users/mullaguri.thanuj/leetcode/tools/ui/test/no-writes.test.mjs"`
Expected: `ℹ pass 11`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: overview, request handler and the read-only guard"
```

---

### Task 6: Live stream and the server

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/stream.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/server.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/stream.test.mjs` (runs in the sandbox), `/Users/mullaguri.thanuj/leetcode/tools/ui/test/server.test.mjs` (opens a port: the user runs it)

**Interfaces:**
- Consumes: `createHandler` (Task 5), `defaultPaths()` from `/Users/mullaguri.thanuj/leetcode/tools/sync/config.mjs`.
- Produces:
  - `areaFor(relPath) -> 'status' | 'submissions' | 'problems' | 'progress' | 'journey' | 'brain' | null`
  - `createStream({ journeyRoot, heartbeatMs = 30000, debounceMs = 150 }) -> { emit(area), add(res), close() }`. `add(res)` writes the SSE headers, `retry: 3000`, and a hello event, and registers the client. A change sends `data: {"type":"changed","area":"<area>"}`; a heartbeat sends `: ping`.
  - `createServer({ journeyRoot, publicDir, now, stream }) -> { server, stream }`; `DEFAULT_PORT = 4173`.

- [ ] **Step 1: Write the failing tests**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/stream.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { areaFor, createStream } from '../lib/stream.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

class FakeRes extends EventEmitter {
  constructor() {
    super();
    this.chunks = [];
    this.head = null;
    this.ended = false;
  }
  writeHead(status, headers) {
    this.head = { status, headers };
  }
  write(chunk) {
    this.chunks.push(chunk);
    return true;
  }
  end() {
    this.ended = true;
  }
  get text() {
    return this.chunks.join('');
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('areaFor maps watched files to an area and ignores everything else', () => {
  const cases = [
    ['data/state.json', 'status'],
    ['data/events.log', 'status'],
    ['data/submissions/1.json', 'submissions'],
    ['data/problems/two-sum.json', 'problems'],
    ['progress.json', 'progress'],
    ['skill-map.md', 'progress'],
    ['JOURNEY.md', 'journey'],
    ['brain/graph.json', 'brain'],
    ['arrays/easy/0001-two-sum/NOTES.md', 'problems'],
    ['.git/index', null],
    ['tools/sync/watch.mjs', null],
    ['data/errors/x.json', null],
  ];
  for (const [rel, area] of cases) assert.equal(areaFor(rel), area, rel);
});

test('add() sends the SSE headers, a retry hint and a hello event', () => {
  const { root } = makeJourney();
  const stream = createStream({ journeyRoot: root });
  try {
    const res = new FakeRes();
    stream.add(res);
    assert.equal(res.head.status, 200);
    assert.equal(res.head.headers['Content-Type'], 'text/event-stream; charset=utf-8');
    assert.match(res.text, /retry: 3000/);
    assert.match(res.text, /"type":"hello"/);
  } finally {
    stream.close();
  }
});

test('emit() is debounced per area and reaches every client', async () => {
  const { root } = makeJourney();
  const stream = createStream({ journeyRoot: root, debounceMs: 10 });
  try {
    const a = new FakeRes();
    const b = new FakeRes();
    stream.add(a);
    stream.add(b);
    stream.emit('status');
    stream.emit('status');
    stream.emit('brain');
    await sleep(60);
    for (const res of [a, b]) {
      assert.equal(res.text.split('"area":"status"').length - 1, 1);
      assert.equal(res.text.split('"area":"brain"').length - 1, 1);
    }
  } finally {
    stream.close();
  }
});

test('a heartbeat comment is sent on an interval', async () => {
  const { root } = makeJourney();
  const stream = createStream({ journeyRoot: root, heartbeatMs: 15 });
  try {
    const res = new FakeRes();
    stream.add(res);
    await sleep(60);
    assert.match(res.text, /: ping/);
  } finally {
    stream.close();
  }
});

test('close() ends the clients and a closed client is dropped', async () => {
  const { root } = makeJourney();
  const stream = createStream({ journeyRoot: root, debounceMs: 5 });
  const gone = new FakeRes();
  const kept = new FakeRes();
  stream.add(gone);
  stream.add(kept);
  gone.emit('close');
  stream.emit('journey');
  await sleep(40);
  assert.doesNotMatch(gone.text, /"area":"journey"/);
  assert.match(kept.text, /"area":"journey"/);
  stream.close();
  assert.equal(kept.ended, true);
});
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/server.test.mjs`

```js
// These tests open a real port. The sandbox blocks listening (listen EPERM), so the user runs them:
//   node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/server.test.mjs"
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { join } from 'node:path';
import { createServer } from '../server.mjs';
import { makeJourney } from './support/journey-fixture.mjs';

async function start() {
  const { root, put } = makeJourney();
  put('public/index.html', '<!doctype html><title>journey</title>');
  put('data/state.json', { status: 'ok', backfill: { complete: true }, pending: [], lastPollAt: new Date().toISOString(), lastError: null });
  const { server, stream } = createServer({ journeyRoot: root, publicDir: join(root, 'public') });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  } catch (err) {
    stream.close(); // nothing may keep the process alive when listening fails (for example listen EPERM)
    throw err;
  }
  const port = server.address().port;
  const stop = async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  };
  return { port, put, stop, stream };
}

function request(port, { method = 'GET', path = '/', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('GET /api/overview over a real socket returns JSON with a matching Content-Length', async () => {
  const { port, stop } = await start();
  try {
    const r = await request(port, { path: '/api/overview' });
    assert.equal(r.status, 200);
    assert.equal(Number(r.headers['content-length']), Buffer.byteLength(r.body));
    assert.equal(JSON.parse(r.body).status.ok, true);
  } finally {
    await stop();
  }
});

test('a bad Host header gets 421 and HEAD returns no body', async () => {
  const { port, stop } = await start();
  try {
    assert.equal((await request(port, { headers: { host: 'evil.example' } })).status, 421);
    const head = await request(port, { method: 'HEAD', path: '/' });
    assert.equal(head.status, 200);
    assert.equal(head.body, '');
  } finally {
    await stop();
  }
});

test('touching progress.json produces a stream event for the progress area', async () => {
  const { port, put, stop } = await start();
  try {
    const seen = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no stream event within 4 s')), 4000);
      http.get({ host: '127.0.0.1', port, path: '/api/stream' }, (res) => {
        let text = '';
        res.on('data', (chunk) => {
          text += chunk;
          if (text.includes('"hello"') && !text.includes('"progress"')) put('progress.json', { topics: [], touched: Date.now() });
          if (text.includes('"area":"progress"')) {
            clearTimeout(timer);
            resolve(text);
          }
        });
      }).on('error', reject);
    });
    assert.match(seen, /"type":"changed"/);
  } finally {
    await stop();
  }
});
```

- [ ] **Step 2: Run the stream tests to verify they fail**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/stream.test.mjs"`
Expected: FAIL, `Cannot find module '.../lib/stream.mjs'`.

- [ ] **Step 3: Write the minimal implementation**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/lib/stream.mjs`

```js
import { watch } from 'node:fs';
import { sep } from 'node:path';

// Which part of the page a changed file affects. Everything else (.git, tools, error dumps) is ignored.
export function areaFor(rel) {
  const p = rel.split(sep).join('/');
  if (p === 'data/state.json' || p === 'data/events.log') return 'status';
  if (p.startsWith('data/submissions/')) return 'submissions';
  if (p.startsWith('data/problems/')) return 'problems';
  if (p === 'progress.json' || p === 'skill-map.md') return 'progress';
  if (p === 'JOURNEY.md') return 'journey';
  if (p.startsWith('brain/')) return 'brain';
  if (p.endsWith('/NOTES.md')) return 'problems';
  return null;
}

export function createStream({ journeyRoot, heartbeatMs = 30_000, debounceMs = 150 }) {
  const clients = new Set();
  const timers = new Map();

  const broadcast = (chunk) => {
    for (const res of clients) {
      try {
        res.write(chunk);
      } catch {
        clients.delete(res);
      }
    }
  };

  function emit(area) {
    clearTimeout(timers.get(area));
    timers.set(
      area,
      setTimeout(() => {
        timers.delete(area);
        broadcast(`data: ${JSON.stringify({ type: 'changed', area })}\n\n`);
      }, debounceMs),
    );
  }

  let watcher = null;
  try {
    watcher = watch(journeyRoot, { recursive: true }, (_event, filename) => {
      if (!filename) return;
      const area = areaFor(String(filename));
      if (area) emit(area);
    });
    watcher.on('error', () => {
      // keep serving; the page re-fetches when it reconnects or regains focus
    });
  } catch {
    // recursive watching unsupported: the heartbeat and the page's re-fetch on focus still work
  }

  const heartbeat = setInterval(() => broadcast(': ping\n\n'), heartbeatMs);
  heartbeat.unref();

  return {
    emit,
    add(res) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
        'X-Content-Type-Options': 'nosniff',
      });
      res.write('retry: 3000\n\ndata: {"type":"hello"}\n\n');
      clients.add(res);
      res.on('close', () => clients.delete(res));
    },
    close() {
      clearInterval(heartbeat);
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      watcher?.close();
      for (const res of clients) res.end();
      clients.clear();
    },
  };
}
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/server.mjs`

```js
#!/usr/bin/env node
// tools/ui/server.mjs: read-only, localhost-only UI for the journey folder.
import http from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultPaths } from '../sync/config.mjs';
import { createHandler } from './lib/handler.mjs';
import { createStream } from './lib/stream.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_PORT = 4173;

export function createServer({
  journeyRoot,
  publicDir = join(HERE, 'public'),
  now = Date.now,
  stream = createStream({ journeyRoot }),
}) {
  const handle = createHandler({ journeyRoot, publicDir, now });
  const server = http.createServer((req, res) => {
    let result;
    try {
      result = handle({ method: req.method, url: req.url, headers: req.headers });
    } catch {
      result = { status: 500, headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: '{"error":"internal error"}' };
    }
    if (result.stream) {
      stream.add(res);
      return;
    }
    const body = Buffer.from(result.body ?? '');
    res.writeHead(result.status, { ...result.headers, 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  server.on('close', () => stream.close());
  return { server, stream };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { journeyRoot } = defaultPaths();
  const port = Number(process.env.UI_PORT ?? DEFAULT_PORT);
  const { server, stream } = createServer({ journeyRoot });
  server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE' ? `port ${port} is in use; set UI_PORT to another port` : `error: ${err.message}`);
    stream.close();
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`LeetCode journey UI: http://127.0.0.1:${server.address().port}/`);
  });
}
```

- [ ] **Step 4: Run the tests**

Run (in the sandbox): `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/stream.test.mjs"`
Expected: `ℹ pass 5`, `ℹ fail 0`.

Run (the user, in their own terminal, because the sandbox blocks listening): `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/server.test.mjs"`
Expected: `ℹ pass 3`, `ℹ fail 0`. In the sandbox these fail with `listen EPERM`, which is expected there. Ask the user to paste the `ℹ tests/pass/fail` lines.

- [ ] **Step 5: Commit** (the `server.test.mjs` commit waits for the user's pasted result)

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: live stream and the read-only server"
```

---

### Task 7: The page (render functions, HTML, CSS, browser entry)

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/render.mjs`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/index.html`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/styles.css`
- Create: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/app.mjs`
- Test: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/render.test.mjs`

**Interfaces:**
- Consumes: `isOverdue`, `levelWidth`, `overallPercent`, `weakest` (Task 1); the overview shape from Task 5.
- Produces:
  - `escapeHtml(value) -> string`
  - `statusSummary(status, alerts, live) -> { tone: 'ok' | 'warn' | 'bad', symbol, text }`
  - `renderStatusStrip(overview, live)`, `renderProgress(progress)`, `renderReviewQueue(progress, today)`, `renderTimeline(journey)`, `renderRecent(recent)` -> HTML strings
  - `renderOverview(overview, { live = true } = {}) -> HTML string` (`null` overview renders the "could not reach the server" message)

For the visual direction of `styles.css`: calm, dense, readable; if the implementer wants help beyond the CSS given here, use the `frontend-design` skill.

- [ ] **Step 1: Write the failing test**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/test/render.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml, renderOverview, renderProgress, renderReviewQueue, statusSummary,
} from '../public/render.mjs';

const STATUS_OK = { ok: true, status: 'ok', backfillComplete: true, lastPollAt: 'x', lastPollAgeSec: 31, lastErrorKind: null, pending: 0 };
const NO_ALERTS = { ok: true, alerts: [] };

function overview(patch = {}) {
  return {
    generatedAt: '2026-12-31T12:00:00.000Z',
    today: '2026-12-31',
    status: STATUS_OK,
    alerts: NO_ALERTS,
    progress: {
      ok: true,
      progress: {
        savedAt: '2026-12-31',
        goal: 'g',
        topics: [
          {
            id: '3942', slug: 's', title: 'Min Ops', target: 4,
            subskills: [{ name: 'A', level: 4, note: 'independent' }, { name: 'B', level: 2, note: null }],
            evidence: ['e1'], misconceptions: ['m1'],
          },
        ],
        reviewQueue: [
          { due: '2027-01-03', topic: '1', item: 'future item' },
          { due: null, topic: null, item: 'undated item' },
          { due: '2026-12-30', topic: '3942', item: 'late item' },
        ],
      },
    },
    journey: { ok: true, entries: [{ heading: 'h', date: '2026-12-31', title: 'Session title', outcome: 'Did things.' }] },
    recent: {
      ok: true,
      skipped: 0,
      items: [
        { id: '1', slug: 'two-sum', title: 'Two Sum', verdict: 'Accepted', passed: 66, total: 66, runtimeDisplay: '2 ms', at: '2026-12-31T10:22:00.000Z' },
        { id: '2', slug: 'x', title: 'X', verdict: 'Wrong Answer', passed: 607, total: 1001, runtimeDisplay: 'N/A', at: '2026-12-31T12:52:00.000Z' },
      ],
    },
    ...patch,
  };
}

test('escapeHtml escapes the five special characters and treats null as empty', () => {
  assert.equal(escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  assert.equal(escapeHtml(null), '');
});

test('statusSummary: a healthy poller is ok', () => {
  assert.deepEqual(statusSummary(STATUS_OK, NO_ALERTS, true), {
    tone: 'ok', symbol: '●', text: 'sync ok · last poll 31 s ago · 0 pending',
  });
});

test('statusSummary warns for a stale poll, a recent error, an alert or a dropped stream', () => {
  assert.equal(statusSummary({ ...STATUS_OK, lastPollAgeSec: 400 }, NO_ALERTS, true).tone, 'warn');
  assert.equal(statusSummary({ ...STATUS_OK, lastPollAgeSec: null }, NO_ALERTS, true).tone, 'warn');
  assert.equal(statusSummary({ ...STATUS_OK, lastErrorKind: 'network' }, NO_ALERTS, true).tone, 'warn');
  const alert = { ok: true, alerts: [{ at: 'a', type: 'BRAIN_ERROR', detail: 'd' }] };
  assert.equal(statusSummary(STATUS_OK, alert, true).tone, 'warn');
  const paused = statusSummary(STATUS_OK, NO_ALERTS, false);
  assert.equal(paused.tone, 'warn');
  assert.match(paused.text, /live updates paused/);
});

test('statusSummary is bad when the poller is not ok or the state cannot be read', () => {
  assert.equal(statusSummary({ ...STATUS_OK, status: 'auth_expired' }, NO_ALERTS, true).tone, 'bad');
  const unreadable = statusSummary({ ok: false, reason: 'file not found' }, NO_ALERTS, true);
  assert.equal(unreadable.tone, 'bad');
  assert.match(unreadable.text, /file not found/);
});

test('renderProgress flags a weakest subskill only when it is below the target', () => {
  const html = renderProgress(overview().progress);
  assert.equal(html.split('weakest').length - 1, 1);
  assert.match(html, /3942\. Min Ops/);
  assert.match(html, /60% overall/);
  const allMet = overview().progress;
  allMet.progress.topics[0].subskills = [{ name: 'A', level: 4, note: null }, { name: 'B', level: 4, note: null }];
  assert.doesNotMatch(renderProgress(allMet), /weakest/);
});

test('renderReviewQueue sorts by date, puts undated last and marks overdue items', () => {
  const html = renderReviewQueue(overview().progress, '2026-12-31');
  assert.ok(html.indexOf('late item') < html.indexOf('future item'));
  assert.ok(html.indexOf('future item') < html.indexOf('undated item'));
  assert.equal(html.split('overdue').length - 1, 2);
  assert.match(html, /no date/);
});

test('renderOverview escapes untrusted text from every panel', () => {
  const evil = '<script>alert(1)</script>';
  const o = overview();
  o.progress.progress.topics[0].title = evil;
  o.progress.progress.topics[0].evidence = [evil];
  o.journey.entries[0].title = evil;
  o.journey.entries[0].outcome = evil;
  o.recent.items[0].title = evil;
  o.recent.items[0].verdict = evil;
  o.alerts = { ok: true, alerts: [{ at: 'a', type: 'BRAIN_ERROR', detail: evil }] };
  const html = renderOverview(o);
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /&lt;script&gt;/);
});

test('a failing panel shows its own message while the others still render', () => {
  const o = overview({ journey: { ok: false, reason: 'file not found' } });
  const html = renderOverview(o);
  assert.match(html, /Couldn't read JOURNEY\.md: file not found/);
  assert.match(html, /Min Ops/);
  assert.match(html, /Two Sum/);
});

test('a missing progress.json shows the reason and the escaped skill-map text', () => {
  const o = overview({ progress: { ok: false, reason: 'progress.json has not been written yet', fallbackText: '# Skill <map>' } });
  const html = renderOverview(o);
  assert.match(html, /progress\.json has not been written yet/);
  assert.match(html, /# Skill &lt;map&gt;/);
});

test('the page has no inline styles or event-handler attributes, and verdicts carry text and a symbol', () => {
  const html = renderOverview(overview());
  assert.doesNotMatch(html, /\sstyle=/);
  assert.doesNotMatch(html, /\son[a-z]+=/i);
  assert.match(html, /✔<\/span> Accepted/);
  assert.match(html, /✖<\/span> Wrong Answer/);
});

test('renderOverview(null) tells the user the server is unreachable', () => {
  assert.match(renderOverview(null), /Could not reach the server/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/render.test.mjs"`
Expected: FAIL, `Cannot find module '.../public/render.mjs'`.

- [ ] **Step 3: Write the minimal implementation**

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/render.mjs`

```js
import { isOverdue, levelWidth, overallPercent, weakest } from './levels.mjs';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

const e = escapeHtml;
const panelError = (name, reason) => `<p class="panel-error">Couldn't read ${e(name)}: ${e(reason)}</p>`;

export function statusSummary(status, alerts, live) {
  if (!status || !status.ok) {
    return { tone: 'bad', symbol: '✖', text: `sync status unavailable: ${status?.reason ?? 'no data'}` };
  }
  let tone = status.status === 'ok' ? 'ok' : 'bad';
  const warn = () => {
    if (tone === 'ok') tone = 'warn';
  };
  const age = status.lastPollAgeSec;
  const parts = [`sync ${status.status}`];
  if (age === null) {
    parts.push('no poll yet');
    warn();
  } else if (age > 300) {
    parts.push(`last poll ${age} s ago, the poller may be stopped`);
    warn();
  } else {
    parts.push(`last poll ${age} s ago`);
  }
  parts.push(`${status.pending} pending`);
  if (status.lastErrorKind) {
    parts.push(`last error: ${status.lastErrorKind}`);
    warn();
  }
  if (alerts && alerts.ok && alerts.alerts.length > 0) warn();
  if (!live) {
    parts.push('live updates paused');
    warn();
  }
  const symbol = tone === 'ok' ? '●' : tone === 'warn' ? '▲' : '✖';
  return { tone, symbol, text: parts.join(' · ') };
}

export function renderStatusStrip(overview, live) {
  const s = statusSummary(overview.status, overview.alerts, live);
  const alerts = overview.alerts && overview.alerts.ok ? overview.alerts.alerts : [];
  const list = alerts.length
    ? `<ul class="alerts">${alerts.map((a) => `<li><strong>${e(a.type)}</strong> <time>${e(a.at)}</time> ${e(a.detail)}</li>`).join('')}</ul>`
    : '';
  return `<header class="strip strip-${s.tone}"><p role="status"><span aria-hidden="true">${s.symbol}</span> ${e(s.text)}</p>${list}</header>`;
}

function renderBar(level, target) {
  const w = levelWidth(level);
  const t = levelWidth(target);
  return `<svg class="bar" viewBox="0 0 100 10" role="img" aria-label="level ${Number(level)} of 5, target ${Number(target)}"><rect class="track" width="100" height="10"/><rect class="fill" width="${w}" height="10"/><line class="target" x1="${t}" y1="0" x2="${t}" y2="10"/></svg>`;
}

function renderTopic(topic) {
  const low = weakest(topic.subskills);
  const skills = topic.subskills
    .map((s) => {
      const flag = s === low && s.level < topic.target ? ' <span class="flag">▼ weakest</span>' : '';
      const note = s.note ? ` <span class="muted">${e(s.note)}</span>` : '';
      return `<li class="skill"><span class="name">${e(s.name)}</span>${renderBar(s.level, topic.target)}<span class="level">${Number(s.level)}/5</span>${flag}${note}</li>`;
    })
    .join('');
  const details = (title, items) =>
    items.length ? `<details><summary>${e(title)}</summary><ul>${items.map((x) => `<li>${e(x)}</li>`).join('')}</ul></details>` : '';
  return `<section class="topic"><header><h3>${e(topic.id)}. ${e(topic.title)}</h3><p class="overall">${overallPercent(topic.subskills)}% overall · target ${Number(topic.target)}/5</p></header><ul class="skills">${skills}</ul>${details('Evidence', topic.evidence)}${details('Misconceptions and habits', topic.misconceptions)}</section>`;
}

export function renderProgress(progress) {
  if (!progress || !progress.ok) {
    const fallback = progress && progress.fallbackText
      ? `<details open><summary>skill-map.md (shown as text)</summary><pre>${e(progress.fallbackText)}</pre></details>`
      : '';
    return `${panelError('progress', progress?.reason ?? 'no data')}${fallback}`;
  }
  return progress.progress.topics.map(renderTopic).join('') || '<p class="muted">No topics yet.</p>';
}

export function renderReviewQueue(progress, today) {
  if (!progress || !progress.ok) return panelError('the review queue', progress?.reason ?? 'no data');
  const key = (q) => q.due ?? '9999-99-99';
  const queue = [...progress.progress.reviewQueue].sort((a, b) => key(a).localeCompare(key(b)));
  if (queue.length === 0) return '<p class="muted">Nothing queued.</p>';
  const items = queue.map((q) => {
    const late = isOverdue(q.due, today);
    const when = q.due ? `<time datetime="${e(q.due)}">${e(q.due)}</time>` : '<span class="muted">no date</span>';
    const topic = q.topic ? ` <span class="muted">(${e(q.topic)})</span>` : '';
    return `<li class="${late ? 'overdue' : ''}">${late ? '<span class="flag">⚠ overdue</span> ' : ''}${when} ${e(q.item)}${topic}</li>`;
  });
  return `<ul class="queue">${items.join('')}</ul>`;
}

export function renderTimeline(journey) {
  if (!journey || !journey.ok) return panelError('JOURNEY.md', journey?.reason ?? 'no data');
  if (journey.entries.length === 0) return '<p class="muted">No entries yet.</p>';
  const items = journey.entries.map(
    (en) => `<li><p><time>${e(en.date ?? '')}</time> <strong>${e(en.title)}</strong></p>${en.outcome ? `<p class="muted">${e(en.outcome)}</p>` : ''}</li>`,
  );
  return `<ol class="timeline">${items.join('')}</ol>`;
}

const symbolFor = (verdict) => (verdict === 'Accepted' ? '✔' : verdict === 'Pending' ? '…' : '✖');

export function renderRecent(recent) {
  if (!recent || !recent.ok) return panelError('the submissions', recent?.reason ?? 'no data');
  if (recent.items.length === 0) return '<p class="muted">No submissions yet.</p>';
  const items = recent.items.map((s) => {
    const tests = s.total ? `${s.passed ?? 0}/${s.total} tests` : '';
    const runtime = s.runtimeDisplay && s.runtimeDisplay !== 'N/A' ? s.runtimeDisplay : '';
    const when = s.at ? `${s.at.slice(0, 16).replace('T', ' ')} UTC` : '';
    const meta = [tests, runtime, when].filter(Boolean).join(' · ');
    return `<li><span class="verdict"><span aria-hidden="true">${symbolFor(s.verdict)}</span> ${e(s.verdict)}</span> <span class="title">${e(s.title)}</span> <span class="muted">${e(meta)}</span></li>`;
  });
  return `<ul class="recent">${items.join('')}</ul>`;
}

export function renderOverview(overview, { live = true } = {}) {
  if (!overview) return '<p class="panel-error">Could not reach the server. Is it still running?</p>';
  return [
    renderStatusStrip(overview, live),
    '<main>',
    `<section class="panel wide" aria-labelledby="h-progress"><h2 id="h-progress">Progress</h2>${renderProgress(overview.progress)}</section>`,
    `<section class="panel" aria-labelledby="h-review"><h2 id="h-review">Review queue</h2>${renderReviewQueue(overview.progress, overview.today)}</section>`,
    `<section class="panel" aria-labelledby="h-recent"><h2 id="h-recent">Recent submissions</h2>${renderRecent(overview.recent)}</section>`,
    `<section class="panel wide" aria-labelledby="h-journey"><h2 id="h-journey">Journey</h2>${renderTimeline(overview.journey)}</section>`,
    '</main>',
  ].join('');
}
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/index.html`

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>LeetCode journey</title>
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <div id="app"><p class="muted">Loading…</p></div>
  <script type="module" src="/app.mjs"></script>
</body>
</html>
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/styles.css`

```css
:root {
  color-scheme: light dark;
  --bg: #f6f6f3;
  --panel: #ffffff;
  --text: #1d1f21;
  --muted: #5b6168;
  --line: #d9dbde;
  --accent: #2f6fdb;
  --ok: #1f7a3d;
  --warn: #8a5200;
  --bad: #b3261e;
  --track: #e3e5e8;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #14161a;
    --panel: #1c1f24;
    --text: #e8eaed;
    --muted: #a4abb3;
    --line: #2c3036;
    --accent: #7aa7ff;
    --ok: #5fcf85;
    --warn: #f0b04a;
    --bad: #ff8a80;
    --track: #2c3036;
  }
}

* { box-sizing: border-box; }

body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif;
}

h2 { margin: 0 0 0.75rem; font-size: 1.05rem; }
h3 { margin: 0; font-size: 1rem; }
ul, ol { margin: 0; padding-left: 1.1rem; }
time { font-variant-numeric: tabular-nums; }
pre { margin: 0.5rem 0 0; white-space: pre-wrap; font-size: 0.85rem; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.muted { color: var(--muted); }
.flag { font-weight: 600; }

.strip {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 0.5rem 1.25rem;
  background: var(--panel);
  border-bottom: 1px solid var(--line);
  border-left: 6px solid var(--line);
}
.strip p { margin: 0; font-weight: 600; }
.strip-ok { border-left-color: var(--ok); }
.strip-ok p span[aria-hidden] { color: var(--ok); }
.strip-warn { border-left-color: var(--warn); }
.strip-warn p span[aria-hidden] { color: var(--warn); }
.strip-bad { border-left-color: var(--bad); }
.strip-bad p span[aria-hidden] { color: var(--bad); }
.alerts { margin-top: 0.4rem; font-size: 0.85rem; }

main {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  padding: 1rem 1.25rem 2rem;
}

.panel {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 1rem;
}
.panel.wide { grid-column: 1 / -1; }
.panel-error { margin: 0; padding: 0.5rem 0.75rem; border-left: 4px solid var(--bad); }

.topic + .topic { margin-top: 1.25rem; padding-top: 1rem; border-top: 1px solid var(--line); }
.topic header { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; align-items: baseline; }
.overall { margin: 0; color: var(--muted); }

.skills { list-style: none; padding: 0; margin: 0.6rem 0; }
.skill {
  display: grid;
  grid-template-columns: minmax(10rem, 1.2fr) minmax(6rem, 1fr) 2.5rem auto;
  gap: 0.5rem;
  align-items: center;
  padding: 0.15rem 0;
}
.bar { width: 100%; height: 0.7rem; }
.bar .track { fill: var(--track); }
.bar .fill { fill: var(--accent); }
.bar .target { stroke: var(--text); stroke-width: 1.5; }
.level { font-variant-numeric: tabular-nums; }

details { margin-top: 0.4rem; }
summary { cursor: pointer; color: var(--muted); }

.queue, .recent, .timeline { list-style: none; padding: 0; }
.queue li, .recent li, .timeline li { padding: 0.35rem 0; border-top: 1px solid var(--line); }
.queue li:first-child, .recent li:first-child, .timeline li:first-child { border-top: 0; }
.timeline p { margin: 0; }
.overdue .flag { color: var(--bad); }
.verdict { font-weight: 600; }

@media (max-width: 760px) {
  main { grid-template-columns: 1fr; }
  .skill { grid-template-columns: 1fr; }
}
```

File: `/Users/mullaguri.thanuj/leetcode/tools/ui/public/app.mjs`

```js
import { renderOverview } from './render.mjs';

const root = document.getElementById('app');
let overview = null;
let live = false;

function draw() {
  root.innerHTML = renderOverview(overview, { live });
}

async function load() {
  try {
    const res = await fetch('/api/overview', { cache: 'no-store' });
    overview = res.ok ? await res.json() : null;
  } catch {
    overview = null;
  }
  draw();
}

function connect() {
  const source = new EventSource('/api/stream');
  source.onopen = () => {
    live = true;
    load();
  };
  source.onmessage = (event) => {
    try {
      if (JSON.parse(event.data).type === 'changed') load();
    } catch {
      // ignore a malformed message
    }
  };
  source.onerror = () => {
    live = false;
    draw();
  };
}

window.addEventListener('focus', load);
load();
connect();
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/render.test.mjs"`
Expected: `ℹ pass 11`, `ℹ fail 0`.

- [ ] **Step 5: Commit**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add tools/ui && git commit -q -m "ui: the Progress page (render functions, HTML, CSS, browser entry)"
```

---

### Task 8: First progress.json, repo docs, and verification

**Files:**
- Create: `/Users/mullaguri.thanuj/leetcode/progress.json`
- Modify: `/Users/mullaguri.thanuj/leetcode/CLAUDE.md` (three anchored replacements)
- Modify: `/Users/mullaguri.thanuj/leetcode/tools/docs/specs/2026-12-31-folder-ui-design.md` (one sentence: `due` may be null)

**Interfaces:**
- Consumes: `readProgress` (Task 3).
- Produces: the repo-root `progress.json` that the Progress tab reads.

- [ ] **Step 1: Write the first progress.json from the current skill maps**

File: `/Users/mullaguri.thanuj/leetcode/progress.json`

```json
{
  "savedAt": "2026-12-31",
  "goal": "pattern mastery, no deadline",
  "topics": [
    {
      "id": "3942",
      "slug": "minimum-operations-to-sort-a-permutation",
      "title": "Minimum Operations to Sort a Permutation",
      "target": 4,
      "subskills": [
        { "name": "Effect of the two operations", "level": 4, "note": "independent" },
        { "name": "What never changes / -1 test", "level": 4, "note": "independent" },
        { "name": "Counting the minimum operations", "level": 3, "note": null },
        { "name": "Edge cases (n=1, n=2, sorted)", "level": 3, "note": null },
        { "name": "Cost for n up to 10^5", "level": 3, "note": null },
        { "name": "Rules to code (guards, constants)", "level": 2, "note": "3 of 4 submissions failed on slips" }
      ],
      "evidence": [
        "Applied rotation and reversal correctly across many hand traces without help.",
        "The neighbouring-pairs rule for the -1 test was the user's own, restated unprompted, including the last-to-first pair.",
        "The ascending cost formula was derived by the user; the descending one needed a correction and then held on four cases.",
        "Accepted on the fourth submission (1001/1001); the first three failed on guards and a constant already covered in discussion."
      ],
      "misconceptions": [
        "Believed a reverse depends on where the 0 sits; it is the direction of the circle that decides.",
        "Argued impossibility with a 'mountain' and 'pivots' before the neighbour-pairs idea.",
        "Wrote the descending cost as n - i - 1, leaving out the reverse itself, after testing on one example.",
        "Often answers a neighbouring question or skips the requested derivation until asked again."
      ]
    },
    {
      "id": "1",
      "slug": "two-sum",
      "title": "Two Sum",
      "target": 4,
      "subskills": [
        { "name": "Complexity analysis (time/space)", "level": 3, "note": null },
        { "name": "Brute force (all pairs)", "level": 3, "note": null },
        { "name": "Hash-map complement idea", "level": 4, "note": "independent" },
        { "name": "Edge cases (dupes, reuse, order)", "level": 3, "note": null },
        { "name": "Constraint / overflow analysis", "level": 2, "note": "needed an explanation" },
        { "name": "Java implementation", "level": 4, "note": "independent" }
      ],
      "evidence": [
        "Proposed the hash-map complement idea unprompted when asked to beat O(n^2), traced it correctly and costed it.",
        "Accepted first try, then refactored to one lookup per iteration with a justified sentinel.",
        "The duplicate-overwrite argument needed an explanation and two narrowing questions in the spaced review."
      ],
      "misconceptions": [
        "Called a HashSet the cheapest way to check one value; the plain loop ties on time and wins on space.",
        "Thought a hash-map insert costs O(log n); it is O(1) on average.",
        "Duplicate overwrite: argued only that the values sum correctly, missing that the later index is still below the current one.",
        "Reached for Integer.MIN_VALUE and MAX_VALUE instead of computing the worst case inside the stated constraints."
      ]
    }
  ],
  "reviewQueue": [
    { "due": "2027-01-03", "topic": "3942", "item": "Re-derive both cost formulas without notes, including where the + 2 comes from." },
    { "due": "2027-01-03", "topic": "1", "item": "Duplicate-overwrite argument, unprompted, with both halves (same value, index still below i)." },
    { "due": null, "topic": "3942", "item": "Before submitting, run a formula against every small case or a brute force." },
    { "due": null, "topic": "3942", "item": "Re-check the n <= 2 guard and the pair that ends in 0 on a fresh variant." },
    { "due": null, "topic": "3942", "item": "Large-n arithmetic: worst-case count times cost per step against the constraint." },
    { "due": null, "topic": "1", "item": "Overflow / constraint check on a fresh example." },
    { "due": null, "topic": "1", "item": "Per-operation HashMap cost and what has to be true for it." }
  ]
}
```

- [ ] **Step 2: Verify the file reads cleanly through the real reader**

Run: `node -e "import('/Users/mullaguri.thanuj/leetcode/tools/ui/lib/progress.mjs').then(({ readProgress }) => { const r = readProgress('/Users/mullaguri.thanuj/leetcode'); console.log(r.ok, r.ok ? r.progress.topics.map((t) => t.id + ':' + t.subskills.length).join(' ') : r.reason); })"`
Expected: `true 3942:6 1:6`

- [ ] **Step 3: Update the spec and CLAUDE.md**

Run (exits non-zero and changes nothing if an anchor is missing or appears more than once):

```bash
cd /Users/mullaguri.thanuj/leetcode && node - <<'EOF'
const fs = require('fs');
function swap(path, before, after) {
  const s = fs.readFileSync(path, 'utf8');
  if (s.split(before).length !== 2) { console.error('missing or not unique in', path, ':', before.slice(0, 70)); process.exit(1); }
  // Slice instead of s.replace(before, after): replace() expands "$`" and "$&" inside the replacement text.
  const at = s.indexOf(before);
  fs.writeFileSync(path, s.slice(0, at) + after + s.slice(at + before.length));
  console.log('ok', path);
}
swap('tools/docs/specs/2026-12-31-folder-ui-design.md',
  'Overall percentage is computed by the UI from the levels',
  '`due` is a `YYYY-MM-DD` date, or `null` when no date was set (shown as "no date", never overdue).\n\nOverall percentage is computed by the UI from the levels');
swap('CLAUDE.md',
  'The exception is `tools/`: the LeetCode sync poller and brain builder, specified in `tools/docs/specs/`.',
  'The exception is `tools/`: the LeetCode sync poller, the brain builder, and the read-only folder UI (`tools/ui/`), specified in `tools/docs/specs/`.');
swap('CLAUDE.md',
  '- Git: local repo, no remote.',
  '- Folder UI (read-only, live, localhost only): the user starts it in a terminal with\n  `/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode/tools/ui/server.mjs` and opens\n  `http://127.0.0.1:4173/` (`UI_PORT` overrides the port). It reads `progress.json` at the repo root, which\n  holds the same levels, evidence, misconceptions and review queue as `skill-map.md` in the shape given in\n  `tools/docs/specs/2026-12-31-folder-ui-design.md`. Whenever state is saved, write `progress.json` too.\n  Tests: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs"`; `server.test.mjs` opens a\n  port, which the sandbox blocks, so ask the user to run it and paste the `ℹ tests/pass/fail` lines.\n- Git: local repo, no remote.');
swap('CLAUDE.md',
  '`JOURNEY.md`, `skill-map.md` and `NOTES.md`, rebuild the second brain',
  '`JOURNEY.md`, `skill-map.md`, `progress.json` and `NOTES.md`, rebuild the second brain');
EOF
```

Expected: four `ok` lines.

- [ ] **Step 4: Run every UI test that can run in the sandbox**

Run: `node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs" 2>&1 | grep -E "^ℹ (tests|pass|fail)|listen EPERM" | sort | uniq -c`
Expected: every test passes except the three in `server.test.mjs`, which fail with `listen EPERM` (the sandbox blocks listening). Confirm that the only failures are those three and that each is a `listen EPERM`.

- [ ] **Step 5: Hand the user the socket tests and a visual check**

Ask the user to run, in their own terminal:

```
node --test "/Users/mullaguri.thanuj/leetcode/tools/ui/test/*.test.mjs"
```

Expected: `ℹ fail 0` with every test passing, and to paste the `ℹ tests/pass/fail` lines. Then ask them to start the server and open the page:

```
/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode/tools/ui/server.mjs
```

and confirm: the status strip shows `sync ok` with a recent poll age; both topics (3942 and Two Sum) show their bars; the review queue shows the two 2027-01-03 items and the undated ones; the latest submissions list the 3942 attempts; the page updates by itself when `data/state.json` changes (the poller does this every 45 to 54 seconds, so the poll age should reset without a reload). If the user agrees to run the server outside the sandbox for me, also load the page in a browser tool, take a screenshot, and run an accessibility scan; fix any violations in `styles.css` or `render.mjs` and re-run the render tests.

- [ ] **Step 6: Commit once the user's run passes**

```bash
cd /Users/mullaguri.thanuj/leetcode && git add progress.json CLAUDE.md tools/docs/specs/2026-12-31-folder-ui-design.md tools/ui && git commit -q -m "ui: first progress.json, CLAUDE.md and spec updates, stage 1 complete"
```

---

## Self-review

- **Spec coverage:** server on 127.0.0.1 with `UI_PORT` and EADDRINUSE handling (Task 6); named routes, 405, 421, path safety, security headers (Task 5); testable `handle()` (Task 5); readers with retry-once and mtime caching (Task 2); `progress.json` schema, validation, null `due`, fallback to `skill-map.md` (Tasks 3 and 8); status strip tones including "live updates paused" (Task 7); live stream with watched areas, debounce, heartbeat, refetch on reconnect and focus (Tasks 6 and 7); Progress tab with skill bars, target marker, weakest flag, review queue with overdue, journey timeline, latest submissions (Task 7); escaping and no inline styles (Tasks 5 and 7); read-only guard test (Task 5); `CLAUDE.md` scope line, run command, test command and the save-state step (Task 8). Deliberately outside this plan: Problems and Brain tabs, the markdown renderer, `/api/problems`, `/api/submissions/<id>`, `/api/brain` and the `- draft:` parser test, all stage 2 or 3.
- **Placeholders:** none; every step has the file content or the exact command.
- **Type consistency:** the overview shape produced in Task 5 (`status`, `alerts`, `progress`, `journey`, `recent`, `today`) is the shape consumed in Task 7; `readProgress` returns `{ ok, progress }` and `render.mjs` reads `progress.progress.topics`; `statusSummary` reads the field names `readStatus` returns.
