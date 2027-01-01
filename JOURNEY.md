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
attempts, the diff, the notes) and the not-found state all render from real data. Final scans: the Problems list
100/100, the replay 100/100 (98 before its fixes), and the Progress page 100/100 (98 before the link rename). Four findings were fixed, each with a
test first: unchanged code lines had a whitespace-only gutter, note headings fell to 10px, the tab links and
attempt rows were under 44px, and two links called "Progress" went to different places (the in-page one is now
"Skill levels"). The keyboard audit found the skip link and visible focus on every control; the "focus trap" at
step 13 is the tab order returning to the first control.

**Not verified:** the arrow keys and clicking the links (the browser tool here cannot press keys or click; only the
hash-change path was checked). Commit `e7952b7` carries the browser-facing changes; the journal and `CLAUDE.md`
changes follow.

**Worth keeping:** the dry run in a scratch copy caught a stage 1 test that asserted `/api/problems` returns 404; the
plan now includes the edit for that test, so the real build did not hit it.
Also, for the first browser check the page was stale (same-document navigation keeps the old script); a fresh
query string fixed it. Future checks should load a fresh URL.

**Merged:** `folder-ui-stage-2` was fast-forwarded into `main` at the user's request, before stage 3 started.

## 2026-12-31 (tooling): folder UI, stage 3 (Brain tab)

**Built** on branch `folder-ui-stage-3` from `tools/docs/plans/2026-12-31-folder-ui-stage-3.md`: a `/api/brain` route and
reader (the graph, the pattern notes, the approved prerequisite edges and the drafts, kept apart), a deterministic
layered graph layout, and the Brain tab: an SVG graph of problems and patterns (✔ on solved problems), a pattern
list with counts, the prerequisites with drafts marked "drafted, awaiting your approval", and the selected pattern's
note. The sync suite gained one test that pins the rule that a `- draft:` line is never an edge.

**Verified here:** 173 non-socket UI tests pass (the 133 from stage 2 plus 40). The pinning test passes, and a
mutation that makes the parser accept drafts fails it. In the browser, against the restarted server, the Brain page
renders from the real `brain/` folder: two patterns, two solved problems, the empty prerequisites state, and the
`array` note with its problem links and no generated-block comments. Keyboard audit: every graph node is reachable
with a visible focus ring, the skip link works, no focus trap.

**Scans:** the first scan of the Brain page was 94/100 with one serious violation, `label-content-name-mismatch`:
the problem nodes' accessible names did not contain the text drawn on them (`✔ 1`). Fixed by building the label
from the drawn text, with a test. A second scan still failed, because each problem node also had a `<title>`
child, which put the title into the visible text. The title child is gone, and the scan went to 100/100 with 0
violations. The title still reaches screen readers through the accessible name and the problems table; the hover
tooltip with the title is gone. That is a visible change to tell the user about.

**Not verified:** the approved (solid) and drafted (dashed) arrows in the browser. No draft line exists in the
user's `brain/prerequisites.md`, and adding one is the user's to do; the arrow styles are covered by unit tests
only. Also left as warnings for manual review: the `▲` symbol (the contrast check cannot test symbols), text
over graph lines that the scanner could not resolve, and the Brain tab's 40px width, below the 44px recommendation.
The last scan reported "Not saved", so it is not in the trend history. The socket tests and the sync suite need the
user's run.

**Run by the user:** one terminal paste, 253 tests, 253 pass, 0 fail. That equals the 176 UI tests (socket tests
included) plus the 77 sync tests, so it covers both suites.

**Pending on the user:** whether to merge `folder-ui-stage-3` into `main`.

## 2026-12-31 (third problem): LeetCode 2848, Points That Intersect With Cars

**Worked on:** `arrays/easy/2848-points-that-intersect-with-cars`. The user started it while the repo was being
pushed to GitHub in the background. As with 3942, the statement came from the mirror `leetcode.doocs.org` and the
user confirmed it matched leetcode.com before any tutoring. A short diagnostic (five questions), then the user coded on
leetcode.com (synced), then a discussion of the second idea and its cost.

