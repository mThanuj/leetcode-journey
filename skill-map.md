# Skill map (latest)

Saved: 2026-12-31, after the second problem (LeetCode 3942). To resume, start a session in this folder and say
`resume from:` followed by the block below. The Two Sum block further down is the earlier problem.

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
