# 303. Range Sum Query - Immutable

- Link: https://leetcode.com/problems/range-sum-query-immutable/
- Difficulty: Easy
- Topic: arrays (tags: Array, Design, Prefix Sum)
- Pattern: prefix sum (the tutor's target for this problem; not yet proposed by the user)
- Language: Java 21
- Statement source: written from memory of leetcode.com. The user reported no difference and the solution was Accepted 15/15, but the stored problem data (`data/problems/`) holds only the tags (Array, Design, Prefix Sum, which match) and no statement text, so the constraints below (10^4 values, magnitude 10^5, 10^4 calls) were not re-checked against the live page. The user's leetcode.com page is the source of truth. `NumArray(int[] nums)` stores the array; `sumRange(int left, int right)` returns the sum of `nums[left..right]` inclusive. Constraints: 1 <= nums.length <= 10^4, -10^5 <= nums[i] <= 10^5, 0 <= left <= right < nums.length, at most 10^4 calls to sumRange. Example: `nums = [-2,0,3,-5,2,-1]`, `sumRange(0,2)` -> 1, `sumRange(2,5)` -> -1, `sumRange(0,5)` -> -3.

## Timeline

### 2027-01-01: session start, before coding

- Chosen by the user after the tutor's recommendation (gap: prefix sums, 0 on 2848's map; the problem is a design problem with many queries, so cost has to be counted).
- Q1, the loop-per-call approach at the limits: "around 10^8 additions". Right (10^4 calls x 10^4 elements); no derivation shown.
- Q2, what could the constructor compute once: "we can create a prefix array". Proposed by the user, but vague until defined.
- Q3, define it and get `sumRange(2,5)` on `[-2,0,3,-5,2,-1]`: wrote `[-2,0,1,-4,-2,-3]` (index 1 should be -2, not 0) and the formula `prefix[b] - prefix[a] + arr[a]`, which gives -1 and is correct (it needs the original array kept, and is `P[R] - P[L-1]` in disguise).
- Q4, after being asked to check index 1: corrected to `P[i] = P[i-1] + A[i]`, `P = [-2,-2,1,-4,-2,-3]`. Then wrote `Sum(L,R) = P[L] - P[R-1]`, which is wrong (gives 3 on (2,5)). It was called a typo only after the tutor asked for the number; the corrected `P[R] - P[L-1]` gives -1. The first formula in Q3 had been right, so the correct version was not carried over.
- Q5, the `L = 0` case (`P[-1]`): three attempts. First "return P[0]" (gives -2, expected 1), then "R = 0 uses the base case" (covers only `sumRange(0,0)`), then `return P[R]` after being asked to evaluate it. Each fix came after a narrow question that asked for the number, not from tracing unprompted.

- Q6-Q9, cost of the prefix-array approach at the limits (N = 10^4, 10^4 calls): the constructor was first called "O(N^4)" (likely 10^4 written as N^4; 10^16 at N = 10^4, so it contradicted the 10^8 baseline). After one narrow question: constructor 10^4 steps, per call O(1). The first total given was "10^4" (constructor only); after the probe, "2 x 10^4 ... still doable" (about 5,000 times fewer than 10^8). Space: "10^4 extra memory" (one int array of N, about 40 KB), stated without a prompt for units or the trade-off.
- After the Accepted (check questions, no praise):
  - Overflow on the constraints: first "yes it would fit in an int, as we can fit 2^10 into an int" (no number computed, wrong reason). After "what is the largest entry": "10^4 times 10^5 is 10^9, which fits". Variant with `nums.length` up to 10^5: "10^10 doesn't fit in an int, so use long" (right, but the int limit was left out of the comparison). Asked for it: "roughly 2.14 * 10^9" (right).
  - Remove the `left == 0` branch: "idk, maybe take 1 more element than required in the prefix array and convert the formula into 1-indexed padded formula". Then `P[0] = 0`, `sumRange = P[right + 1] - P[left]` (right); `P[1] = -2`, `P[2] = -2` (right, only after being asked twice for the part skipped); "`P[i]` means sum of first i elements".
  - Teach-back, why the subtraction gives the range: first "it means remove whatever is after right and before left" (half wrong: `P[right + 1]` has nothing after `right`). After one narrow question ("which of those elements are not in the range?"): "the elements before left" (right).
- Not yet probed: the comparison to the difference array from 2848, and a re-submission of the padded version (not submitted).

## Attempts

1 submission, Accepted on the first try.

- 2229260793: Accepted, 15/15, 10 ms (20th percentile), 47.4 MB (13th percentile), 2027-01-01T06:26Z. Compiled and checked here against a brute-force sum on 1,000,000 random queries (20,000 arrays of 1 to 200 values in [-10^5, 10^5]) plus the three official examples, a single element, and 10^4 values of 10^5 (largest prefix 10^9, fits in int): 0 mismatches.
  - Shape: `int[] prefix` of length N with `prefix[i] = prefix[i-1] + nums[i]` (first entry copied from `nums[0]`); `sumRange` returns `prefix[right]` when `left == 0`, otherwise `prefix[right] - prefix[left - 1]`. The `left == 0` branch is the one worked out in Q5 above.
  - Left as is: the branch on every call (a padded array of length N + 1 would remove it); not discussed yet.

## Hints needed (before coding)

No answer was handed over in advance. About a dozen narrow questions were needed, each asking for a number or a trace: the index-1 entry of the prefix array; the number from the wrong formula `P[L] - P[R-1]`; `P[0]` for `sumRange(0,2)`; the index the formula reads when `L = 0`; 10^4 at N^4; whether the 10^4 total included the calls; the value of the largest entry; the int limit; `P[1]` and `P[2]`; what `P[i]` holds in words; which elements `P[right + 1]` holds that are not in the range. One direct correction was given: `P[right + 1]` never held anything after `right`.

## Final approach

Prefix sums. The submitted code keeps `prefix[i] = nums[0] + ... + nums[i]` and answers `prefix[right]` when `left == 0`, else `prefix[right] - prefix[left - 1]`. The padded variant (`P` of length N + 1, `P[0] = 0`, `P[i]` = sum of the first `i` elements, answer `P[right + 1] - P[left]`) was worked out in chat and not submitted.

## Complexity

Constructor O(N), `sumRange` O(1), extra space O(N). At the limits (N = 10^4, 10^4 calls) about 2 x 10^4 steps in total, against 10^8 for the loop per call (about 5,000 times fewer), and 10^4 ints (about 40 KB) of extra space. Largest prefix entry 10^4 x 10^5 = 10^9, below the int maximum of 2,147,483,647 (about 2.14 x 10^9). With 10^5 values it would be 10^10 and needs `long`.

## Revisit

- Around 2027-01-04: without notes, say what `P[i]` holds, why `P[right + 1] - P[left]` removes only the part before `left`, and re-do `sumRange(0, k)` with no special case.
- The overflow check on a fresh example, with the int limit stated before being asked.
- Link to the difference array left unprobed on 2848 (how a prefix sum over a difference array rebuilds counts over 1..100).
