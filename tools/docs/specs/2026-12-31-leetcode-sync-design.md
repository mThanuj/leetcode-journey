# LeetCode journey sync: design

Date: 2026-12-31
Status: draft, awaiting user review (not yet in a git repo, so not committed)

## Goal

The user solves problems directly on leetcode.com. A background poller pulls their
submissions and run details into this folder. Claude analyzes failures, teaches from them with
the `socratic-tutor` skill, and builds a pattern graph ("second brain") from problem tags so
learning follows real prerequisites.

This replaces the local `Solution.java` + harness flow for new problems. The existing
`arrays/easy/0001-two-sum/` folder stays as it is.

## Decisions (made with the user, 2026-12-31)

| Topic | Decision |
|---|---|
| Authentication | LEETCODE_SESSION and csrftoken cookies in a local file outside the journey folder |
| Sync trigger | Background polling while a session is open |
| History | Backfill everything once, then incremental |
| Approach | Dependency-free Node poller; Claude reacts to its output; polling itself spends no tokens |
| Second brain | Pull tags and similar questions; build a pattern graph in `brain/` |

## Non-goals (YAGNI)

- No always-on service (`launchd`) in v1. The poller runs while a Claude session is open.
- No separate analysis file tree. Analysis lands in `NOTES.md`, `JOURNEY.md`, `skill-map.md`.
- No web UI. The graph is `graph.json` plus markdown notes.
- No third-party LeetCode client.

## Layout

```
~/.config/leetcode-journey/credentials.env   LEETCODE_SESSION=..., CSRFTOKEN=...  (mode 600)
~/leetcode/
  CLAUDE.md  JOURNEY.md  skill-map.md
  tools/
    sync/                  poller + graph builder + tests (Node, no dependencies)
    docs/specs/            this document
    topics.json            LeetCode tag slug -> topic folder name (e.g. "array" -> "arrays")
  data/                    written by the poller only, never hand-edited
    state.json
    events.log
    problems/<slug>.json
    submissions/<id>.json
    submissions/<id>.<ext>
    errors/<timestamp>.json   raw responses saved on SHAPE_ERROR
  brain/
    graph.json             generated
    prerequisites.md       hand-maintained, approved by the user
    patterns/<pattern>.md  one note per pattern; generated stub + hand-written sections
  <topic>/<difficulty>/<NNNN>-<slug>/NOTES.md   per-problem timeline, written by Claude
```

Topic folder = `topics.json` lookup of the problem's first LeetCode tag, falling back to the
tag slug. Claude creates a problem folder and its `NOTES.md` the first time it analyzes that
problem. The poller never writes outside `data/`.

## Poller (`tools/sync/sync.mjs`)

Node 18+, built-in `fetch`, `node:test` for tests. No dependencies.

**Credentials.** Reads `~/.config/leetcode-journey/credentials.env`. Refuses to start if the
file is not mode 600. Sends cookies only as `Cookie` and `x-csrftoken` headers, never as
command-line arguments, and never writes them to logs. Requests carry a generic User-Agent
(`leetcode-journey-sync/1`) and nothing else identifying.

**Modes.**
- `backfill`: pages through the full submission list, newest to oldest, saving details for
  every final-state submission. Throttled to at most 1 request per second. Resumable via a
  cursor in `state.json`. Emits no per-submission events, only `BACKFILL_DONE` and errors.
- `watch`: started only after `BACKFILL_DONE`. Every 45 seconds with up to 20% jitter, reads
  the newest page of the list and fetches details for ids that have no file yet. Emits one
  `SUBMISSION` event per new final-state submission. A submission is pending while the list
  shows no verdict text (live 2026-12-31: numeric `statusCode` 16, null runtime and memory, empty
  verdict) or `submissionDetails` has no numeric `statusCode`. A pending submission keeps the list
  fields it was seen with and is retried on the next poll; a fresh list entry, when there is one, supplies
  its verdict. Backfill walks older pages only, so an entry it saw without a verdict stays pending and the
  first `watch` poll records it.

**Problem metadata.** On first sight of a slug, fetches the question and saves
`data/problems/<slug>.json`: `frontendId`, `title`, `difficulty`, `topicTags[{name,slug}]`,
`similarQuestions[{titleSlug,title,difficulty}]`, `fetchedAt`.

**Submission files.** `data/submissions/<id>.json` expected fields: `id`, `titleSlug`,
`lang`, `statusDisplay`, `timestamp`, `runtime`, `memory`, runtime/memory percentiles,
`totalCorrect`, `totalTestcases`, `lastTestcase`, `expectedOutput`, `codeOutput`,
`compileError`, `runtimeError`, `code`. Also `<id>.<ext>` with the code as a plain file
(extension from the language). Field names are from memory and are confirmed by the live
smoke test before any backfill.

**Writes.** Atomic (write to a temp file, then rename). Files are keyed by submission id and
a submission is "seen" when its JSON exists, so re-runs and restarts never duplicate or
half-write.

**`state.json`.** `status` (`ok` | `auth_expired` | `blocked`), `backfill.complete`,
`backfill.cursor`, `lastPollAt`, `lastError`.

