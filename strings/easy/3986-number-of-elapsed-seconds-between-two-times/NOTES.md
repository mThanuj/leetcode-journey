# 3986. Number of Elapsed Seconds Between Two Times

- Link: https://leetcode.com/problems/number-of-elapsed-seconds-between-two-times/ (the slug is guessed from the title, not confirmed; the user's leetcode.com page is the source of truth)
- Difficulty: Easy
- Topic: strings (tags from the mirror: Math, String; Weekly Contest 510, Q1)
- Pattern: not chosen; the tutor's expectation is to turn each time into seconds since midnight and subtract (not yet proposed by the user)
- Language: Java 21
- Statement source: read from the third-party mirror leetcode.doocs.org/en/lc/3986/ through a page summarizer, so the prose is a paraphrase (the title, tags, example values and outputs were given as exact). The user confirmed the statement matches leetcode.com. Given two valid times `startTime` and `endTime` in `"HH:MM:SS"` format, return the number of seconds that have elapsed from `startTime` to `endTime`. Constraints (as paraphrased): both strings are exactly 8 characters long and valid (hours 00-23, minutes 00-59, seconds 00-59); `endTime` is not earlier than `startTime`. Example 1: `"01:00:00"`, `"01:00:25"` -> 25. Example 2: `"12:34:56"`, `"13:00:00"` -> 1504.

## Timeline

### 2027-01-01: session start, before coding

- Chosen by the user: typed "3986" as the answer to "which problem do I set up next?" (after the 392 save). Not on the tutor's suggested list (1480, 1854), so it is the user's own pick. The tutor did not know the problem and looked it up.
- The user confirmed the statement matches leetcode.com. The guessed slug was right (the synced submission uses `number-of-elapsed-seconds-between-two-times`); the synced tags (Math, String) match the mirror's.
- Q1, get 1504 from Example 2 by hand: "we split using ':' and then subtract each split with the other time. hours * 60 * 60 + minutes * 60 + seconds and we get the answer." A per-component subtraction. Asked to give the three differences it produces on Example 2 and the formula's result: not answered; the user said "yeah, i think we can change the approach by converting both into seconds and subtracting them". The per-component version was never run by the user (for the record: it also gives 1504, with the differences 1, -34 and -56). Not counted as a pass or a miss.
- After the Accepted (check question, no praise): the largest possible answer and whether an `int` holds it, asked for "the number and the int limit you compare it with". Answer: "a day has 24 hours, which is 24 * 60 * 60 seconds. so that should fit into int which holds around 2.14 * 10^9". Right (the largest answer is 86399), with both numbers in the first answer and no narrowing. The int limit was asked for in the question, so this is not the fully unprompted overflow check from the 303 review queue.

## Attempts

1 submission, Accepted on the first try.

- 2229344239: Accepted, 999/999, 4 ms (48th percentile), 44.3 MB (19.9th percentile), logged 2027-01-01T09:08:27Z. Compiled here and checked against `java.time` (`Duration.between` on two `LocalTime` values) on 1,000,000 random valid pairs (start and end uniform over the day, end not before start), plus both examples, the same time twice (0) and the full day (`00:00:00` to `23:59:59`, 86399): 0 mismatches.
  - Shape: splits each time on `:`, computes `hours * 3600 + minutes * 60 + seconds` for both with `Integer.parseInt`, returns `endSeconds - startSeconds`. The conversion is written twice (no helper).

## Hints needed (before coding)

None. The formula `hours * 3600 + minutes * 60 + seconds` came in the first answer, the switch to "convert both to seconds and subtract" was the user's, and no hint was given. One question went unanswered: the three per-component differences on Example 2 (the user changed approach instead).

## Final approach

Convert each time to seconds since midnight (`split(":")`, `Integer.parseInt`, `hours * 3600 + minutes * 60 + seconds`) and subtract. Accepted. The conversion is written twice in the submitted code.

## Complexity

O(1) time and space: both strings are 8 characters. Not asked in chat. The largest answer is 86399 seconds, far below the int limit of about 2.14 x 10^9 (the user's check: 24 x 60 x 60 against 2.14 x 10^9).

## Revisit

- Around 2027-01-07: run the per-component version (subtract hours, minutes and seconds separately, then combine) on Example 2 and say the three differences and the result. The user changed approach instead of answering this on 2027-01-01.
- A variant to probe: what changes if `endTime` may be earlier than `startTime` (the next day)? Not asked yet.
- The overflow check on a fresh example with the int limit stated before being asked (the 303 item): this one was asked for both numbers.
