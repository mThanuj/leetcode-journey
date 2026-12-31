import { LeetCodeError } from './client.mjs';
import { listSubmissions } from './leetcode.mjs';
import { dedupeById, ingestItems } from './ingest.mjs';
import { appendEvent, readState, writeState } from './store.mjs';
import { defaultSleep, makeRetryHandler, recordFailure, withRetry } from './policy.mjs';

export const WATCH_INTERVAL_MS = 45_000;
export const JITTER_RATIO = 0.2;

// onNewProblems(titleSlugs) runs after a poll that saved a problem for the first time, even if the poll then
// failed, because the files are already on disk. The brain is derived data: a failing rebuild is recorded
// as BRAIN_ERROR and never fails the poll.
export async function runWatchOnce({ client, dataDir, sleep = defaultSleep, pageSize = 20, onNewProblems }) {
  const state = readState(dataDir);
  if (!state.backfill.complete) {
    throw new Error('watch needs a finished backfill; run `sync.mjs backfill` first');
  }
  const retry = { sleep, onRetry: makeRetryHandler(dataDir, state) };
  const newProblems = new Set(); // outlives withRetry, which re-runs ingestItems from the start
  try {
    const page = await withRetry(() => listSubmissions(client, { offset: 0, limit: pageSize }), retry);
    const work = dedupeById([...state.pending, ...page.submissions]);
    const result = await withRetry(
      () => ingestItems({ client, dataDir, items: work, onNewProblem: (slug) => newProblems.add(slug) }),
      retry,
    );
    for (const s of result.saved) {
      appendEvent(dataDir, { type: 'SUBMISSION', submissionId: s.id, slug: s.titleSlug, detail: s.statusDisplay });
    }
    state.pending = result.pending;
    state.status = 'ok';
    state.lastError = null;
    state.lastPollAt = new Date().toISOString();
    writeState(dataDir, state);
    return result.saved;
  } catch (err) {
    recordFailure(dataDir, state, err);
    throw err;
  } finally {
    await notifyNewProblems(dataDir, newProblems, onNewProblems);
  }
}

async function notifyNewProblems(dataDir, newProblems, onNewProblems) {
  if (!onNewProblems || newProblems.size === 0) return;
  try {
    await onNewProblems([...newProblems]);
  } catch (err) {
    appendEvent(dataDir, { type: 'BRAIN_ERROR', detail: `brain rebuild failed: ${err.message}` });
  }
}

export async function runWatch({
  client,
  dataDir,
  sleep = defaultSleep,
  random = Math.random,
  intervalMs = WATCH_INTERVAL_MS,
  maxPolls = Infinity,
  pageSize = 20,
  onNewProblems,
}) {
  for (let i = 0; i < maxPolls; i += 1) {
    try {
      await runWatchOnce({ client, dataDir, sleep, pageSize, onNewProblems });
    } catch (err) {
      if (err instanceof LeetCodeError && err.kind === 'auth') return 'auth_expired';
      throw err;
    }
    await sleep(intervalMs + Math.floor(random() * JITTER_RATIO * intervalMs));
  }
  return 'stopped';
}
