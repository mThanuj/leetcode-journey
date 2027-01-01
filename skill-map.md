# Skill map (latest)

Saved: 2027-01-01, after the seventh problem (LeetCode 3986). To resume, start a session in this folder and say
`resume from:` followed by the block below. The 392, 724, 303, 2848, 3942 and Two Sum blocks further down are the earlier problems.

```
resume from:
Topic: LeetCode 3986, Number of Elapsed Seconds Between Two Times, saved 2027-01-01   overall: █████░░░░░ 50%
-----------------------------------------------------------------
Time to seconds, then subtract    [████████░░]  4/5  * independent, formula in the first answer
Java implementation (split/parse) [██████░░░░]  3/5  Accepted first try; one check
Per-component difference (negs)   [░░░░░░░░░░]  --   <- current focus: asked, never answered (counts as 0)
Overflow on the constraints       [██████░░░░]  3/5  86,400 vs 2.14 * 10^9, right; limit was asked for
-----------------------------------------------------------------
Target level: 4/5 on every subskill. Final mixed assessment not run yet.
```

## 3986: evidence behind each level

- Time to seconds, then subtract, 4/5: the first answer already had `hours * 60 * 60 + minutes * 60 + seconds`, and
  the user switched to "converting both into seconds and subtracting them" without a hint. Accepted first try
  (2229344239, 999/999, 4 ms); checked here against `java.time` on 1,000,000 random valid pairs, plus both examples, the
  same time twice and the full day, 0 mismatches.
- Java implementation, 3/5: `split(":")` and `Integer.parseInt` were right on the first submission. One independent check;
  the conversion is written twice and was not discussed.
- Per-component difference, not probed: the first idea was to subtract the parts separately. Asked for the three
  differences and the result on Example 2, the user changed approach. Not counted as a pass or a miss. The version
  works (the differences are 1, -34 and -56, which give 1504); the user never ran it.
- Overflow on the constraints, 3/5: "24 * 60 * 60 ... fit into int which holds around 2.14 * 10^9". Right, and both
  numbers came in the first answer with no correction. Held at 3 because the question asked for the int limit, so it
  is not the fully unprompted check from the 303 review.

## 3986: misconceptions and habits seen

- Changed approach when asked to compute a concrete trace of the first idea (the three differences on Example 2), as on 724
  (the prefix-array entries). In both cases the new idea was good, but the trace of the old one was never given, so it is
  not known whether the first idea was understood.
- No error in the final code. The conversion is copy-pasted for the two times; not a defect.

## 3986: review queue

- Around 2027-01-07: run the per-component version on Example 2 (three differences and the result).
- Variant: what changes if `endTime` may be earlier than `startTime` (the next day)?
- Overflow check on a fresh example with the int limit stated before being asked.

## Earlier problem: 392, saved 2027-01-01

```
resume from:
Topic: LeetCode 392, Is Subsequence, saved 2027-01-01   overall: █████░░░░░ 52%
-----------------------------------------------------------------
Two pointers over s and t         [████████░░]  4/5  * independent, proposed unprompted
End condition (i reaches the end) [██████░░░░]  3/5  traced right; empty cases not probed in chat
Cost at the limits                [██████░░░░]  3/5  10^4 and 10^13 right; a factor (100 letters) left out once
Follow-up: precompute from t      [████░░░░░░]  2/5  "idk", then followed hints; idea was given
Why the earliest match suffices   [██░░░░░░░░]  1/5  <- current focus (told, not tested)
-----------------------------------------------------------------
Target level: 4/5 on every subskill. Final mixed assessment not run yet.
```

## 392: evidence behind each level

