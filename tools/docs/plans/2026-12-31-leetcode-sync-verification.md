# LeetCode sync: verified API shapes (plan Task 16)

Verified 2026-12-31 against leetcode.com with the user's own account (2 submissions) by the live
`sync.mjs smoke` run and the field probes that preceded it. Nothing was backfilled by these checks.

## Verified

- **List:** `submissionList(offset, limit) { hasNext submissions { id titleSlug statusDisplay timestamp lang } }`.
  `statusDisplay` is the verdict text (for example "Wrong Answer").
- **Detail:** `submissionDetails(submissionId: Int!)` returns `code`, `lang { name }`, runtime and
  memory fields, `statusCode`, `lastTestcase`, `codeOutput`, `expectedOutput`, `totalCorrect`,
  `totalTestcases`, `runtimeError`, `compileError`. `Int!` is accepted for 10-digit ids.
- **Question:** `question(titleSlug) { questionFrontendId title titleSlug difficulty topicTags {name slug} similarQuestions }`.
  `similarQuestions` arrives as a JSON string.
- **Finality:** a finished submission has a numeric `statusCode` in GraphQL. For a finished
  "Wrong Answer" it was 11, on every poll.

## Changed from the plan's assumptions

- **Dropped `/submissions/detail/<id>/check/` as a finality signal.** It returned `{state: "PENDING"}`
  for a finished submission on every poll. Earlier it returned full data, but only in the short
  window right after submitting. Finality now comes from GraphQL `statusCode`: a number means final.
- **`DETAIL_FIELD_MAP` removed.** Detail content comes from the GraphQL query, and `lang` is an
  object there, flattened to its `name`.
- **`statusDisplay` stays from the list call.** The detail has no verdict-text field.

## Still open

- **Pending shape:** no submission mid-judging has been seen. The poller treats a missing numeric
  `statusCode` as not final, so it retries. If a null `submissionDetails` appears instead, the
  poller raises a shape error and stops, which is loud rather than silent.
- **Expired cookie:** not observed. `classify()` maps 401 to `auth` and 403 to `blocked`. The live
  response for an expired session is still unknown.
- **Referer header:** not sent. Add it only if a live call shows LeetCode requires it.
- **Pagination:** offset-based, and only a single page has been exercised. The account has only 2
  submissions, so multi-page behaviour is covered by the fake server, not by live data.

## Cost

- One GraphQL request per submission, plus one question request per new problem.
- Backfill throttled to 1 request per second, so about N seconds for N submissions.
