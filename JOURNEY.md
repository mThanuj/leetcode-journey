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

## 2026-12-31 (second problem): LeetCode 3942, Minimum Operations to Sort a Permutation

**Worked on:** `arrays/medium/3942-minimum-operations-to-sort-a-permutation`. The user asked for #3942 by
number. I could not recall it and `leetcode.com` blocks plain requests (Cloudflare), so I fetched the
statement from a mirror (`leetcode.doocs.org`) after the user allowed that domain in the ACC Dashboard, and the
user confirmed the text against leetcode.com before any tutoring. Then a 38-question Socratic session: what
the two operations do, why neighbouring pairs never change, circle direction, the two cost formulas, edge
cases, and the cost at n = 10^5. Coded on leetcode.com (synced).

**Outcome:** 5 submissions in about 6 minutes. Three Wrong Answer (607, 613 and 844 of 1001 tests), then
Accepted on 2228882265 (1001/1001, 4 ms, 87.6th percentile), then a one-line cleanup, also Accepted
(2228882509). Every failure was an implementation slip on something the discussion had already covered. The
exhaustive check I ran (every permutation up to n = 9, 409,113 of them) found zero wrong answers for the
accepted code. Skill map: overall 63%; strongest are the effect of the operations and the -1 test (4/5);
weakest is turning the rules into code (2/5). Details in `skill-map.md`.

**What was hard:**
- Why a reverse is needed: three attempts anchored on where the 0 sits; it is the circle's direction.
- Why `[2,0,1,3]` can never be sorted: three misses before the neighbour-pairs explanation.
- The descending cost formula: first `n - i - 1`, found by testing on more than one example.
- Code slips: the `n > 2` guard, the pair that ends in 0, and `+ 1` instead of `+ 2`.
- Habit: gives a neighbouring answer or skips the requested derivation until asked again.

**Revisit:**
- Around 2027-01-03: re-derive both formulas without notes, and the duplicate-overwrite argument from Two Sum.
- Check a formula against a brute force before submitting.

**Tooling and setup this block:**
- The second-brain hook worked live: the first #3942 submission added the problem and its `array` edge to
  `brain/graph.json`, with no `BRAIN_ERROR`.
- The user added `leetcode.doocs.org` to the ACC domain allowlist. It can be removed from the Dashboard's
  Domains tab. A reference note on getting statements is in the auto-memory.
- Hand-written pattern notes and prerequisite edges in `brain/` are still empty and are the user's to approve.

**Pending on the user:** nothing.

## 2026-12-31 (tooling): folder UI, stage 1

**Built** on branch `folder-ui-stage-1` (not merged): a read-only, live, localhost-only web UI for this folder
under `tools/ui/` (zero dependencies). Stage 1 is the server, the readers, the sync status strip, the live
stream and the Progress tab, plus a first `progress.json` at the repo root that holds the levels, evidence,
misconceptions and review queue in machine-readable form. Spec: `tools/docs/specs/2026-12-31-folder-ui-design.md`.
Plan: `tools/docs/plans/2026-12-31-folder-ui-stage-1.md`. Stages 2 (Problems replay) and 3 (Brain explorer) are
planned in the spec and not built.

**Verified here:** 58 of 61 UI tests pass in the sandbox. The 3 socket tests (`server.test.mjs`) hit
`listen EPERM` in the sandbox, so the user ran all 61 in their own terminal: 61 pass, 0 fail. The real folder renders through the page code with no panel errors. The page was
loaded in a browser against the user's running server: every request returned 200 (only `/favicon.ico` 404s),
and one layout bug (the badge column made the level bars misalign) was fixed. An accessibility scan scored 95/100
(1 serious, 10 moderate); after adding an h1, a skip link, a `<noscript>` message and darker muted text it scored
97/100 (0 serious, 2 moderate). The keyboard audit found no focus trap and a visible focus indicator on all four
toggles. The last two moderate findings were then fixed on branch `ui-a11y-landmarks-live-region` (the user said "fix all open
ones"): a `<nav aria-label="Sections">` with four in-page links, and the status strip no longer a live region. One
fixed `#status-announce` region in `index.html` announces the status without the poll age, only when it changes,
and not on the first paint. The scan then scored 100/100 (0 violations, 2 manual-review warnings about the
decorative status symbol, which axe cannot test). With a fresh page load the keyboard audit found the skip link at
step 1, activating it worked, and there was no trap. The user then ran all 64 UI tests in their own terminal: 64 pass, 0 fail.
The branch was fast-forwarded into `main` (518bef3).

**A mistake worth keeping:** a scripted spec edit used `String.replace` with a replacement containing a dollar
sign and a backtick, which JavaScript expands to "the text before the match". It pasted the spec's opening
(4849 characters) into the middle of a paragraph, and I committed that (6d99483) after only grepping for TBD.
It surfaced when the next edit found an anchor twice. Fixed in 17f222a after confirming the pasted chunk was
byte-identical to the real opening. Edit scripts now slice strings instead of calling `replace`, and I check a
diff by reading it.

**Pending on the user:** nothing for stage 1. Stages 2 (Problems replay) and 3 (Brain explorer) need their own plan
and approval.

## 2026-12-31 (tooling): folder UI, stage 2 (Problems tab)

**Built** on branch `folder-ui-stage-2` from the plan `tools/docs/plans/2026-12-31-folder-ui-stage-2.md`: three read-only
routes (`/api/problems`, `/api/problems/<slug>`, `/api/submissions/<id>`), a problems table, and a replay page per
problem. The replay shows every attempt, the failing case (input, your output, expected output, or the compile
error), the code as a line diff against the previous attempt, and the rendered `NOTES.md`. Attempts step with
links and with the left and right arrow keys. Also: a line differ, a markdown renderer that escapes everything and
emits no raw HTML, a hash router, and a tab bar.

**Verified here:** 133 of 133 non-socket UI tests pass; the plan's dry run had predicted 130, and the three
scan-driven tests added since make 133. The user ran all 136 UI tests (the 133 plus the 3 socket tests) in their
terminal: 136 pass, 0 fail. In the browser, against the restarted server, the list, the replay (Two Sum: five
attempts, the diff, the notes) and the not-found state all render from real data. The accessibility scan went
95 to 98 to 100/100 on the Problems list, the replay and the Progress page. Four findings were fixed, each with a
test first: unchanged code lines had a whitespace-only gutter, note headings fell to 10px, the tab links and
attempt rows were under 44px, and two links called "Progress" went to different places (the in-page one is now
"Skill levels"). The keyboard audit found the skip link and visible focus on every control; the "focus trap" at
step 13 is the tab order returning to the first control.

**Not verified:** the arrow keys and clicking the links (the browser tool here cannot press keys or click; only the
hash-change path was checked). Commit `e7952b7` carries the browser-facing changes; the journal and `CLAUDE.md`
changes follow.

**A slip worth keeping:** the plan's dry run had been done in a scratch copy, and the real build re-ran every step.
A stage 1 test asserting `/api/problems` returns 404 would have failed, and the plan now includes the edit for it.
Also, for the first browser check the page was stale (same-document navigation keeps the old script); a fresh
query string fixed it. Future checks should load a fresh URL.

**Pending on the user:** whether to merge `folder-ui-stage-2` into `main` (stage 3 is planned on top of it).

