# Folder UI: design

Date: 2026-12-31
Status: draft, awaiting user review

## Goal

A local web UI for the LeetCode journey folder. It shows progress, replays submissions problem by problem,
and explores the second brain. It updates live while the user solves problems on leetcode.com, and it never
changes anything in the folder.

Decided with the user on 2026-12-31:

- Scope: all three views (progress, submissions, second brain), built in stages.
- Read-only. Approving prerequisite edges and every other change stays in chat with Claude.
- Live: new submissions and sync status appear on the open page without a reload.
- Approach: a zero-dependency Node server with plain HTML, CSS and JS. No `package.json`, no install, no
  build step, matching the rest of `tools/`.

## Non-goals (version 1)

- Any write path, including approving or rejecting drafted prerequisite edges.
- Remote access, hosting, authentication, or binding to anything but localhost.
- Search, mobile layout polish, themes beyond light and dark.
- Starting, stopping or restarting the poller from the page.
- A tutoring chat inside the UI.

## Architecture

```
tools/ui/
  server.mjs        node:http on 127.0.0.1 (default port 4173, UI_PORT overrides); wires routes
  lib/              read-only readers: (journeyRoot) -> plain JSON; reuse tools/sync/store.mjs helpers
  lib/handler.mjs   handle({ method, url, headers }) -> { status, headers, body }, no socket needed
  lib/stream.mjs    file watching and the Server-Sent Events stream
  public/           index.html, app.js, styles.css, and page-logic modules importable by Node
  test/             node --test files
```

The HTTP layer is thin: it validates the request, calls a reader, and returns the result. Because
`handle()` takes and returns plain objects, nearly every behaviour is testable without opening a socket,
which matters because the sandbox blocks listening.

### Routes (GET and HEAD only; anything else is 405)

| Route | Returns |
|---|---|
| `/` and files under `public/` | the page and its assets |
| `/api/overview` | sync health (from `state.json`), progress (from `progress.json`), recent submissions, journey timeline |
| `/api/problems` | one summary per problem: number, title, difficulty, tags, attempts, solved or not |
| `/api/problems/<slug>` | problem metadata, rendered-ready `NOTES.md` text, the attempt list (no code) |
| `/api/submissions/<id>` | one submission record and its code; `<id>` is digits only |
| `/api/brain` | `graph.json`, pattern notes, `prerequisites.md` entries |
| `/api/stream` | Server-Sent Events: change notifications |

`<slug>` must match `[a-z0-9-]+`. No file path ever comes from the request. Static files are resolved with
the existing `assertInside` against `tools/ui/public/`.

### Data sources

| Source | Used for |
|---|---|
| `data/state.json` | sync status strip (status, last poll age, last error kind, pending count) |
| `data/events.log` | recent activity, `BRAIN_ERROR` and `AUTH_EXPIRED` banners |
| `data/problems/*.json` | problem list and metadata |
| `data/submissions/*.json` and the code files | attempts, verdicts, failing cases, replay and diffs |
| `arrays/<difficulty>/<NNNN>-<slug>/NOTES.md` (any topic folder) | problem notes |
| `JOURNEY.md` | journey timeline (split on `## ` headings) |
| `progress.json` (new) | skill levels, evidence, misconceptions, review queue |
| `skill-map.md` | shown as text if `progress.json` is missing; never parsed |
| `brain/graph.json`, `brain/patterns/*.md`, `brain/prerequisites.md` | the Brain tab |

`data/errors/` raw dumps and the credentials file are never read or served.

### progress.json (new, written by Claude)

`skill-map.md` is prose with ASCII bars, and the review queue's due dates live in sentences, so the UI would
have to parse them. Instead, whenever Claude saves state it also writes `progress.json` at the repo root.
`skill-map.md` stays the human-readable resume format. Shape:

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
        { "name": "Effect of the two operations", "level": 4, "note": "independent" }
      ],
      "evidence": ["Applied rotation and reversal correctly across many hand traces without help."],
      "misconceptions": ["Believed a reverse depends on where the 0 sits."]
    }
  ],
  "reviewQueue": [
    { "due": "2027-01-03", "topic": "3942", "item": "Re-derive both cost formulas without notes." }
  ]
}
```

Overall percentage is computed by the UI from the levels (sum of levels over 5 times the number of
subskills), never stored, so there is one source of truth. The weakest subskill is the lowest level.

### Drafted prerequisite edges

Prerequisite edges count only after the user approves each line, so drafts need a place to live that the
builder will never read as an edge. Convention: a drafted edge is a line in `brain/prerequisites.md` of the
form `- draft: <prerequisite> -> <pattern>`. The builder's parser matches only
`^\s*-\s+([a-z0-9-]+)\s+->\s+([a-z0-9-]+)\s*# Folder UI: design

