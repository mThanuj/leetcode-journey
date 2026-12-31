import { questionMeta, submissionDetail } from './leetcode.mjs';
import { problemExists, saveProblem, saveSubmission, submissionSeen } from './store.mjs';

// The list shows an empty verdict while a submission is still being judged. VERIFIED live
// 2026-12-31: in that window submissionDetails already carries a numeric statusCode (16) with null
// runtime and memory, so the detail alone cannot tell "judging" from "judged". An entry that the list
// showed without a verdict stays pending until a fresh list entry (merged in by dedupeById) has one.
// Older state files may hold bare {id, titleSlug} stubs; those fall through to the detail check.
const listShowsNoVerdict = (item) => item.statusDisplay !== undefined && !item.statusDisplay;

// items: list entries or state.pending entries. Returns saved (merged) and still-pending.
// A pending entry keeps the list fields it was seen with, so a verdict survives the retry even when the
// id never shows up on a later page (backfill walks older pages only).
// Idempotent: seen ids are skipped, so a retried page never duplicates a file.
// onNewProblem(titleSlug) is called each time a problem is saved for the first time. The caller keeps its
// own record: a retried call skips what an earlier attempt already saved, so a return value would lose it.
export async function ingestItems({ client, dataDir, items, onNewProblem }) {
  const saved = [];
  const pending = [];
  for (const item of items) {
    if (submissionSeen(dataDir, item.id)) continue;
    if (listShowsNoVerdict(item)) {
      pending.push(item);
      continue;
    }
    const res = await submissionDetail(client, item.id);
    if (!res.final) {
      pending.push(item);
      continue;
    }
    if (!problemExists(dataDir, item.titleSlug)) {
      saveProblem(dataDir, await questionMeta(client, item.titleSlug));
      onNewProblem?.(item.titleSlug);
    }
    const merged = { ...item, ...res.detail };
    saveSubmission(dataDir, merged);
    saved.push(merged);
  }
  return { saved, pending };
}

// One entry per id, in first-seen order. Later entries override earlier fields, so a fresh list
// entry (verdict, timestamp, lang) wins over the older copy kept in state.pending.
export function dedupeById(items) {
  const merged = new Map();
  for (const item of items) merged.set(item.id, { ...merged.get(item.id), ...item });
  return [...merged.values()];
}
