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
- Poller gap found, not fixed: submission 2228814467 was saved with an empty verdict and `statusCode` 16,
  emitted as `SUBMISSION ... -`, and will not be re-fetched. Suggested follow-up: treat an empty
  `statusDisplay` as not final in `tools/sync/leetcode.mjs`, add a test, and remove the stale files so they
  are fetched again. Waiting on the user's go-ahead.

**Pending on the user:** go-ahead on the poller follow-up (empty-verdict submissions treated as not final).
