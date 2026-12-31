import { listSubmissions, questionMeta, submissionDetail } from './leetcode.mjs';

// Prints key names and counts only. Never prints values, code, or cookies.
export async function runSmoke({ client, out = console.log }) {
  const page = await listSubmissions(client, { offset: 0, limit: 5 });
  const keys = Object.keys(page.submissions[0] ?? {}).join(', ') || '(none)';
  out(`list: ${page.submissions.length} items, keys: ${keys}, hasNext: ${page.hasNext}`);
  if (page.submissions.length === 0) {
    out('no submissions on this account; detail and question checks skipped');
    return;
  }
  const first = page.submissions[0];
  const det = await submissionDetail(client, first.id);
  out(`detail: final=${det.final}${det.final ? `, keys: ${Object.keys(det.detail).join(', ')}` : ''}`);
  const q = await questionMeta(client, first.titleSlug);
  out(`question: keys: ${Object.keys(q).join(', ')}`);
}