**Outcome:** 2 submissions, both Accepted, no wrong ones. 2228965595: sort and merge, 807/807, 6 ms (29th
percentile). 2228971848: a `boolean[101]` marking every point, 807/807, 3 ms (63rd percentile), submitted about 13
minutes later after the user's own idea ("since each element is under 100, we can use a frequency array"). I
compiled both and checked them against a brute force on 200,000 random cases plus named edge cases (single `[4,4]`,
touching, nested, duplicates, full range): 0 mismatches. The brute force in that check is itself a boolean array, so
it confirms the two solutions agree more than it proves independence. Skill map: overall 43%; strongest is marking
points (4/5, proposed unprompted); difference array / prefix sum and edge cases were not probed. Details in
`skill-map.md` and `progress.json`.

**What was hard:**
- Inclusive endpoints: the first answer found the lost points but vaguely; the single-car probe `[4,4]` was needed.
- The merge trace was never given in words ("we get 7", then "its too big to type here"); the code stood in for it.
- Cost of the array version: first O(N * 2) (the endpoints), corrected to O(N * 100) after "100 cars, all [1,100]".
- "Less steps but faster" for the array version, with no step counts. Not resolved.
- Coordinates up to 10^9: first "a hashset if space wasnt an issue"; after "one car [1, 10^9], how many insertions?"
  the user went back to sort and merge.
- The check question about the `Math.max` in the merge step got "idk" twice and the trace on `[[1,10],[2,3]]` got
  "idk"; the user asked to mark the problem complete. I closed it and did **not** count it as a pass.

**Revisit:**
- Around 2027-01-03: re-solve without notes, say the merge trace in words, and re-ask the `Math.max` question.
- Difference array / prefix sum over 1..100 (the third tag, not discussed yet) and the edge cases.

**Tooling and setup this block:**
- The second-brain hook worked live again: before any manual rebuild, `brain/graph.json` and a new
  `brain/patterns/prefix-sum.md` already held 2848 and its edges. A rebuild at the end of the session shows 3 problems,
  3 patterns (array, hash-table, prefix-sum, the last one new) and 6 tag edges, and `data/events.log` has no
  `BRAIN_ERROR`.
- The prefix-sum, hash-table and array pattern notes and the prerequisite edges in `brain/` are still the user's to write
  and approve.

**Pending on the user:** nothing.

## 2026-12-31 (tooling): hot reload for the folder UI

**Asked for** by the user: the UI server should be hot reloadable. Design approved in chat (launch with `--watch`;
the other options offered were a server that relaunches itself under `--watch`, or a different design).

**Checked first, in a scratch directory:** `node --watch main.mjs` restarts when a module the entry point imports
changes and does not restart for a file in a `public/` folder; on a syntax error it prints the error, waits, and
restarts by itself once the file is fixed; `--watch-path` replaces the import-graph watching (a `lib/` edit did not
restart it), so it is not used.

**Built:** `lib/stream.mjs` gained a per-process boot id in the `hello` event, an optional `publicDir` whose changes
send one debounced `{"type":"reload"}` event, and a public `reload()`; `server.mjs` passes its `publicDir` to the
stream; `public/live.mjs` holds the pure `nextAction(message, boot)` the page uses (`reload` / `load` / `none`);
`public/app.mjs` calls it, and a different boot id after a reconnect reloads the page. Start command is now
`/opt/homebrew/bin/node --watch /Users/mullaguri.thanuj/leetcode/tools/ui/server.mjs`; `CLAUDE.md` says so.

