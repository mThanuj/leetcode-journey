# 724. Find Pivot Index

- Link: https://leetcode.com/problems/find-pivot-index/
- Difficulty: Easy
- Topic: arrays (tags: Array, Prefix Sum; matches the synced problem data)
- Pattern: prefix sum (the tutor's target; not yet proposed by the user)
- Language: Java 21
- Statement source: written from memory of leetcode.com. The stored problem data (`data/problems/`) holds tags only, no statement text, so the constraints below are not checked against the live page. The user's leetcode.com page is the source of truth. Given `int[] nums`, return the leftmost pivot index: the index where the sum of all numbers strictly to its left equals the sum of all numbers strictly to its right. An empty side sums to 0. Return -1 if there is none. Constraints: 1 <= nums.length <= 10^4, -1000 <= nums[i] <= 1000. Examples: `[1,7,3,6,5,6]` -> 3; `[1,2,3]` -> -1; `[2,1,-1]` -> 0.

## Timeline

### 2027-01-01: session start, before coding

- Chosen by the user after the tutor's recommendation (303's weakest subskill, "why the subtraction works", is at 2/5; the empty side at the first and last index is the `left = 0` boundary from 303 in a new form; a fresh overflow check).
- Q1, the pivot of `[2,1,-1]` by hand: "The pivot index is 0. Left sum = 0, Right sum = 1 + -1 = 0." Right, and the user stopped at the leftmost pivot.
- Q2, the simple approach at N = 10^4: "around 10^8 additions". Right (10^4 indices x about 10^4 additions).
- Q3, what to compute once: "a prefix array again, and use left = sumPrefix(0, i - 1), right = sumPrefix(i + 1, n - 1)". The user wrote range sums as if they were array entries. Asked to use only entries of the array: no answer; the user changed approach.
- Q4, the two-variable idea (the user's own, unprompted): `left = 0`, `right` = total, then move `arr[i]` from `right` into `left` each step and return the index when they are equal. Asked to trace `[2,1,-1]` in the order written: "l = 0, r = 2 after the first iteration", and the check was written as `l == r - arr[i]` before the update, which is a different order from the first description. Asked for the order and the reason: the first version (update, then compare) was not resolved. The user's answer on the definition was right: "left should hold the sum of all elements that are on the left of 'i'". The user then said arr[i] is not in `left` when the comparison runs in the corrected version. Asked about the first version again, the user said "just forget the first approach". Not counted as a pass.
- After the Accepted (check questions, no praise):
  - Q5, why the comparison runs before `left += nums[i]`: "because we will need to check with existing left which doesnt have our current arr[i]". Right for `left`.
  - Q6, what `right` holds at the comparison and why the check subtracts `nums[i]`: "the remaining elements other than left and current arr[i]. so we subtract arr[i] from it". The two halves contradict each other: if `right` already left out `nums[i]`, subtracting it again would be wrong. Not resolved.
  - Q7, at `i = 0` on `[2,1,-1]`, `right` is 2 when the check runs; which elements make that 2? Unanswered: the user asked to finish ("bro just finish it up"). Not counted as a pass.

## Attempts

1 submission, Accepted on the first try.

- 2229284225: Accepted, 747/747, 1 ms (100th percentile), 47.3 MB (10.7th percentile), logged 2027-01-01T07:07:00Z. Compiled here and checked against an O(n^2) brute force (sums each side of every index) on 200,000 random arrays (lengths 1 to 60, values in [-1000, 1000], and [-3, 3] on every third case to force ties), plus the three official examples and the n = 10^4 all-1000 case (-1, same as brute force): 0 mismatches.
  - Shape: `right` starts as the total. The loop checks `left == right - nums[i]` and returns `i` on a match, then does `left += nums[i]; right -= nums[i];`. The check runs before the update, so `nums[i]` is not in `left` at the comparison.
  - The first version of the user's procedure (update, then compare) was not resolved and is not counted.

## Hints needed (before coding)

The user's own two-variable idea came after the prefix-array question was not answered. Narrow probes used: the hand-worked pivot (Q1), the cost at the limits (Q2), the order of the update and comparison (Q4), and what `left` should hold at index `i` (answered correctly).

## Final approach

Two running sums. `right` starts as the total, and each index is checked before `nums[i]` moves from `right` into `left`. Returns `i` for the leftmost match, or -1. The user's idea, with no prefix array.

## Complexity

Time O(n): one pass for the total and one for the check. Space O(1). Extra space is two sums. Checked at n = 10^4 only on the all-1000 case and the random runs up to 60.

## Revisit

- Around 2027-01-05: without notes, say what `left` and `right` each hold at the comparison (trace `[2,1,-1]` at `i = 0`, where `right` is 2), and why the check reads `left == right - nums[i]`.
- Redo the first version (update, then compare) on `[2,1,-1]` and say what it returns, to close the open item.
- Turn "a prefix array" into entries: write the left sum and right sum at index `i` using only entries of the array (asked in Q3, never answered), and say how it would handle `i = 0` and `i = n - 1`.
- Overflow: values are in [-1000, 1000], so sums stay small (not checked against the live statement, and not discussed).
