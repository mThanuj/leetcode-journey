# 0001. Two Sum

- Link: https://leetcode.com/problems/two-sum/
- Difficulty: Easy
- Topic: arrays
- Pattern: hash map, complement lookup in one pass
- Language: Java 21

## Timeline

### 2026-12-31: pipeline tests (no learning signal)

These two submissions were sent only to test the sync pipeline. Not tutored, not counted as attempts.

- 2228746110: Compile Error (LeetCode's empty template, `missing return statement`). Pipeline test.
- 2228746397: Wrong Answer (hard-coded `{-1,-1}`, 0/66 passed). Pipeline test.

### 2026-12-31: first tutoring session

- 2228807144: Accepted, 66/66, 2 ms (99.37th percentile), 47.1 MB (5.32th percentile). One pass over `nums` with `HashMap<Integer,Integer>`: `containsKey(target - nums[i])`, then `get`, return `{i, index}`; otherwise `put(nums[i], i)`; unreachable `{-1,-1}` at the end. Lookup before insert, as traced in the session. No failed real submissions. Help needed on the code itself: none.
  - Check question after acceptance: can `target - nums[i]` overflow `int` under the constraints? Needed an explanation: first answered with `Integer.MIN_VALUE` for both values (the subtraction is 0, and the value is outside the constraints), then `MIN_VALUE - MAX_VALUE` (a real overflow, but not a legal input), then "idk" on the worst case inside the constraints. Explained directly: `10^9 - (-10^9) = 2*10^9 < 2,147,483,647`, so no overflow. Afterwards correctly showed that limits of +-1.5*10^9 would overflow (about 3*10^9). Not unprompted.
- 2228813361: Accepted, 66/66, 3 ms (59.4th percentile), 47.1 MB (5.32th percentile). Same algorithm refactored to one lookup per iteration: `getOrDefault(target - nums[i], -1)`, then `index != -1`. Done right after Question 24 (the user's own suggestion, with `-1` justified as a safe sentinel because indices are never negative). The 2 ms vs 3 ms difference is likely run-to-run noise at this size, not a regression signal.
- 2228814467: Accepted per the user's report on leetcode.com. Same code as 2228813361, a resubmit with no learning signal, not counted as an attempt. Pipeline gap: the poller first caught it mid-judging and saved it with an empty `statusDisplay` and `statusCode` 16, and emitted the event with verdict `-`. Fixed the same day in `tools/sync/ingest.mjs`; the record was re-fetched and now reads Accepted, `statusCode` 10, 66/66, 3 ms (same code as before).
- Spaced review of the duplicate-overwrite argument (Questions 25-27): the first answer talked about "replacing the key" and "we only need the correct value"; the second covered only that the values still sum to the target; the third (index half) covered distinct indices. Needed two narrowing questions, so not unprompted.

## Attempts

2 real tutored submissions, both accepted (the second is the one-lookup refactor). One resubmit (2228814467) recorded without a learning signal.

## Hints needed

Before coding, in the Socratic diagnostic and trace work:

- Single-check cost: called a HashSet the cheapest way to check one value (wrong; the plain loop ties on time and wins on space). Fixed after one narrow question.
- Brute-force inner loop: said it starts "from the current element"; corrected to `i + 1` when asked.
- Read "exactly one answer" as "any pair is valid"; corrected after re-reading the statement.
- Duplicate overwrite in the map: missed twice, then explained directly. Traced `[3,3,4]` correctly after the explanation (so not unprompted).
- HashMap cost: said an insert is O(log n); explained directly (buckets, treeified buckets). Afterwards derived O(n^2) when all keys collide in a list bucket.
- Overflow of `target - nums[i]`: did not check the worst case against the constraints; reached for `Integer.MIN_VALUE`/`MAX_VALUE` instead. Explained directly after 2 misses; the +-1.5*10^9 variant was then correct.
- Spaced review of the duplicate-overwrite argument needed two narrowing questions (see the timeline).

## Final approach

One pass. For each `nums[i]`, look up `target - nums[i]` in a map of values seen so far (one `getOrDefault` call, `-1` as the "not found" sentinel). If present, return both indices. Otherwise store `nums[i] -> i`. Lookup before store, so one element is never paired with itself. A later duplicate overwriting an earlier one is safe: the later copy has the same value and its index is still below the current index, so it serves any future element equally well and the indices stay distinct. The case where the two copies are the answer is caught at lookup before the overwrite.

## Complexity

- Time: O(n), n iterations of O(1) average `get`/`put`. With every key in one list bucket it degrades to O(n^2), the brute-force cost.
- Space: O(n), the map holds up to n entries.
- Overflow: `target - nums[i]` reaches at most 2*10^9 in magnitude under the constraints, which fits in an `int` (limit 2,147,483,647).

## Revisit

- Duplicate-overwrite argument, unprompted, with both halves (same value, index still below `i`): around 2027-01-03.
- Overflow / constraint worst-case arithmetic on a fresh example.
- The O(1)-per-operation HashMap assumption (keys spread across buckets).