**Verified here:** the new tests failed first (module missing, no `boot`, no `reload`), then passed. 185 of 185
non-socket UI tests pass (173 before, plus 12: 4 in `stream.test.mjs`, 7 in `live.test.mjs`, 1 in
`server-reload.test.mjs`, which builds the server without listening and checks the `publicDir` wiring). My first
run of the full suite printed no summary, because the shell did not split the file list into arguments; I noticed
the missing summary and reran it with `xargs`.

**Not verified:** a real restart under `--watch` with the port rebinding, and the page reloading in a browser. The
sandbox blocks listening, so both need the user's terminal. `server.test.mjs` also needs the user's run.

## 2026-12-31 (tooling): status strip moved to a footer, and the Brain tab no longer scrolls the page

**Asked for** by the user: the "sync ok" strip was disturbing the view (it was a bar stuck to the top of the window).
Design approved in chat: a `<footer>` after `<main>`, at the end of the page while sync is `ok`, stuck to the bottom
edge only when the tone is warn or bad. The other options offered were always pinned and never pinned.

**Built:** `renderStatusStrip` outputs a `<footer>` and `renderFrame` puts it after `</main>` (tab bar first, then
the view, then the footer); `.strip` lost `position: sticky; top: 0`; `.strip-warn, .strip-bad` are `position: sticky;
bottom: 0`; `html` has `scroll-padding-bottom: 4rem` so a focused element stays clear of a pinned footer; the `h2`
jump-link offset went from 4.5rem (it existed to clear the old top bar) to 1rem.

**Second report, same session:** clicking Brain scrolled the page down and the tab bar went out of sight. Reproduced
first (hash change to `#/brain`, viewport screenshot: heading at the top, no tab bar, `main` focused). Cause: the view
switch called `main.focus()` with no options; `main` is taller than the window, so the browser scrolled its top edge to
the top of the window. Fix: `public/focus.mjs` `focusMain()` focuses with `{ preventScroll: true }`, used by the
hashchange handler. Focus still lands on `main`. The skip link keeps the plain `focus()` on purpose, because jumping to
main is its job. The same code path covered the Problems tab, which was affected too. The bug dates from the Problems tab
stage, not from this session's footer change.

**Verified here:** the new tests failed first, then passed; 190 of 190 non-socket UI tests pass (188 after the footer,
plus 2). In the browser against the running server: the page snapshot shows the footer as `contentinfo` after `main`;
accessibility scan 100/100 with 0 violations (3 warnings for manual review: the `●` symbol, which two contrast rules cannot test, and
the Brain tab link at 38px wide, under the 44px recommendation); the viewport screenshot after the fix shows the tab bar in view with `main`
still focused; keyboard audit on a fresh load: skip link found at step 1 and activated, no focus trap, no focus
jumps, no visibility issues. My first keyboard audit reported "skip link not found" because the audit started with
focus already on it from earlier browser steps; the report listed the skip link at step 12, and a fresh load fixed it.

**Not verified:** the pinned (warn/bad) state in a real browser. The browser tool refuses `file://` pages, and I did
not stop the poller to force a warning. It is covered by CSS unit tests only. A pinned footer with five alerts is
taller (up to about five extra lines); that is accepted as the "needs attention" case.

**Mistake worth noting:** the screenshot tool wrote into `/Users/mullaguri.thanuj/leetcode/.playwright-mcp/` and
re-created the old folder path. I removed only my own five files and the two empty folders.

## 2026-12-31 (tooling): Obsidian-style Brain graph

**Asked for** by the user: the first Brain graph (layered boxes in fixed rows) was rejected on sight; they wanted
Obsidian's look. Approved in chat: the graph follows the page theme (light or dark) rather than an always-dark canvas,
and a plain mouse wheel zooms. Spec `tools/docs/specs/2026-12-31-brain-graph-obsidian-design.md`, plan
`tools/docs/plans/2026-12-31-brain-graph-obsidian.md`, built inline on `main` in six tasks.

