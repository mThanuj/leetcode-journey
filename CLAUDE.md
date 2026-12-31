# LeetCode journey

This folder exists only to record the evolution of my LeetCode journey. Nothing else lives here.

## How to work in this folder

- Default to the `socratic-tutor` skill for every problem or topic session. Teach by asking
  one question at a time; don't hand over solutions or hints unprompted. "just tell me"
  overrides Socratic mode for a single question only.
- Levels are earned (see the skill's evaluation rules). Record misses, failed reviews, and
  hints needed honestly. Don't flatter, don't inflate levels.
- Store the journey here, updating at the end of every session and on "save state":
  - `JOURNEY.md`: chronological log. One dated entry per session (absolute dates): what was
    worked on, outcome, what was hard, what to revisit.
  - `skill-map.md`: the latest skill map plus misconceptions, in the socratic-tutor "save
    state" format, so a new session can resume with "resume from:".
  - `<topic>/<difficulty>/<NNNN>-<slug>/`: one folder per problem, e.g.
    `arrays/easy/0001-two-sum/`. Claude creates it on first touch, and the user
    implements the solution there:
    - `Solution.java`: empty stub with the problem statement in a header comment. Only the
      user fills it in; Claude never writes the solution into it.
    - `<Name>Test.java`: check harness, owned by Claude. Starts with the official examples
      only. Run extra edge cases separately (e.g. from /tmp) so the harness doesn't hint.
    - `NOTES.md`: link, difficulty, pattern, attempts, hints needed, final approach,
      time/space complexity, and what to revisit and when.
- Only journey material goes here. No unrelated projects or scratch repos. The exception is `tools/`: the LeetCode sync poller, the brain builder, and the read-only folder UI (`tools/ui/`), specified in `tools/docs/specs/`.

## Session start (do this first, every session in this folder)

1. Poller: if `data/state.json` is missing or `backfill.complete` is false, run the backfill first
   with the exact allowlisted command
   `/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode-journey/tools/sync/sync.mjs backfill`
   (about 1 s per submission; `watch` refuses to start before it finishes). Then, if
   `pgrep -f "tools/sync/sync.mjs watch"` finds nothing, start it in the background
   with the exact allowlisted command
   `/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode-journey/tools/sync/sync.mjs watch`.
   It runs only while a session is open; its first poll picks up anything submitted since the
   last session (the newest 20 submissions).
2. Monitor: arm it on `tail -n 0 -F /Users/mullaguri.thanuj/leetcode-journey/data/events.log`
   (timeout 30 min). Re-arm it every time it expires.
3. Catch up: list submissions not yet recorded in any `NOTES.md`, and tutor those first:
   `for f in $(find /Users/mullaguri.thanuj/leetcode-journey/data/submissions -name '*.json' 2>/dev/null); do id=$(basename "$f" .json); grep -rqsF "$id" --include=NOTES.md /Users/mullaguri.thanuj/leetcode-journey || echo "unprocessed: $id"; done`
   A submission counts as processed once its id is in that problem's `NOTES.md` timeline.
4. Health: run
   `node -e "const s=JSON.parse(require('fs').readFileSync('/Users/mullaguri.thanuj/leetcode-journey/data/state.json','utf8')); const age=s.lastPollAt?Math.round((Date.now()-Date.parse(s.lastPollAt))/1000):null; console.log('status='+s.status,'lastPollAgeSec='+age,'lastError='+(s.lastError?s.lastError.kind:'none'))"`.
   Report to the user before tutoring if `status` is not `ok`, `lastError` is not `none`, or
   `lastPollAgeSec` is over 300 (a poll runs every ~45 s). A network outage shows up here as
   `lastError=network`: the poller retries silently (90 s, doubling to 15 min) and prints
   nothing. Right after starting `watch`, `lastPollAgeSec` is `null` for a few seconds.

## Sync workflow (problems solved on leetcode.com)

Spec: `tools/docs/specs/2026-12-31-leetcode-sync-design.md`. Verified API shapes:
`tools/docs/plans/2026-12-31-leetcode-sync-verification.md`.

- `data/` is written only by `tools/sync/sync.mjs`. Never hand-edit it.
- `brain/graph.json` and the generated blocks in `brain/patterns/*.md` come from
  `tools/sync/brain/build-brain.mjs`. `brain/prerequisites.md` and the hand-written sections are
  the user's; add a prerequisite edge only after the user approves that line. To propose one before approval, write
  `- draft: <prerequisite> -> <pattern>`: the builder ignores such a line, and the Brain tab shows it as "drafted,
  awaiting your approval". When the user approves it in chat, rewrite it as `- <prerequisite> -> <pattern>` and
  rebuild the brain.
- A `Monitor` on `data/events.log` wakes the session. On `SUBMISSION`: follow the spec's tutoring
  loop. Failure: reproduce it on `lastTestcase`, ask one narrow question, never reveal the root
  cause. Accepted: one check question, no praise. Record each submission in the problem's
  `NOTES.md`.
- `AUTH_EXPIRED`: tell the user, then walk the cookie refresh below one step at a time.
  `SHAPE_ERROR`: stop and report the `errors/` file, don't guess a fix. `POLL_ERROR`: record only.
  `BRAIN_ERROR`: the watcher's automatic `brain/` rebuild failed (polling is unaffected): record it,
  tell the user, and rebuild by hand at wrap-up.
- New problems: create `<topic>/<difficulty>/<NNNN>-<slug>/NOTES.md` on first analysis. Synced
  problems get no `Solution.java` stub; the stub flow above is only for problems solved locally.
- The user allowlisted `sync.mjs smoke|backfill|watch` as exact commands. Run them exactly as
  `/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode-journey/tools/sync/sync.mjs <mode>`, with no
  extra pipes or flags, or they run in the no-network sandbox and appear to hang.
- Tests: `node --test "/Users/mullaguri.thanuj/leetcode-journey/tools/sync/test/*.test.mjs"` (77 tests after the Brain stage; 76 on
  2026-12-31). The server-backed ones need a local listen the sandbox blocks, so ask the user to
  run it in their terminal and paste the `ℹ tests/pass/fail` lines. Never claim they pass unrun.
- Folder UI (read-only, live, localhost only): the user starts it in a terminal with
  `/opt/homebrew/bin/node --watch /Users/mullaguri.thanuj/leetcode-journey/tools/ui/server.mjs` and opens
  `http://127.0.0.1:4173/` (`UI_PORT` overrides the port). It has three tabs: Progress, Problems (the problem
  list, and per problem the attempt replay with line diffs and the rendered `NOTES.md`) and Brain (an Obsidian-style force-directed graph of
  problems and patterns that you can drag, pan and zoom, with a hover spotlight, plus pattern notes and prerequisite edges). Hot reload: with `--watch`, Node restarts the server by itself when
  `server.mjs`, anything under `tools/ui/lib/` or the `tools/sync/` modules it imports change (a syntax error
  makes it wait and recover once fixed), and the open page reloads itself after the restart (the SSE hello carries a
  boot id) and on any edit under `tools/ui/public/` (a `reload` event). Without `--watch` the page still reloads
  for `public/` edits, but changes under `lib/` need a manual restart, because those modules load once at start.
  Do not use `--watch-path`: it replaces the import-graph watching. It reads
  `progress.json` at the repo root, which holds the same levels, evidence, misconceptions and review queue as
  `skill-map.md` in the shape given in
  `tools/docs/specs/2026-12-31-folder-ui-design.md`. Whenever state is saved, write `progress.json` too.
  Tests: `node --test "/Users/mullaguri.thanuj/leetcode-journey/tools/ui/test/*.test.mjs"`; `server.test.mjs` opens a
  port, which the sandbox blocks, so ask the user to run it and paste the `ℹ tests/pass/fail` lines.
- Git: local repo, no remote. `data/` is git-ignored on purpose (it holds the user's code and
  submission history), so git does not back it up. At the end of each session, after updating
  `JOURNEY.md`, `skill-map.md`, `progress.json` and `NOTES.md`, rebuild the second brain (the watcher already does it when
  it syncs a problem for the first time, but it runs only while a session is open and `backfill` does not
  trigger it, so do it here as well; it is idempotent) with
  `/opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode-journey/tools/sync/brain/build-brain.mjs` (no network;
  writes only `brain/`, and never overwrites hand-written sections or `prerequisites.md`). Then commit
  those changes locally, `brain/` included, so git records the journey. Never commit anything under
  `data/` or the credentials file.
- Pipeline tests: submissions 2228746110 (LeetCode's empty template, Compile Error) and
  2228746397 (hard-coded `{-1,-1}`, Wrong Answer) were sent on 2026-12-31 only to test the sync.
  When the catch-up lists them, record them in the Two Sum `NOTES.md` as pipeline tests with no
  learning signal. Don't tutor on them.

### Cookie refresh (on `AUTH_EXPIRED`)

One step per message, with a Done / Not done check after each. Cookie values never go through chat.

1. User, in Chrome: log in to leetcode.com, DevTools > Application > Cookies >
   `https://leetcode.com`, copy `LEETCODE_SESSION` and `csrftoken` into a plain-text editor as two
   lines `LEETCODE_SESSION=<value>` and `csrftoken=<value>`, then copy both lines.
2. User, in their terminal:
   `pbpaste | /opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode-journey/tools/sync/write-credentials.mjs`
   (expect `credentials written (values not shown)`), then copy something harmless.
3. Claude checks the file mode is 600 and parses, printing no values, then runs `smoke`, then
   restarts `watch`.

## Preferences (fill in as they are learned)

- Language: Java 21 (set 2026-12-31; `javac`/`java` on PATH). Judge the user's code by
  compiling and running it, not by reading it.
- Run command pattern (absolute paths, output to a temp dir):
  `OUT=$(mktemp -d) && javac -d "$OUT" <dir>/Solution.java <dir>/<Name>Test.java && java -cp "$OUT" <Name>Test`
- Goal (set 2026-12-31): pattern mastery, no deadline. Work through the patterns in prerequisite
  order at the user's pace, each to 4/5 before moving on. No timeline pressure.
- Starting level: placed by the first diagnostic (Two Sum, 2026-12-31). See `skill-map.md`.