**`events.log`.** Append-only, one tab-separated line per event:
`<ISO8601>  <TYPE>  <submissionId or ->  <slug or ->  <verdict or detail>`.
Types: `SUBMISSION`, `BACKFILL_DONE`, `AUTH_EXPIRED`, `POLL_ERROR`, `SHAPE_ERROR`, `BRAIN_ERROR`.

## Tutoring loop (Claude)

A `Monitor` on `data/events.log` wakes the session. Events for the same problem within 60
seconds are handled together.

- **Failed submission** (Wrong Answer, TLE, MLE, Runtime Error, Compile Error): Claude
  reproduces the failure by compiling and running the user's code on `lastTestcase`, finds
  the root cause, and does not reveal it. It asks one narrow question that exposes it. The
  `socratic-tutor` rules apply: explain only after 2-3 failed attempts, then re-test the same
  idea from a different angle.
- **Accepted:** no praise. One question checking why it works or its complexity. Levels rise
  only on earned evidence per the skill's evaluation rules.
- **Records:** `NOTES.md` gets a timeline row per submission (id, verdict, root cause, help
  needed). Recurring mistakes feed `skill-map.md` misconceptions and spaced-review picks.
  `JOURNEY.md` gets one entry per session.
- **After backfill:** Claude produces a one-time baseline (counts by topic and difficulty,
  acceptance, most common failure types) and proposes the starting skill map from it.

## Second brain (`brain/`)

Derived and rebuildable, except the hand-maintained parts. `watch` rebuilds it whenever a poll saves a
problem for the first time (also when that poll later fails, since the files are on disk). A failing rebuild
emits `BRAIN_ERROR` and never fails the poll. `backfill` does not trigger a rebuild; run `build-brain.mjs`
after it.

- `graph.json`: nodes are problems and patterns. Edges: problem -> pattern (from tags),
  problem <-> problem (from LeetCode's similar questions), pattern -> pattern (prerequisite,
  from `prerequisites.md`).
- `patterns/<pattern>.md`: when to recognize it, the template, problems done (links),
  mistakes seen in the user's submissions, mastery level, prerequisite and unlocks links, in
  Obsidian-style `[[links]]`. The builder creates missing stubs and never overwrites
  hand-written sections.
- `prerequisites.md`: hand-maintained. LeetCode publishes no pattern prerequisites and its
  tags are coarse (many problems carry "Array" plus several others), so Claude drafts edges
  and the user approves them before they count.
- **Use by the tutor:** pick the next problem from a pattern whose prerequisites are at level
  4 or higher and whose own level is lowest. Spaced review draws from low-level patterns and
  recent mistakes. Mastery comes from earned skill-map levels, not accepted-problem counts.

## Failure handling

LeetCode's GraphQL API is unofficial and can change without notice, so the poller fails
loudly.

- Cookie expired (auth error on an authenticated call): stop cleanly, set
  `status=auth_expired`, emit `AUTH_EXPIRED`. Claude tells the user and walks through
  re-pasting, one step at a time.
- Bot challenge or 403 that is not an auth error: set `status=blocked`, back off and keep
  retrying, emit `POLL_ERROR`.
- Rate limit, 5xx, network error: exponential backoff from 90 s, capped at 15 min, resumes
  automatically. Emit `POLL_ERROR` after 5 consecutive failures.
- Interrupted backfill: resumes from `backfill.cursor`.
- Unexpected response shape: save the raw response to `data/errors/<timestamp>.json`, emit
  `SHAPE_ERROR`, never guess.

## Testing

Test-first with `node:test`.

- A local fake LeetCode server serves canned pages. Tests cover pagination to the end,
  running twice with no duplicates, resume after a kill mid-backfill, backoff on 429, the
  expired-cookie path, pending -> final, atomic writes, and cookies never appearing in logs
  or process arguments.
- The graph builder is tested on fixtures: expected edges, and no overwriting of hand-written
  note sections.
- Live smoke test once credentials exist: one list page, one submission detail, one question
  call; confirm the field set matches the parser. Nothing is backfilled before this passes.

## Rollout

1. User approves this spec; Claude writes the implementation plan.
2. Build the poller and builder against the fake server (no credentials needed).
3. Credentials setup, one step at a time with a Done / Not done check: the user copies the
   cookies in the browser, then runs one command that writes them from the clipboard into
   the credentials file with mode 600. Cookie values never pass through the chat.
4. Live smoke test, then the throttled backfill in the background.
5. Baseline report and first graph build. The user approves the drafted prerequisites.
6. Start `watch` and the `Monitor`. Update `CLAUDE.md` (new workflow, `tools/` exception,
   `brain/` and `data/`) and the memory note. Retire the stub flow for new problems.

## Open items and assumptions

- The folder is not a git repo. `data/` holds the user's code and full submission history. If
  the user later runs `git init` or pushes anywhere, `data/` should be git-ignored by default.
  Not decided; do not init git without being asked.
- Parked tutoring question: why `mem.put` overwriting an old index on a repeated value is
  safe (Two Sum, `skill-map.md` order and duplicates). Resume after the first real
  submission.
- The poller runs only while a session is open. An always-on `launchd` job is a later
  option.
- API field and query names are unverified until the live smoke test. So is how an expired
  cookie presents (HTTP status versus a GraphQL error body); the poller's auth-expired
  detection is finalized from the smoke test.