**Built:** a deterministic force layout in plain JS, no dependencies (`public/force-layout.mjs`); dot size grows with
the number of links; labels sit beside the dots; thin links; hovering or keyboard-focusing a dot dims everything except
it and its neighbours; drag a dot, drag the background to pan, wheel or pinch to zoom, plus Zoom in, Zoom out and Reset
view buttons; positions, zoom and pan survive the page redrawing itself on a live poll and survive switching to a
pattern note. Every dot is still a real link with a text name, and the full problem title shows as visible text on
hover or focus. That is the tooltip the user lost when the earlier graph was reworked, back as text. The layered layout
(`graph-layout.mjs` and its test) is deleted. Setting `prefers-reduced-motion` makes the layout settle at once.

**First, two flaky watcher tests** from the hot-reload work (`stream.test.mjs`, `server-reload.test.mjs`): the plan's
whole-suite run failed about 2 of 3 times under load while the file passed alone. They now keep touching the file until
the first reload shows the watcher is live. After that, eight whole-suite runs in a row printed `tests 190 pass 190
fail 0`.

**Verified here (test counts as printed):** non-socket UI suite after each task: 190, 203, 214, 215, 234. After the
look tuning below: 235 of 235 (command: every `test/*.test.mjs` except `server.test.mjs`). The Task 4 red step failed
as expected (42 tests, 32 pass, 10 fail) before the renderer existed. Five deliberate breakages of `graph-view.mjs`
(click after a drag, wheel not cancelled, spotlight on links, pan-into-view, kicking a settled layout) were each caught
by a test, and the file was restored byte for byte. The 300-node layout settles in 92 to 108 ms in Node, spread over
about 1080 by 1084 units; the test allows 3 seconds and a 1000-unit radius.

**Browser checks that passed** (the user's running server, six dots): the graph animates and settles centred; hover on
`array` lights it and its three problems and dims the rest; dragging a dot moves it, the others re-settle, the URL
stays `#/brain`; a plain click on a pattern dot goes to `#/brain/<pattern>` with the dots exactly where they were; Zoom
in twice spaces the dots out while dots and text keep their size; dragging the background pans; Reset view re-centres;
a live-poll redraw in the middle of this kept the zoom and the dragged positions. Keyboard: Tab reaches a dot, which
shows a focus ring, the same spotlight and the full title. Keyboard audit on a fresh load: 16 focus stops, skip link at
step 1, no focus trap, no focus jumps, 0 focus-visibility issues. Accessibility scan 100/100 with 0 violations on
`#/brain` and `#/brain/array`, and again on `#/brain` after the tuning. Warnings to review by hand (same on every scan):
the `●` symbol in the status footer (two contrast rules cannot test a symbol); seven graph labels, whose background
axe cannot work out under SVG text (labels carry a halo in the page background and use the theme colours); three hidden
`label-full` titles (hidden until hover or focus, by design); the Brain tab link, 40 px wide against the 44 px
recommendation.

**Look problem found and fixed:** the first settled graph was a cramped group in the middle of a large canvas, labels
ran across other dots and links (the `hash-table` label crossed the `array` dot), and labels were underlined by the
site-wide link style. Fix, as its own commit: longer links (130 for problem to pattern, 170 for prerequisites, were 70
and 110), stronger and wider repulsion (9000 over 500 units, were 1500 over 240), weaker pull to the centre (0.01, was
0.02), and `.graph a { text-decoration: none }`. A new test (no dot sits under another dot's label on the real six-dot
graph) failed against the old constants and passes now. In the browser afterwards the six dots are spaced out, labels
are clear of other dots, nothing is underlined. The group is still compact in a wide canvas: fit-to-view never zooms in
past 1, left as is.

**Not verified:** wheel and trackpad-pinch zoom by hand (the browser tool can drag and click, and the zoom buttons were
checked, but not a real wheel or pinch); `prefers-reduced-motion`; the dark theme; Enter on a dot in a real browser (my
Tab presses landed on the Brain tab link because a live redraw reset the focus order, and Enter there went to `#/brain`
with the positions unchanged; the click on a pattern dot was checked, and Enter on a link is the same browser path);
graphs much bigger than six dots in a browser.

**The user's terminal run** (`server.test.mjs` and the sync suite cannot run in my sandbox: all 3 socket tests fail
here with `listen EPERM`). First full run of the UI and sync suites together: `tests 316, pass 315, fail 1`. The
failure was `touching progress.json produces a stream event for the progress area` in `server.test.mjs`, "no stream
event within 4 s". No server code, `lib/` file or that test file had changed since b65d3b5, where the earlier full run
passed, so I treated it as the same watcher timing problem as the two tests fixed first: the test touched
`progress.json` once, the moment the first stream chunk arrived, and one touch is lost if the OS watcher is not live yet.
I could not reproduce it myself. The A/B I handed over (`/tmp/lcj-ab.sh`: 8 full-suite runs of the old test in a scratch
copy, then 8 of the fixed repo) printed: old test, that one test failed in 2 of 8 runs (4007 ms and 4003 ms, the
4 s timeout), nothing else failed; fixed test, 316 of 316 in all 8 runs. The fix keeps touching the file every 400 ms
until the first event arrives, with an 8 s limit. Zero failures in 8 runs is suggestive, not proof, because the old
test failed only 2 times in 8. The sync suite was part of those runs and passed every time.

