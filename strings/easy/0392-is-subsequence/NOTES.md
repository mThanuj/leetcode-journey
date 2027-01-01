# 392. Is Subsequence

- Link: https://leetcode.com/problems/is-subsequence/
- Difficulty: Easy
- Topic: strings (tags in the synced data: Two Pointers, String, Dynamic Programming; my from-memory list also had Greedy, which the synced data does not)
- Pattern: two pointers, one over `s` and one over `t` (the tutor's expectation; the user proposed it unprompted)
- Language: Java 21
- Statement source: written from memory of leetcode.com. The stored problem data (`data/problems/`) holds tags only, no statement text, so the constraints below are not checked against the live page. The user's leetcode.com page is the source of truth. Given strings `s` and `t`, return true if `s` is a subsequence of `t` (its characters appear in `t` in the same order, not necessarily next to each other). Constraints: 0 <= s.length <= 100, 0 <= t.length <= 10^4, lowercase English letters. Examples: `s = "abc", t = "ahbgdc"` -> true; `s = "axc", t = "ahbgdc"` -> false.
- Follow-up (not asked yet): many incoming strings `s` against the same `t`.

## Timeline

### 2027-01-01: session start, before coding

- Chosen by the user from the list of options ("Something else", then "392").
- Q1, walk `s = "abc"`, `t = "ahbgdc"` through `t`: the user proposed two pointers unprompted ("i points to a character on s, and j is a character on t ... until either i overflows or j overflows ... check if i overflew, return true"). No trace yet.
- Q2, when each pointer runs off the end and whether checking `i` is still right: a full step-by-step trace (8 steps, `i` and `j` compared, `j` moved on a mismatch, both moved on a match, both at the end together, "since i is at end, return true"). Right.
- Q3, comparisons in the worst case at |s| = 100, |t| = 10^4: "around 10^4 comparisons. as we move through j and compare". Right, with the reason (every step moves `j`).
- After the Accepted (check questions, no praise), LeetCode's follow-up (10^9 strings `s` against one `t`):
  - Q4, total comparisons with the submitted approach: "about 10^13" (10^9 x 10^4). Right.
  - Q5, what to compute once from `t`: "idk". Narrowed twice. Q6, the question the loop asks each time: "is t[j] equal to s[i]" (true but not the one asked; the position-and-letter question, "where is the next occurrence of this letter after position j", was given to the user). Q7, with a stored list of positions per letter: "i'd check the list of positions for s[i]". Vague; given the list `[2, 6, 9]` and a previous match at position 5: "take the first position after 5, because we need a subsequence meaning we need to move forward and not backward in an order" (right, the earliest one; the reason for picking the earliest and not a later one was not given and was told to the user).
  - Q8, finding that entry in a sorted list of up to 10^4: "binary search, about 14 steps". Right.
  - Q9-Q11, the total for 10^9 strings of 100 letters: first "10^9 x 14 = 1.4 x 10^10, about 700 times fewer" (left out the 100 letters per string, the same kind of omission as the calls on 303); after "how many binary searches does one `s` need": "one per letter, so 100"; then "1.4 x 10^12, about 7 times fewer". Right.
  - The idea (per-letter sorted position lists plus binary search) was given to the user as a hint, not proposed by the user. Not counted as user-derived.

## Attempts

1 submission, Accepted on the first try.

- 2229319227: Accepted, 23/23, 2 ms (77th percentile), 42.9 MB (5th percentile), logged 2027-01-01T08:16:25Z. Compiled here and checked against an independent reference (longest common subsequence length equals `s.length()`) on 300,000 random pairs (`s` up to 7 characters, `t` up to 15, alphabets of 1 to 26 letters; 139,013 true and 160,987 false), plus both examples, empty `s`, both empty, empty `t` and `s` longer than `t`: 0 mismatches.
  - Shape: `i` and `j` start at 0; the loop runs while both are in range; on a match both advance, otherwise only `j`; it returns `i == s.length()`.

## Hints needed (before coding)

None for the main problem: the two-pointer idea, the trace and the cost came from the user. For the follow-up the idea was not derived: "idk" on what to compute once from `t`, then three narrowing questions, and the per-letter sorted position lists were given as a hint ("suppose you stored, for each letter, the list of positions where it appears in `t`"). The reason the earliest match after the previous position is enough was told to the user, not derived.

## Final approach

Two pointers: `i` over `s`, `j` over `t`; advance both on a match, only `j` otherwise; true if `i` reaches `s.length()`. Submitted and Accepted. The follow-up idea (a sorted list of positions per letter, then a binary search for the first position after the previous match, taking the earliest) was worked through in chat and not coded.

## Complexity

Main approach: O(|t|) time (at most 10^4 comparisons, independent of `s`), O(1) extra space. Follow-up at 10^9 strings of 100 letters against one `t` of 10^4: the submitted approach is 10^13 comparisons; with lists and binary search about 14 steps per letter, 100 letters, 1.4 x 10^12 in all, about 7 times fewer, for 10^4 stored positions (about 26 lists) of memory. The user's first total left out the 100 letters per string.

## Revisit

- Around 2027-01-06: say in words why taking the earliest match after the previous position is enough (why 6, not 9, in `[2, 6, 9]` after position 5).
- Re-derive the follow-up's total (letters per string x steps per search x number of strings) and the extra memory, without leaving a factor out.
- What to compute once from `t` when `t` is fixed and many `s` arrive (answered "idk" here; the same idea as the prefix array on 303).
- The empty `s`, empty `t` and `s` longer than `t` cases were not discussed in chat (the code handles them; checked here).
