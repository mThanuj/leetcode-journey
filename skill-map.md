# Skill map (latest)

Saved: 2026-12-31, after the third problem (LeetCode 2848). To resume, start a session in this folder and say
`resume from:` followed by the block below. The 3942 and Two Sum blocks further down are the earlier problems.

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

- Next problem: not chosen. 3942 was picked by the user from outside the arrays/hashing track, so the order
  of patterns is still open; the prerequisite edges in `brain/prerequisites.md` are the user's to approve.