**Out of scope, noticed:** every live redraw drops keyboard focus from whatever element has it, on all tabs (this is
why the Enter check above failed); `/favicon.ico` returns 404.

**Mistake worth noting:** the screenshot tools again wrote into `/Users/mullaguri.thanuj/leetcode/.playwright-mcp/`
and re-created the old folder. I removed my own files and the empty `.playwright-mcp` folder; the safety check blocked
removing the empty `leetcode` folder itself, so that `rmdir` is left to the user.

## 2026-12-31 (tooling): blue outline round the page after using the tab links

**Reported** by the user with a Safari screenshot: after using the header links (Progress, Problems, Brain) a blue line
was drawn at the top and bottom edge of the page content, "some issue with accessibility".

**Cause:** the global rule `:focus-visible { outline: 2px solid var(--accent) }` also applies to `<main tabindex="-1">`,
which `focusMain()` focuses after every view switch (added for the Brain scroll fix). When nothing was focused before
(Safari does not focus a link on a mouse click), the browser treats that script focus as keyboard focus and draws the
ring round all of `main`. I reproduced it in my own browser (Chromium) with a hash change on a freshly loaded page: the
snapshot showed `main` active and the screenshot had the same blue line under the tab bar.

**Fix:** `main:focus, main:focus-visible { outline: none; }` in `styles.css`. `main` is not a control and is not in the
tab order, so it gets no ring; focus still lands on it, and every control keeps the global ring. The new test in
`a11y.test.mjs` failed first (missing rule), then passed. Same reproduction afterwards: `main` still active, no blue
line. Accessibility scan 100/100 with 0 violations (same 4 warnings as before); keyboard audit on a fresh load: skip link
at step 1 and activated, 0 focus-visibility issues, no trap. Non-socket UI suite: 236 of 236.

**Not verified:** Safari itself (I only have Chromium). Pending the user's check in Safari.

## 2027-01-01 (fourth problem): LeetCode 303, Range Sum Query - Immutable

**Worked on:** `arrays/easy/0303-range-sum-query-immutable`. The user asked which problem to take next; I recommended 303
because "difference array / prefix sum" was still at 0 on the 2848 map, and it needs a cost count at the limits (a
weakness on 2848). The user chose it. The statement was written from memory (the stored problem data holds only the tags,
which match), and the user reported no difference. The user solved it on leetcode.com (synced) after a short tutoring
block before coding, then answered check questions after the Accepted.