- Two pointers, 4/5: proposed unprompted ("i points to a character on s, and j is a character on t ... until either i
  overflows or j overflows ... if i overflew return true"), traced on `"abc"` / `"ahbgdc"` in eight correct steps, and
  the code was Accepted first try (2229319227, 23/23, 2 ms); checked here against a longest-common-subsequence
  reference on 300,000 random pairs plus the edge cases, 0 mismatches. Three independent checks, one unprompted.
- End condition, 3/5: in the trace both pointers ended together and the user said "since i is at end, return true".
  Empty `s`, empty `t` and `s` longer than `t` were not discussed in chat; the code handles them.
- Cost at the limits, 3/5: "around 10^4 comparisons. as we move through j" (right, with the reason, unprompted), and
  10^9 x 10^4 = "about 10^13" (right). The follow-up total first left out the 100 letters per string
  ("10^9 x 14 = 1.4 x 10^10, about 700 times fewer"); fixed after one narrow question.
- Follow-up, 2/5: "what could you compute once from `t`" got "idk". The per-letter position lists were given as a hint.
  After that: "check the list of positions for s[i]" (vague), "take the first position after 5" (right), "binary search,
  about 14 steps" (right), 1.4 x 10^12 and 7 times fewer (right, after the correction).
- Why the earliest match suffices, 1/5: the reason given for taking 6 in `[2, 6, 9]` was "we need to move forward and not
  backward", which explains rejecting 2, not choosing 6 over 9. I told the user the reason; it was not tested.

## 392: misconceptions and habits seen

- Left a factor out of a total again (the 100 letters per string). The same kind of omission as the calls on 303.
- Said "idk" on an open "what could you compute once" question about fixed data, although the same idea (the prefix
  array) came on 303 and 724 with smaller prompts.
- Asked for the question the loop puts to `t`, answered with the comparison ("is t[j] equal to s[i]"), not the search for
  the next occurrence of a letter after a position.
- Gave a partial reason for a choice (forward, not backward) and not the part that decides it (the earliest).

## 392: review queue

- Around 2027-01-06: say in words why the earliest match after the previous position is enough.
- Re-derive the follow-up total (letters per string x steps per search x number of strings) and the extra memory.
- What to compute once from `t` when `t` is fixed and many `s` arrive.

## Earlier problem: 724, saved 2027-01-01

```
resume from:
Topic: LeetCode 724, Find Pivot Index, saved 2027-01-01   overall: ████░░░░░░ 43%
-----------------------------------------------------------------
Running sums (left / right)       [██████░░░░]  3/5  the user's own idea; Accepted first try
Empty side and boundaries         [██████░░░░]  3/5  one check (index 0); last index not probed
Cost at the limits                [██████░░░░]  3/5  10^8 right, unprompted; the final cost was never stated
What each sum holds at the check  [████░░░░░░]  2/5  <- current focus (right described two ways)
Prefix array as entries           [████░░░░░░]  2/5  named it, never wrote left/right from entries
Overflow on the constraints       [░░░░░░░░░░]  --   not probed yet (counts as 0 in the overall)
-----------------------------------------------------------------
Target level: 4/5 on every subskill. Final mixed assessment not run yet.
```

## 724: evidence behind each level

- Running sums, 3/5: the two-variable idea (`right` = total, move `nums[i]` from `right` into `left`) was the user's own
  after the prefix-array question went unanswered. Its first description put the update before the comparison, which is
  wrong; the next message had the comparison first (`l == r - arr[i]`) with no word on why. Submitted and Accepted first
  try (2229284225, 747/747, 1 ms); checked here on 200,000 random arrays, 0 mismatches. Held at 3: one independent
  success, and the first version was never traced.
- Empty side and boundaries, 3/5: at index 0 on `[2,1,-1]` the user gave "Left sum = 0 (no elements to the left of
  index 0)" unprompted. The statement says an empty side is 0, and the last index was not probed.
- Cost at the limits, 3/5: the simple approach was "around 10^8 additions", right and unprompted (as on 303). The cost of
  the submitted approach (O(n) time, O(1) space) was not asked for.
- What each sum holds at the check, 2/5: `left` was right ("the sum of all elements that are on the left of 'i'", and
  "existing left which doesnt have our current arr[i]"). `right` was described as "the remaining elements other than
  left and current arr[i]. so we subtract arr[i] from it", which contradicts itself. The trace at `i = 0` (where
  `right` is 2) was not answered. The first version's trace was dropped at the user's request. Neither counts as a pass.