Date: 2026-12-31
Status: draft, awaiting user review

## Goal

A local web UI for the LeetCode journey folder. It shows progress, replays submissions problem by problem,
and explores the second brain. It updates live while the user solves problems on leetcode.com, and it never
changes anything in the folder.

Decided with the user on 2026-12-31:

- Scope: all three views (progress, submissions, second brain), built in stages.
- Read-only. Approving prerequisite edges and every other change stays in chat with Claude.
- Live: new submissions and sync status appear on the open page without a reload.
- Approach: a zero-dependency Node server with plain HTML, CSS and JS. No `package.json`, no install, no
  build step, matching the rest of `tools/`.

## Non-goals (version 1)

- Any write path, including approving or rejecting drafted prerequisite edges.
- Remote access, hosting, authentication, or binding to anything but localhost.
- Search, mobile layout polish, themes beyond light and dark.
- Starting, stopping or restarting the poller from the page.
- A tutoring chat inside the UI.

## Architecture

```
tools/ui/
  server.mjs        node:http on 127.0.0.1 (default port 4173, UI_PORT overrides); wires routes
  lib/              read-only readers: (journeyRoot) -> plain JSON; reuse tools/sync/store.mjs helpers
  lib/handler.mjs   handle({ method, url, headers }) -> { status, headers, body }, no socket needed
  lib/stream.mjs    file watching and the Server-Sent Events stream
  public/           index.html, app.js, styles.css, and page-logic modules importable by Node
  test/             node --test files
```

The HTTP layer is thin: it validates the request, calls a reader, and returns the result. Because
`handle()` takes and returns plain objects, nearly every behaviour is testable without opening a socket,
which matters because the sandbox blocks listening.

### Routes (GET and HEAD only; anything else is 405)

| Route | Returns |
|---|---|
| `/` and files under `public/` | the page and its assets |
| `/api/overview` | sync health (from `state.json`), progress (from `progress.json`), recent submissions, journey timeline |
| `/api/problems` | one summary per problem: number, title, difficulty, tags, attempts, solved or not |
| `/api/problems/<slug>` | problem metadata, rendered-ready `NOTES.md` text, the attempt list (no code) |
| `/api/submissions/<id>` | one submission record and its code; `<id>` is digits only |
| `/api/brain` | `graph.json`, pattern notes, `prerequisites.md` entries |
| `/api/stream` | Server-Sent Events: change notifications |

`<slug>` must match `[a-z0-9-]+`. No file path ever comes from the request. Static files are resolved with
the existing `assertInside` against `tools/ui/public/`.

### Data sources

| Source | Used for |
|---|---|
| `data/state.json` | sync status strip (status, last poll age, last error kind, pending count) |
| `data/events.log` | recent activity, `BRAIN_ERROR` and `AUTH_EXPIRED` banners |
| `data/problems/*.json` | problem list and metadata |
| `data/submissions/*.json` and the code files | attempts, verdicts, failing cases, replay and diffs |
| `arrays/<difficulty>/<NNNN>-<slug>/NOTES.md` (any topic folder) | problem notes |
| `JOURNEY.md` | journey timeline (split on `## ` headings) |
| `progress.json` (new) | skill levels, evidence, misconceptions, review queue |
| `skill-map.md` | shown as text if `progress.json` is missing; never parsed |
| `brain/graph.json`, `brain/patterns/*.md`, `brain/prerequisites.md` | the Brain tab |

`data/errors/` raw dumps and the credentials file are never read or served.

### progress.json (new, written by Claude)