**Outcome:** 1 submission, Accepted on the first try: 2229260793, 15/15, 10 ms (20th percentile), 47.4 MB (13th
percentile). I compiled it here and compared it with a brute-force sum on 1,000,000 random queries (20,000 arrays of 1
to 200 values in [-10^5, 10^5]), plus the three official examples, a single element, and 10^4 values of 10^5 (largest
prefix 10^9, fits in int): 0 mismatches. Skill map: overall 47%; all five probed subskills are at 3/5 except "why the
subtraction works" (2/5); the link to the difference array (2848) was not probed. Details in `skill-map.md` and
`progress.json`.

**What was hard:**
- The formula slipped twice in chat: the index-1 entry of the prefix array as 0, then `P[L] - P[R-1]` (gives 3, not -1),
  called a typo only after being asked for the number. The first formula (`prefix[b] - prefix[a] + arr[a]`) had been right.
- `left = 0` (`P[-1]`) was seen only when asked; the fix took three answers ("return P[0]", "R = 0", `P[R]`).
- Cost: the constructor first as "O(N^4)" (10^4 written as a power of N), and a first total of 10^4 that left out the calls.
- Overflow: first "fits in an int, as we can fit 2^10"; then 10^9 computed, and 10^10 for the 10^5-value variant; the int
  limit came only when asked.
- The padded array came as "idk, maybe ...", then was right. `P[1]`, `P[2]` and what `P[i]` holds needed asking twice or
  more. The teach-back "remove whatever is after right and before left" was half wrong; corrected after one question and
  one direct sentence from me.

**Revisit:**
- Around 2027-01-04: without notes, say what `P[i]` holds, why `P[right + 1] - P[left]` removes only the part before
  `left`, and write `sumRange` with no special case.
- Overflow check on a fresh example, with the int limit stated first.
- Link prefix sums to the difference array left unprobed on 2848.
- Still due around 2027-01-03 from earlier: the 2848 merge trace and `Math.max`, the 3942 cost formulas, and the Two Sum
  duplicate-overwrite argument.

**Tooling and setup this block:**
- Session start: backfill was complete, nothing unprocessed, health clean; the watcher was not running, so I started it.
  The events monitor expired twice (30 minutes each) and was re-armed both times; no `AUTH_EXPIRED`, `SHAPE_ERROR`,
  `POLL_ERROR` or `BRAIN_ERROR` came. The 303 submission arrived as a `SUBMISSION` event (logged 2027-01-01T06:26:13Z); my first check, made right
  after the user said "submitted it", had found nothing yet.
- `progress.json`: my first write expanded the older one-line entries; I reformatted it back to the file's compact style,
  so the diff holds only the 303 topic, five review items and the new `savedAt`.
- The brain rebuild adds 303 and a new `design` pattern note (tag Design); see the commit.

**Out of scope, noticed:** the project `CLAUDE.md` says "Git: local repo, no remote", but `origin` is
`github.com/mThanuj/leetcode-journey.git` and `main` was level with `origin/main` at the start. That line looks out of
date; suggested follow-up: update it (and say whether commits here should be pushed).

**Pending on the user:** nothing.

## 2027-01-01 (fifth problem): LeetCode 724, Find Pivot Index

**Worked on:** `arrays/easy/0724-find-pivot-index`. I recommended 724 as the next problem, in place of the 1854 I had
suggested at the end of 303, because prefix sum was not at 4/5 yet and 303's weakest subskill ("why the subtraction
works", 2/5) needs a problem where the user has to say what each side holds. The statement was written from memory (the
stored problem data holds only the tags, which match: Array, Prefix Sum); the constraints were not checked against the
live page. The user solved it on leetcode.com (synced) after a short tutoring block.

**Outcome:** 1 submission, Accepted on the first try: 2229284225, 747/747, 1 ms (100th percentile), 47.3 MB (10.7th
percentile). I compiled it here and compared it with an O(n^2) brute force on 200,000 random arrays (lengths 1 to 60,
values in [-1000, 1000], and [-3, 3] on every third case to force ties), plus the three official examples and 10^4
values of 1000: 0 mismatches. Skill map: overall 43%; running sums, the empty side and cost are at 3/5; what each sum
holds at the check and writing the prefix array as entries are at 2/5; overflow was not probed. Details in
`skill-map.md` and `progress.json`.

