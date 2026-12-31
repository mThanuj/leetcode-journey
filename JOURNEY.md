# LeetCode journey

Chronological log. One dated entry per session.

## 2026-12-31: Two Sum (#1), first tutored session

**Worked on:** `arrays/easy/0001-two-sum`. Socratic diagnostic, then the hash-map approach, edge cases,
costs, the overflow check, and a spaced review of the duplicate-overwrite argument. Coded on leetcode.com
(synced).

**Outcome:** Accepted on the first real submission (2228807144, 66/66, 2 ms). A second Accepted
(2228813361) refactored to one hash lookup per iteration. A third (2228814467) is a resubmit, Accepted per
the user's report, no learning signal. The two earlier submissions (2228746110, 2228746397) were pipeline
tests and are recorded as such. Skill map at the end: overall 63%, strongest hash-map idea and Java
implementation (4/5), weakest constraint / overflow analysis (2/5). Details in `skill-map.md`.

**What was hard:**
- Duplicate overwrite in the map: needed a direct explanation after two misses, and the spaced review
  still needed narrowing questions.
- Worst-case arithmetic against `int` limits: two misses, then an explanation.
- Saying what a HashMap operation costs and what that depends on (first said insert is O(log n)).
- Habit: gives the conclusion and skips the requested trace, arithmetic or costs until asked again.

**Revisit:**
- Duplicate-overwrite argument, unprompted, around 2027-01-03.
- Overflow / constraint check on a fresh example.
- Per-operation HashMap cost assumption.

**Tooling changes this session:**
- Poll interval changed from 90 s to 45 s (`WATCH_INTERVAL_MS` in `tools/sync/watch.mjs`, the matching test,
  the `CLAUDE.md` line, and the spec line). Measured gaps between polls were 46.8 s and 46.5 s. The user ran
  the sync test suite afterwards: 63 tests, 63 pass, 0 fail (including the 45 s interval test). Committed.
- Poller gap fixed: submission 2228814467 was caught mid-judging and saved with an empty verdict and
  `statusCode` 16, emitted as `SUBMISSION ... -`, and never re-fetched. Root cause: finality was decided from
  a numeric `statusCode` alone, and a live in-flight submission carries one (16, null runtime and memory).
  A second defect hid behind it: `dedupeById` kept the stale `{id, titleSlug}` pending stub over the fresh
  list entry, so a retried submission would have lost its verdict anyway. Fix in `tools/sync/ingest.mjs`:
  an empty list verdict is pending, and later entries override earlier ones when de-duplicating. New tests
  in `tools/sync/test/inflight.test.mjs` (4, red before the fix, green after; they use an in-process
  client). The stale files were moved to a backup and the submission re-fetched: now Accepted, 10, 66/66.
  The user then ran the full sync suite: 67 tests, 67 pass, 0 fail. Committed.
- Backfill edge case fixed: a pending entry kept only `{id, titleSlug}`, and backfill never meets that id
  again on later pages. So a submission in flight during backfill could be saved as final from `statusCode`
  16, and one whose detail was merely late lost its verdict and timestamp. Fix in `tools/sync/ingest.mjs`:
  a pending entry keeps the list fields it was seen with, so an empty verdict stays pending (the first
  `watch` poll records it) and a known verdict survives the retry. 3 new tests in `inflight.test.mjs` (red
  before, green after); one assertion in `watch.test.mjs` updated to the new pending shape.
- Second brain built for the first time: `brain/` did not exist because nothing ran
  `tools/sync/brain/build-brain.mjs`. Now `brain/graph.json` (Two Sum plus its `array` and `hash-table`
  pattern nodes) and `brain/patterns/*.md` exist, with an empty `prerequisites.md`. `CLAUDE.md`'s
  end-of-session Git step now says to rebuild it before committing. Still empty: the hand-written pattern
  sections (recognition cues, template, mistakes, mastery) and the prerequisite edges, which the user owns
  and approves.
- Second brain now rebuilds itself: `watch` calls the builder whenever a poll saves a problem for the first
  time (`onNewProblems` hook, wired in `sync.mjs`), even if that poll then fails, and a failing rebuild is
  recorded as `BRAIN_ERROR` without failing the poll. The signal is collected by a callback that outlives
  `withRetry`, because a retried ingest skips what an earlier attempt already saved (a test proves it, and
  fails when the accumulator is reset). 6 new tests in `brain-trigger.test.mjs`; the in-process fake client
  moved to `test/support/inprocess-client.mjs`. `backfill` does not trigger a rebuild. The user ran the
  full sync suite: 76 tests, 76 pass, 0 fail. Committed.

**Pending on the user:** nothing for this fix.
