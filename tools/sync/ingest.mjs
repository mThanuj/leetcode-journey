import { questionMeta, submissionDetail } from './leetcode.mjs';
import { problemExists, saveProblem, saveSubmission, submissionSeen } from './store.mjs';

// The list shows an empty verdict while a submission is still being judged. VERIFIED live
// 2026-12-31: in that window submissionDetails already carries a numeric statusCode (16) with null
// runtime and memory, so the detail alone cannot tell "judging" from "judged". A pending stub
// ({id, titleSlug}) has no statusDisplay at all, so it falls through to the detail check.
const listShowsNoVerdict = (item) => item.statusDisplay !== undefined && !item.statusDisplay;

// items: list entries or state.pending entries. Returns saved (merged) and still-pending.
// Idempotent: seen ids are skipped, so a retried page never duplicates a file.
export async function ingestItems({ client, dataDir, items }) {
  const saved = [];
  const pending = [];
  for (const item of items) {
    if (submissionSeen(dataDir, item.id)) continue;
    if (listShowsNoVerdict(item)) {
      pending.push({ id: item.id, titleSlug: item.titleSlug });
      continue;
    }
    const res = await submissionDetail(client, item.id);
    if (!res.final) {
      pending.push({ id: item.id, titleSlug: item.titleSlug });
      continue;
    }
    if (!problemExists(dataDir, item.titleSlug)) {
      saveProblem(dataDir, await questionMeta(client, item.titleSlug));
    }
    const merged = { ...item, ...res.detail };
    saveSubmission(dataDir, merged);
    saved.push(merged);
  }
  return { saved, pending };
}

// One entry per id, in first-seen order. Later entries override earlier fields, so a fresh list
// entry (verdict, timestamp, lang) wins over the stale {id, titleSlug} stub kept in state.pending.
export function dedupeById(items) {
  const merged = new Map();
  for (const item of items) merged.set(item.id, { ...merged.get(item.id), ...item });
  return [...merged.values()];
}