**What was hard:**
- Asked how to avoid the 10^8 simple approach, the user said "a prefix array again" (a transfer from 303) but wrote the
  left and right sums as `sumPrefix(0, i - 1)` and `sumPrefix(i + 1, n - 1)`. Asked for entries only, the user changed
  approach ("bro maybe we change our approach") and proposed the two-variable idea, which is a good one.
- That idea's first description put the update before the comparison (wrong). The next message had the comparison first
  (`l == r - arr[i]`) with no word on why. Four narrow questions on the first version got the corrected version each time,
  then "just forget the first approach ffs". I dropped it and recorded it as unresolved.
- After the Accepted, `left` was explained correctly ("existing left which doesnt have our current arr[i]"). `right` was
  described as "the remaining elements other than left and current arr[i]. so we subtract arr[i] from it", which
  contradicts itself. The trace at `i = 0` got "bro just finish it up". Not counted as a pass.

**Revisit:**
- Around 2027-01-05: without notes, say what `left` and `right` each hold at the comparison (trace `[2,1,-1]` at
  `i = 0`), and why the check reads `left == right - nums[i]`.
- Redo the first version (update, then compare) on `[2,1,-1]`; write the sums from prefix-array entries only.
- Around 2027-01-04: the 303 review. Still due around 2027-01-03 from earlier: the 2848 merge trace and `Math.max`, the
  3942 cost formulas, and the Two Sum duplicate-overwrite argument.

**Tutoring note:** the user asked twice to drop a thread ("just forget the first approach ffs", "bro just finish it up").
Both times I dropped it and recorded the point as unresolved, not as a pass. In the next session, ask fewer probes on a
single point, and return to it later in a different form.

**Tooling and setup this block:** the events monitor expired again (30 minutes, no events) and was re-armed; the
`SUBMISSION` event for 724 was logged at 2027-01-01T07:07:00Z. No `AUTH_EXPIRED`, `SHAPE_ERROR`, `POLL_ERROR` or
`BRAIN_ERROR`.

**Pending on the user:** nothing.

## 2027-01-01 (sixth problem): LeetCode 392, Is Subsequence

**Worked on:** `strings/easy/0392-is-subsequence` (a new topic folder; the others were arrays). After 724 I suggested 1854
and then 1480. The user started 1854, interrupted it, asked for a suggestion, answered "Something else" to my options and
then named 392. No notes or folder were created for 1854. The statement was written from memory; the stored problem data
holds only the tags (Two Pointers, String, Dynamic Programming; my list also had Greedy, which is not there), so the
constraints were not checked against the live page. The user solved it on leetcode.com (synced).

**Outcome:** 1 submission, Accepted on the first try: 2229319227, 23/23, 2 ms (77th percentile), 42.9 MB (5th
percentile). I compiled it here and checked it against an independent reference (longest common subsequence length equals
`s.length()`) on 300,000 random pairs (139,013 true, 160,987 false), plus both examples, empty `s`, both empty, empty `t`
and `s` longer than `t`: 0 mismatches. Skill map: overall 52%; two pointers 4/5 (proposed unprompted, traced, accepted);
end condition and cost at the limits 3/5; the follow-up 2/5; why the earliest match suffices 1/5. Details in
`skill-map.md` and `progress.json`.

**What was hard:**
- Nothing in the main problem: the two-pointer rule, an eight-step trace with both pointers ending together, and 10^4
  comparisons with the reason all came from the user.
