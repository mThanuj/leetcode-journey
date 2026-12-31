# Skill map (latest)

Saved: 2026-12-31, end of the first tutored session. To resume, start a session in this folder and say
`resume from:` followed by the block below.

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

## Evidence behind each level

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

## Misconceptions and habits seen (2026-12-31)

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
- Pattern: often gives the conclusion and skips the requested work (costs in Q5, the trace in Q10, a
  concrete input in Q13, the arithmetic in Q20) until asked again.

## Review queue

- Duplicate-overwrite argument, unprompted: around 2027-01-03. Needs both halves (same value, index still
  below `i`).
- Overflow / constraint check on a fresh example: read the constraints, compute the worst case against the
  type's limits.
- Per-operation HashMap cost and what has to be true for it (keys spread across buckets).

## Goal

- Set 2026-12-31: pattern mastery, no deadline. Patterns go in prerequisite order, each to 4/5 before
  moving on. Starting placement is the diagnostic map above.

## Not yet decided

- Next problem: not chosen. Under the goal, stay in the arrays/hashing pattern until its subskills reach
  4/5. Candidates: contains-duplicate (hash set), valid-anagram (counting with a map). Two Sum II on a
  sorted array (two pointers) belongs to the next pattern.