- Prefix array as entries, 2/5: "a prefix array again" came without prompting (a transfer from 303), but the left and
  right sums were written as `sumPrefix(0, i - 1)` and `sumPrefix(i + 1, n - 1)`, range sums and not entries. Asked for
  entries only, the user changed approach. 303's "why the subtraction works" (2/5) is not raised by this.
- Overflow: not probed yet (values are at most 1000 in size, so it is likely a weak test here).

## 724: misconceptions and habits seen

- Wrote a range-sum function (`sumPrefix(a, b)`) where an array entry was asked for, the same gap as in 303 (a formula
  that is not built from array entries).
- Changed the order of update and comparison between two messages without saying so or why; asked about it, answered
  about the corrected version instead.
- Described `right` at the comparison as excluding `arr[i]` while also subtracting `arr[i]` from it.
- Asked to trace a number (`right` at `i = 0`), the user ended the thread instead. Same pattern as before: a requested
  derivation is dropped when it gets narrow. This session I asked four narrow questions in a row on the order of the
  update and comparison; the user said "just forget the first approach ffs" and then "bro just finish it up". Next
  time, ask fewer probes on one point and come back to it later.

## 724: review queue

- Around 2027-01-05: without notes, say what `left` and `right` each hold at the comparison (trace `[2,1,-1]` at
  `i = 0`), and why the check reads `left == right - nums[i]`.
- Redo the first version (update, then compare) on `[2,1,-1]` and say what it returns.
- Write the left and right sums at index `i` using only entries of a prefix array, and handle `i = 0` and `i = n - 1`.

## Earlier problem: 303, saved 2027-01-01

```
resume from:
Topic: LeetCode 303, Range Sum Query - Immutable, saved 2027-01-01   overall: ████░░░░░░ 47%
-----------------------------------------------------------------
Prefix array: build and query     [██████░░░░]  3/5  Accepted first try; formula needed two fixes in chat
Boundary (left = 0, padded array) [██████░░░░]  3/5  three tries in chat, each after a narrow question
Cost at the limits (time, space)  [██████░░░░]  3/5  N^4 slip; first total left out the calls
Overflow on the constraints       [██████░░░░]  3/5  first reason "2^10"; the int limit needed asking
Why the subtraction works         [████░░░░░░]  2/5  <- current focus (first answer half wrong)
Link to difference array (2848)   [░░░░░░░░░░]  --   not probed yet (counts as 0 in the overall)
-----------------------------------------------------------------
Target level: 4/5 on every subskill. Final mixed assessment not run yet.
```

## 303: evidence behind each level

- Prefix array, build and query, 3/5: "about 10^8 additions" for the loop per call was right and unprompted, and "we can
  create a prefix array" came when asked what the constructor could compute once. The first formula
  (`prefix[b] - prefix[a] + arr[a]`) was right, but the index-1 entry was written as 0, and the next formula
  (`P[L] - P[R-1]`) was wrong until the number it gave (3, not -1) was asked for. Submitted and Accepted first try
  (2229260793, 15/15, 10 ms); checked here on 1,000,000 random queries, 0 mismatches. Held at 3 because the formula
  slips happened in chat, and one independent success is not two checks.
- Boundary, 3/5: `P[-1]` for `left = 0` was seen only when asked. The fix took three answers ("return P[0]", "R = 0",
  then `P[R]`), each after a narrow question that asked for the number. The padded array came as "idk, maybe ...", then
  `P[0] = 0` and `P[right + 1] - P[left]` were right. `P[1]` and `P[2]` were given only when asked a second time.
- Cost at the limits, 3/5: the constructor was first "O(N^4)" (10^16 at N = 10^4), then 10^4 after one question. The
  first total was "10^4" (the constructor only); "2 x 10^4 ... still doable" came after the probe. Space 10^4 extra ints.