- The follow-up (10^9 strings against one `t`): "about 10^13" was right, then "idk" on what to compute once from `t`. It took
  three narrowing questions; the per-letter position lists were given as a hint, so the idea is not the user's. The user
  then chose "the first position after 5" (the reason given, "forward, not backward", does not explain choosing the
  earliest, which I told them) and costed a binary search at 14 steps. The first total left out the 100 letters per
  string (1.4 x 10^10, "700 times fewer"); after one question it was 1.4 x 10^12, "about 7 times fewer". Right.
- The same omission (a factor left out of a total) appeared on 303 (the calls) and here (the letters).

**Revisit:**
- Around 2027-01-06: why the earliest match after the previous position is enough; re-derive the follow-up total and the
  memory; what to compute once from `t`.
- Around 2027-01-05: the 724 review. Around 2027-01-04: the 303 review. Still due around 2027-01-03 from earlier: the 2848
  merge trace and `Math.max`, the 3942 cost formulas, and the Two Sum duplicate-overwrite argument.

**Tooling and setup this block:** the events monitor expired three more times (30 minutes each) and was re-armed each time;
the `SUBMISSION` event for 392 was logged at 2027-01-01T08:16:25Z. No `AUTH_EXPIRED`, `SHAPE_ERROR`, `POLL_ERROR` or
`BRAIN_ERROR`. The brain rebuild at the end of the session is in the commit.

**Pending on the user:** nothing.

## 2027-01-01 (seventh problem): LeetCode 3986, Number of Elapsed Seconds Between Two Times

**Worked on:** `strings/easy/3986-number-of-elapsed-seconds-between-two-times`. After the 392 save I offered 1480 and 1854;
the user typed "3986", which is not on my list and which I did not know. I read it from the mirror `leetcode.doocs.org/en/lc/3986/`
through a page summarizer (Easy, tags Math and String, Weekly Contest 510 Q1; the prose is a paraphrase, the title, tags and
example values are exact). The user confirmed the statement matches leetcode.com. The link's slug was a guess from the title and
turned out right (the synced submission uses it). The user solved it on leetcode.com (synced).

**Outcome:** 1 submission, Accepted on the first try: 2229344239, 999/999, 4 ms (48th percentile), 44.3 MB (19.9th percentile).
I compiled it here and checked it against `java.time` (`Duration.between` on two `LocalTime` values) on 1,000,000 random valid
pairs, plus both examples, the same time twice and the full day (86399): 0 mismatches. Skill map: overall 50%; converting to
seconds and subtracting 4/5; Java implementation and overflow 3/5; the per-component difference was asked and never answered.
Details in `skill-map.md` and `progress.json`.

**What was hard:** nothing in the solution. The first answer already had `hours * 60 * 60 + minutes * 60 + seconds`. Asked for
the three per-component differences on Example 2, the user said "yeah, i think we can change the approach by converting both into
seconds and subtracting them" and coded that. The first idea was never traced (it works: the differences are 1, -34 and -56,
which give 1504), so it is not known whether the user understood it. The same thing happened on 724 (the prefix-array entries).
The overflow check ("24 * 60 * 60 ... fits into int, around 2.14 * 10^9") was right with both numbers in one answer; the int
limit was asked for in the question.

**Revisit:**
- Around 2027-01-07: the per-component version on Example 2; the next-day variant; an overflow check with the int limit stated
  first.
- Around 2027-01-06: the 392 review. Around 2027-01-05: the 724 review. Around 2027-01-04: the 303 review. Still due around
  2027-01-03 from earlier: the 2848 merge trace and `Math.max`, the 3942 cost formulas, and the Two Sum duplicate-overwrite argument.

**Tooling and setup this block:** the events monitor expired twice more (30 minutes each) and was re-armed; the `SUBMISSION` event
for 3986 was logged at 2027-01-01T09:08:27Z. No `AUTH_EXPIRED`, `SHAPE_ERROR`, `POLL_ERROR` or `BRAIN_ERROR`. While editing the
notes I deleted one timeline line by mistake and restored it before saving.

**Pending on the user:** nothing.
