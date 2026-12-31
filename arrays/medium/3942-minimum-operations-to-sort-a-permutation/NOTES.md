# 3942. Minimum Operations to Sort a Permutation

- Link: https://leetcode.com/problems/minimum-operations-to-sort-a-permutation/ (slug as recorded by the poller)
- Difficulty: Medium
- Topic: arrays (tag: Array)
- Pattern: the circle view. Both operations keep every element's neighbours (reversal only flips the direction), so validate with neighbouring pairs, read the direction from what follows the 0, then take the cheaper of two strategies.
- Language: Java 21
- Statement source: the first read came from a third-party mirror via a summarizer; the user confirmed it matched leetcode.com (operations: reverse the whole array or rotate left by one; return the minimum count or -1; n up to 10^5).

## Timeline

### 2026-12-31: first tutoring session, before coding

- Diagnostic and teaching, 38 questions. Placement: operations 3/5, what-never-changes 2/5, counting 0, edge cases 0, large-n cost 0.
- The user's own ideas: think of the array as a circle; failure when neighbouring non-zero values do not differ by exactly 1 (pairs containing 0 skipped; the pair from last to first must be included, which they did without being told).
- The tutor's checks: the taught formulas (ascending `min(i, n-i+2)`, descending `min(i+2, n-i)`) and the user's validity rule were verified against a BFS over every permutation up to n = 8: zero mismatches.

### Submissions

- 2228879838: Wrong Answer, 607/1001. Failing case `[1,0]`: output 0, expected 1. Reproduced by compiling the submitted code unchanged. Root cause: the scan that finds the 0 and checks the circle was guarded by `n > 2`, so for `[1,0]` the 0's position stayed at its default 0 and the sorted answer came back. A second defect sat behind it: the validity check skipped a pair only when the 0 was its first element, so the pair ending in 0 was checked and every ascending circle with n >= 3 returned -1.
- 2228880264: Wrong Answer, 613/1001, 52 s after the first (handled together). Failing case `[0,1,2]`: output -1, expected 0. Reproduced. The `[1,0]` failure from the first submission is gone. Root cause: the pair that ends in 0 was not exempt from the "differ by 1" check, so every ascending circle with n >= 3 returned -1 (the second defect noted above).
- 2228880630: Wrong Answer, 844/1001, 48 s after the second (handled together). Failing case `[1,2,3,0]`: output 2, expected 3. Reproduced. The `[0,1,2]` failure is gone. Root cause: the ascending formula used `n - i + 1`; the derived and verified cost of reverse-rotate-reverse is `n - i + 2` (one reverse, `n - i` rotations, one reverse). It only shows when that term is the smaller one, e.g. `[1,2,3,0]`. The formula was right in the user's Question 18 answer and wrong in the code (a transcription slip).
- 2228882265: Accepted, 1001/1001, 4 ms (87.6th percentile), 95 MB (13th percentile). One-character fix: `+ 1` to `+ 2`. Checked here against a BFS over every permutation up to n = 9: 409,113 permutations, 0 wrong.
- 2228882509: Accepted, 1001/1001, 4 ms (87.6th percentile), 95 MB (8th percentile), 48 s after the previous one. Same algorithm; the only change is that `zeroLocation` starts at `-1` instead of `0`. It cannot matter on valid input (a permutation always contains 0). It may be a reaction to the first bug, where the default 0 hid a missing assignment; not confirmed with the user. Counted as a refinement, not a new attempt.

## Attempts

5 submissions in about 6 minutes: 3 Wrong Answer, then 2 Accepted (the second a one-line cleanup). Every failure was an implementation slip, not a flaw in the approach. The user fixed each failing case directly and did not answer the narrow question asked after the third. No hint was needed on the code itself.

## Hints needed (before coding)

- Why `[2,0,1,3]` can never be sorted: three misses, then explained directly (neighbouring pairs on the circle never change; reversing only flips the direction).
- When a reverse is required: three attempts based on where the 0 sits, then explained directly (it is the circle's direction; the 0's position only matters for whether a reverse is worth using). Then correct on two arrays with the 0 at the same index and opposite directions.
- Descending-circle formula: first wrote `n - i - 1` (forgot the reverse itself), found by checking against more than one example; corrected after an explanation.
- Algorithm description: said both "pairs with 0 are skipped" and "flip on the pair [0, n-1]" in different answers; resolved when traced on `[1,0,4,3,2]`.
- n = 1 and n = 2: the flip rule cannot tell the directions apart there; the user identified that when asked and chose to keep the flag ascending for n <= 2.
- Cost for n = 10^5: simulating the optimal sequence is about 5 x 10^9 steps; needed an explanation, then correct on n <= 1000.

## Final approach

Single pass over the array. For each index: record the position of the 0 and, when n > 2, whether the element after it is 1 (ascending) or not (descending); for every neighbouring pair that does not end in 0 and does not start with 0, require the values to differ by exactly 1, else return -1. The last element counts as the neighbour of the first. Then ascending circles cost `min(i, n - i + 2)` and descending circles cost `min(i + 2, n - i)`, where `i` is the index of the 0. For n <= 2 the flag stays ascending, because "0 is followed by n - 1" cannot separate the directions there.

## Complexity

- Time: O(n), one pass plus a formula. Space: O(1).
- The answer is at most about n / 2 (about 50,000 for n = 10^5), so it fits in an `int`. Simulating the operations instead would cost about 5 x 10^9 steps.

## Revisit

- Around 2027-01-03: re-derive both formulas without notes, including where the `+ 2` comes from. The slip here was a constant that was right on paper and wrong in code.
- Before submitting, run a formula against every small case by hand or with a brute force. The descending-formula slip in the session was caught by checking more than one example; the `+ 1` in the code was caught only by LeetCode's tests, after three submissions.
- The two guard conditions that cost three submissions: the `n <= 2` path, and the pair that ends in 0.