- Overflow on the constraints, 3/5: first "it would fit in an int, as we can fit 2^10" (no number, wrong reason). Then
  10^4 x 10^5 = 10^9, and for 10^5 values "10^10 doesn't fit, so use long". The int limit ("roughly 2.14 * 10^9") came
  only when asked. Better than Two Sum's 2/5 (no explanation was needed), but not yet independent.
- Why the subtraction works, 2/5: "P[i] means sum of first i elements" came after three asks. The teach-back "remove
  whatever is after right and before left" was half wrong; "the elements before left" came after one narrow question.
- Link to the difference array: not probed yet.

## 303: misconceptions and habits seen

- Writes a formula with the wrong indices and calls it a typo once asked for the number it gives; the right version was
  already on the table one message earlier.
- Does not look for the boundary case (`left = 0`) until asked.
- Writes a magnitude as a power of N (`N^4` for 10^4), and leaves out a term of a total (the calls) until asked.
- Answers part of a multi-part question (`P[1]`, `P[2]` and what `P[i]` holds; the int limit) and skips the rest.
- Reasons about fitting in an int from an unrelated number ("2^10") before computing the worst case.
- Thinks the subtraction removes elements on both sides; `P[right + 1]` already has nothing after `right`.

## 303: review queue

- Around 2027-01-04: without notes, say what `P[i]` holds, why `P[right + 1] - P[left]` removes only the part before
  `left`, and write `sumRange` with no special case.
- Overflow check on a fresh example, with the int limit stated before being asked.
- Link prefix sums to the difference array left unprobed on 2848.

## Earlier problem: 2848, saved 2026-12-31

```
resume from:
Topic: LeetCode 2848, Points That Intersect With Cars, saved 2026-12-31   overall: ████░░░░░░ 43%
-----------------------------------------------------------------
Inclusive endpoint counting       [██████░░░░]  3/5  needed the [4,4] probe
Marking points (set / array)      [████████░░]  4/5  * independent, proposed unprompted
Sort and merge intervals          [██████░░░░]  3/5  <- current focus
Complexity with the constraints   [██████░░░░]  3/5  two misses, each fixed after one probe
Difference array / prefix sum     [░░░░░░░░░░]  --   not probed yet (counts as 0 in the overall)
Edge cases (touch/nest/dup/point) [░░░░░░░░░░]  --   not probed yet (counts as 0 in the overall)
-----------------------------------------------------------------
Target level: 4/5 on every subskill. Final mixed assessment not run yet.
```

## 2848: evidence behind each level