`skill-map.md` is prose with ASCII bars, and the review queue's due dates live in sentences, so the UI would
have to parse them. Instead, whenever Claude saves state it also writes `progress.json` at the repo root.
`skill-map.md` stays the human-readable resume format. Shape:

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
        { "name": "Effect of the two operations", "level": 4, "note": "independent" }
      ],
      "evidence": ["Applied rotation and reversal correctly across many hand traces without help."],
      "misconceptions": ["Believed a reverse depends on where the 0 sits."]
    }
  ],
  "reviewQueue": [
    { "due": "2027-01-03", "topic": "3942", "item": "Re-derive both cost formulas without notes." }
  ]
}
```

Overall percentage is computed by the UI from the levels (sum of levels over 5 times the number of
subskills), never stored, so there is one source of truth. The weakest subskill is the lowest level.

, and `draft:` fails that pattern, so a draft is ignored
and can never become an edge. When the user approves a line in chat, Claude rewrites it as
`- <prerequisite> -> <pattern>`. `/api/brain` returns approved edges and drafts separately, and the Brain tab
marks drafts "drafted, awaiting your approval". A test in the builder's suite pins the parser behaviour.

## Views

A single page with three tabs and a status strip that is always visible:
`● sync ok · last poll 31 s ago · 0 pending`. The strip turns amber or red for `blocked`, `auth_expired`, a
recent `BRAIN_ERROR`, or a dropped live stream ("live updates paused").

1. **Progress (home).** Skill bars per topic with the target level marked and the weakest subskill flagged.
   The review queue with overdue items marked. The journey timeline. The latest submissions.
2. **Problems.** A table of problems. Opening one shows a replay: an attempt strip (verdict, a passed-tests
   bar, and for failures the input, actual output and expected output), a code viewer with a line diff
   against the previous attempt stepped with the arrow keys, and the rendered `NOTES.md` below.
3. **Brain.** An SVG graph of problems and patterns. Clicking a pattern opens its note. Prerequisite edges
   are shown read-only, with a "drafted, awaiting your approval" marker for edges Claude has proposed.

Cross-cutting rules:

- Verdicts always have text and a symbol, never color alone.
- Light and dark mode follow `prefers-color-scheme`. The page is keyboard-operable.
- Markdown for notes comes from a small built-in renderer that escapes everything and never emits raw HTML.
- Charts are hand-drawn SVG. If a view later needs a library, one file is copied into the repo; nothing is
  installed.

## Live updates

`lib/stream.mjs` watches `data/events.log`, `data/state.json`, `data/submissions/`, `brain/`, `JOURNEY.md`,
`progress.json` and the `NOTES.md` files, debounced. A change sends `{ "type": "changed", "area": ... }`
where area is one of `status`, `submissions`, `progress`, `problems`, `brain`, `journey`. The page re-fetches
only the affected API route. The stream sends a heartbeat every 30 seconds. Because `fs.watch` can miss
events on macOS, the page also re-fetches on reconnect and when the tab regains focus.

## Safety

- Listens on `127.0.0.1` only. Requests whose `Host` header is not `localhost` or `127.0.0.1` get 421, which
  blocks DNS-rebinding. No CORS headers. No cookies.
- The server has no write path. A test checks that no module under `tools/ui/` imports a file-writing
  function.
- Everything rendered from files is treated as untrusted (titles come from LeetCode; code and notes can
  contain anything) and escaped.
- Request logs never include bodies, and there are no request bodies to log.

## Failure handling

- A missing or unreadable file affects only its panel, which shows "couldn't read X" with the reason. A
  reader retries once, because the poller writes atomically but a read can still race it.
- A missing `progress.json` shows `skill-map.md` as plain text with a note, not an empty page.
- Port in use: print a clear message and exit non-zero.
- Lists return summaries without code. Code is fetched one submission at a time. Readers cache by file
  modification time.

## Build stages

Each stage ends usable and gets its own plan, tests and commit.

1. **Foundation and Progress.** Server, readers, handler, status strip, live stream, the Progress tab, the
   first `progress.json` written from the current skill maps, and the save-state step added to `CLAUDE.md`.
2. **Problems.** The problems table, attempt replay, line diffs and notes rendering.
3. **Brain.** The graph, pattern notes and the read-only prerequisites view.

## Testing

- Readers and the handler: `node --test` against temporary folders, no sockets. Runs in the sandbox.
- Guards: no module under `tools/ui/` imports a file-writing function; `parsePrerequisites` ignores
  `- draft:` lines.
- Page logic (markdown renderer, line diff, level-to-bar helper, overall percentage): plain modules that
  Node can import, tested the same way.
- Real server: a few tests that open a port (port 0), including one where touching a watched file produces a
  stream event. The sandbox blocks listening, so the user runs these, as with the sync suite, and pastes the
  `ℹ tests/pass/fail` lines.
- Visual and accessibility check: with the user's approval to run the server outside the sandbox, load the
  page in a browser tool, take screenshots and run an accessibility scan. Otherwise the user opens it and
  reports.

## Changes to existing files when this is built

- `CLAUDE.md`: extend the scope exception to `tools/ui/`, add the run command
  (`/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode/tools/ui/server.mjs`, started by the user in a
  terminal), update the test command and count, and add "write `progress.json`" to the save-state step.
- `skill-map.md` stays as it is.

## Open items

None.
