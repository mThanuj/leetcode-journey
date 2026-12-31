import { questionMeta, submissionDetail } from './leetcode.mjs';
import { problemExists, saveProblem, saveSubmission, submissionSeen } from './store.mjs';

// items: list entries or state.pending entries. Returns saved (merged) and still-pending.
// Idempotent: seen ids are skipped, so a retried page never duplicates a file.
export async function ingestItems({ client, dataDir, items }) {
  const saved = [];
  const pending = [];
  for (const item of items) {
    if (submissionSeen(dataDir, item.id)) continue;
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

export function dedupeById(items) {
  const seen = new Map();
  for (const item of items) if (!seen.has(item.id)) seen.set(item.id, item);
  return [...seen.values()];
}