- Inclusive endpoint counting, 3/5: the first answer found the lost points ("we are losing 2 points in total ...
  inclusive on one end and we lose 1") but was vague; the single-car probe `[4,4]` was needed before "one point,
  so 4 - 4 gives 0, wrong".
- Marking points, 4/5: the HashSet-of-every-point idea came unprompted in the diagnostic, and after the first
  Accepted the `boolean[101]` version was proposed unprompted ("since each element is under 100 ...") and described
  correctly on Example 2. Submitted and Accepted (2228971848), 3 ms.
- Sort and merge, 3/5: the two-pointer merge was described unprompted and its code was Accepted on the first try
  (2228965595, 6 ms). Held at 3: the trace was never given in words ("too big to type"), and the check question
  about the `Math.max` in the merge step got "idk" twice. It was closed at the user's request and is not counted as
  a pass.
- Complexity with the constraints, 3/5: the array version was first costed O(N * 2) (endpoints, not points visited),
  corrected to O(N * 100) after "100 cars, all [1,100]". For coordinates up to 10^9 the first choice was marking with
  a hashset "if space wasnt an issue"; after "one car [1, 10^9], how many insertions?" the user switched back to sort
  and merge. The "less steps but faster" comparison was never made with numbers.
- Difference array / prefix sum and edge cases: not probed yet.

## 2848: misconceptions and habits seen

- Counted the work of the array version from the input's shape (two numbers per car) and not from the points it
  visits.
- Compared two solutions as "less steps" and "faster" without counting steps at the limits.
- Could not say what the `Math.max` in the merge step is for, or trace `[[1,10],[2,3]]`.
- Replaced a requested trace with a submission (the code was the trace). Same habit as in 3942: a requested
  derivation is skipped or answered with "idk" until it is narrowed.

## 2848: review queue

- Around 2027-01-03: re-solve without notes, say the merge trace in words, and re-ask the `Math.max` question (an
  input where using only the second car's end gives a wrong answer).
- Difference array / prefix sum over 1..100, and edge cases (touching, nested, duplicate, single-point cars).
- Cost from what the loop visits (every point of every car), checked against the largest input.

## Earlier problem: 3942, saved 2026-12-31

```
resume from:
Topic: LeetCode 3942, Minimum Operations to Sort a Permutation, saved 2026-12-31   overall: ██████░░░░ 63%
-----------------------------------------------------------------
Effect of the two operations      [████████░░]  4/5  * independent
What never changes / -1 test      [████████░░]  4/5  * independent
Counting the minimum operations   [██████░░░░]  3/5
Edge cases (n=1, n=2, sorted)     [██████░░░░]  3/5
Cost for n up to 10^5             [██████░░░░]  3/5
Rules -> code (guards, constants) [████░░░░░░]  2/5  3 of 4 submissions failed on slips
-----------------------------------------------------------------
Target level: 4/5 on every subskill. Final mixed assessment not run yet.
```

## 3942: evidence behind each level

- Effect of the operations, 4/5: applied rotation and reversal correctly across many hand traces without help
  (Questions 1, 2, 14, 15, 21, 22).
- What never changes / -1 test, 4/5: the "neighbouring non-zero values must differ by exactly 1" rule was the
  user's own (Question 6), restated unprompted (Question 26), including the last-to-first pair (Question 27).
  The reason it works (neighbouring pairs never change; reversal only flips direction) needed a direct
  explanation after three misses. An exhaustive check up to n = 8 confirmed the rule has no mismatches.
- Counting the minimum, 3/5: the ascending formula `min(i, n - i + 2)` was derived by the user (Question 18);
  the descending formula first came out as `n - i - 1` and needed a correction, then `min(i + 2, n - i)` held
  on four cases. Needed explanations for when a reverse is required (direction, not the 0's position).
- Edge cases, 3/5: the `n <= 2` ambiguity of "0 followed by n - 1" was recognised when asked and the fix
  (flag stays ascending) was the user's, but the first two submissions still failed on guards.
- Cost for n up to 10^5, 3/5: O(n) time and O(1) space stated unprompted. The simulate-the-sequence cost
  (about 5 x 10^9 steps) needed an explanation, then n <= 1000 was correct.
- Rules -> code, 2/5: submissions 2228879838, 2228880264, 2228880630 all failed on things the discussion had
  already covered (the `n > 2` guard hid the 0's position for `[1,0]`; the pair ending in 0 was not exempt; the
  constant `+ 1` where the derived cost is `+ 2`). Accepted on the fourth (2228882265), 1001/1001, and a
  fifth was a one-line cleanup. The user fixed each failing case without answering the narrow question.

## 3942: misconceptions and habits seen

- Believed a reverse is needed depending on where the 0 sits ("only when the 0 is on the right", "only when
  descending with 0 at the end"). It is the direction of the circle that decides; the 0's position only
  decides whether a reverse is worth using.
- Argued impossibility with "a mountain in the middle" and "more than one pivot" before the neighbour-pairs
  idea; explained directly.
- Wrote the descending cost as `n - i - 1`, leaving out the reverse itself, after testing on only one example.
- Gave two incompatible descriptions of the direction rule (skip pairs containing 0 vs flip on the pair
  `[0, n-1]`). Resolved by tracing `[1, 0, 4, 3, 2]`.
- Thought the direction test needs the array to already be in ascending or descending order; it relies on
  the validity check having passed.
- Pattern, again: answers a neighbouring question (Q35 "2^n" for a search tree when asked about simulating a
  known sequence), skips requested derivations, and says "idk" when asked to estimate a magnitude.

## 3942: review queue

- Around 2027-01-03: re-derive both cost formulas without notes, including where the `+ 2` comes from.
- Before submitting a formula, run it against every small case or a brute force.
- The `n <= 2` guard and the pair that ends in 0: re-check on a fresh variant.
- Large-n arithmetic: worst-case count times cost per step against the constraint.

## Earlier problem: Two Sum (LeetCode #1), saved 2026-12-31

```
resume from:
Topic: Two Sum (LeetCode #1), saved 2026-12-31          overall: ██████░░░░ 63%
-----------------------------------------------------------------
Complexity analysis (time/space)  [██████░░░░]  3/5
Brute force (all pairs)           [██████░░░░]  3/5
Hash-map complement idea          [████████░░]  4/5
Edge cases (dupes, reuse, order)  [██████░░░░]  3/5
Constraint / overflow analysis    [████░░░░░░]  2/5  weakest
Java implementation               [████████░░]  4/5  * independent
-----------------------------------------------------------------
Target level: 4/5 on every subskill (default). Final mixed assessment not run yet.
```

### Two Sum: evidence behind each level

- Complexity analysis, 3/5: HashSet vs loop trade-off and brute-force costs correct, but costs only came
  when asked, and a HashMap insert was first called O(log n). Derived O(n^2) for the all-keys-collide case
  after an explanation.
- Brute force, 3/5: inner loop start index needed one narrow question (`i + 1`, not "the current element").
- Hash-map complement idea, 4/5: proposed unprompted when asked to beat O(n^2), traced `[3,2,4]` correctly,
  costed it (O(n) time, O(n) space), derived the collision degradation.
- Edge cases, 3/5: lookup-before-insert reasoned unprompted and explained (Questions 8-9). The duplicate
  overwrite argument needed a direct explanation, then two narrowing questions in the spaced review
  (Questions 25-27). Not yet a clean unprompted explanation.
- Constraint / overflow analysis, 2/5: needed a direct explanation after two misses; the +-1.5*10^9 variant
  was then right.
- Java implementation, 4/5: accepted first try (2228807144), then correctly refactored to one lookup per
  iteration with `getOrDefault` and a justified `-1` sentinel (2228813361). Two independent checks.

### Two Sum: misconceptions and habits seen

- Called a HashSet the cheapest way to check one value. Building it costs O(n); the plain loop ties on time
  and wins on space.
- Described the inner brute-force loop as starting "from the current element" (would pair an element with
  itself).
- Read "exactly one answer exists" as "any pair is valid". The "any order" refers to the order of the two
  indices.
- Thought a hash-map insert costs O(log n). Typical `get`/`put` is O(1) on average; only heavy collisions
  degrade it (treeified buckets give O(log n) in Java 8+).
- Duplicate overwrite: first described it as replacing the key, then argued only about the values summing
  correctly. Missing half: the later copy's index is still below the current index, so the indices stay
  distinct.
- Overflow: reached for `Integer.MIN_VALUE`/`MAX_VALUE` instead of computing the worst case inside the
  stated constraints.

### Two Sum: review queue

- Duplicate-overwrite argument, unprompted: around 2027-01-03. Needs both halves (same value, index still
  below `i`).
- Overflow / constraint check on a fresh example: read the constraints, compute the worst case against the
  type's limits.
- Per-operation HashMap cost and what has to be true for it (keys spread across buckets).

## Goal

- Set 2026-12-31: pattern mastery, no deadline. Patterns go in prerequisite order, each to 4/5 before
  moving on.

## Not yet decided

- Next problem: 1854 Maximum Population Year (Easy) is the suggestion (counting over ranges, like 2848, with the
  prefix-sum idea in hand), then 1094 Car Pooling (Medium). Not started; the user picks. The order of patterns is
  still open, and the prerequisite edges in `brain/prerequisites.md` are the user's to approve. Prefix sum is not at
  4/5 yet (303 and 724 are mostly 3/5, with 2/5 on the explanations), so a prefix-sum problem with a written
  explanation is also a fair pick.
