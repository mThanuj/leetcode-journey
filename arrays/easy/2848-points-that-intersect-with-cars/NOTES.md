# 2848. Points That Intersect With Cars

- Link: https://leetcode.com/problems/points-that-intersect-with-cars/
- Difficulty: Easy
- Topic: arrays (tags: Array, Hash Table, Prefix Sum)
- Pattern: merge overlapping intervals (sort by start, grow the current run's end, count a run when the next one starts past it). The tagged alternative, a difference array / prefix sum over the 1..100 range, has not been discussed yet.
- Language: Java 21
- Statement source: read from the third-party mirror leetcode.doocs.org/en/lc/2848/ (summarizer paraphrase); the user confirmed it matched leetcode.com. `nums[i] = [start_i, end_i]` is a car on a number line; return the number of integer points covered by at least one car. Constraints: 1 <= nums.length <= 100, 1 <= start_i <= end_i <= 100. Example 1 `[[3,6],[1,5],[4,7]]` -> 7; Example 2 `[[1,3],[5,8]]` -> 7.

## Timeline

### 2026-12-31: tutoring session, before coding

- Q1, why `(3-1)+(8-5) = 5` is wrong for Example 2: the user said "we are losing 2 points in total, because we subtract a-b, it is inclusive on one end and we lose 1". The count of lost points was right; the wording was vague.
- Q2, probe on a single car `[4,4]`: the user answered "one point, so 4 - 4 gives 0, wrong". The inclusive-endpoint off-by-one is understood, but it took the narrowing probe to get there.
- Q3, how to get 7 by hand: the user gave two approaches unprompted. (a) Brute force with a HashSet holding every point of every car. (b) Sort by start, then a two-pointer merge: `i` stays fixed, `j` advances while the next car overlaps, the run is counted as `end - start + 1`, then `i = j`, `j = i + 1`.
- Q4/Q5, trace the described rule on sorted Example 1: the user answered "we get 7" with no steps, and to the follow-up ("which two numbers did you take the max of?") said it was too big to type. Replacing the trace with a submission was agreed; the code was the trace. The trace was never given in words.

### 2026-12-31: after the first Accepted

- Check question (the `Math.max` in the merge step): parked when the user brought up the array idea, then closed unanswered ("idk" twice; see the section below).
- Array idea, unprompted: "since each element is under 100, we can use a frequency array and do it simpler and less time". Described on Example 2 correctly: `boolean[101]`, mark every point of every car, count the `true`s.
- Time complexity of the array version: first answer "O(N * 2) since each sublist has 2 elements" (wrong: it counted the endpoints, not the points visited). After the probe "100 cars, all `[1,100]`" the user corrected it to O(N * 100). Space O(1) because the size is fixed at 101 (fine under these constraints).
- "Less time" claim: when asked to compare step counts with sort-and-merge at n = 100, M = 100, the user answered "steps would be less, but the actual execution time would be better on array version" without numbers, then submitted the array version instead. Not resolved.
- Coordinates up to 10^9: the user first chose the array approach "with a hashset if space wasnt an issue" (missed that the time grows with the coordinate range). After the probe "one car `[1, 10^9]`, how many insertions?" they answered "1000000000 insertions, so this would not be plausible", and would switch back to sort-and-merge for large inputs.

### Submissions

- 2228965595: Accepted, 807/807, 6 ms (29th percentile), 46.5 MB (7th percentile). First real submission. Compiled and checked here against a brute force (a boolean array over 1..100) on 200,000 random cases (up to 8 cars, ranges of 6, 12 and 100 to force heavy overlap) plus single `[4,4]`, touching `[1,3],[4,6]`, nested `[1,10],[3,4]`, duplicates, full range `[1,100]` and nested-then-later `[1,10],[2,3],[5,12]`: 0 mismatches.
  - Shape: sorts `nums` in place by start (comparator uses subtraction, safe because values are <= 100), then walks `i`/`j`; on overlap it sets `I.end = Math.max(I.end, J.end)` and advances `j`; otherwise it adds `I.end - I.start + 1`, sets `i = j`, `j = i + 1`. The last run is added after the loop.
  - Side effects worth knowing: it mutates the caller's list and the inner lists. The loop guard `i < j` is always true.
- 2228971848: Accepted, 807/807, 3 ms (63rd percentile), 46.3 MB (7th percentile). Frequency version: a `boolean[101]`, mark every point of every car, count the `true`s. No sort, no mutation. Checked here with the same harness and 200,000 random cases: 0 mismatches. The reference in that harness is itself a boolean array, so the check confirms agreement with the first solution more than it confirms independence from it.
  - Submitted about 13 minutes after the first one (15:30:23Z and 15:43:01Z), after the user proposed the array idea in chat: "since each element is under 100, we can use a frequency array and do it simpler and less time".

## Attempts

2 submissions, both Accepted, no wrong submissions: the sort-and-merge version first (2228965595), then the frequency-array version (2228971848).

## Hints needed (before coding)

- Inclusive endpoint count: one narrowing probe (`[4,4]`) after a vague first answer.
- The merge rule as described in chat and the merge rule in the submitted code differ in one place (the `Math.max`). The check question about it was closed unanswered (see below), so that gap is still open.

## Final approach

Two Accepted versions. (1) Sort by start, merge overlapping or touching cars into runs, add `end - start + 1` for each run (2228965595). (2) A `boolean[101]`: mark every point of every car and count the `true`s (2228971848). The user prefers the second here because every coordinate is at most 100, and would go back to the first if the coordinates were large (about 10^9). The user never said the sort-and-merge rule in their own words after the code; only the code showed it.

## Complexity

Said by the user: the array version is O(N * 100) time (first answer O(N * 2), corrected after the probe "100 cars, all [1,100]") and O(1) space because the size is fixed at 101. For coordinates up to 10^9, marking every point means 10^9 insertions, so it does not scale. Not said by the user: the cost of sort and merge. By analysis it is O(n log n) time; the brute-force set is O(n * range) time and O(range) space; the 1..100 constraint also allows an O(n + range) difference array, which has not been discussed.

## Open check question

Closed unanswered, at the user's request. Asked for the `Math.max` in the merge step: find an input where replacing it with the second car's end alone gives a wrong answer. The user answered "idk" to that, then "idk" to the trace on `[[1,10],[2,3]]`, then asked to mark it complete. Not counted as a pass; re-ask at the next spaced review.

## Revisit

- Around 2027-01-03: re-solve without notes, and say the merge trace in words (the session ended without one).
- Next, in this problem: the difference-array / prefix-sum version (the third tag), and edge cases (touching, nested, duplicate, single-point cars). Complexity with the constraints was discussed this session (see above); the "less steps but faster" comparison was left without numbers.
- Re-ask the `Math.max` question at the next spaced review.
