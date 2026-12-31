import { listSubmissions } from './leetcode.mjs';
import { dedupeById, ingestItems } from './ingest.mjs';
import { appendEvent, readState, writeState } from './store.mjs';
import { defaultSleep, makeRetryHandler, recordFailure, withRetry } from './policy.mjs';

export const PAGE_SIZE = 20;

export async function runBackfill({ client, dataDir, sleep = defaultSleep, pageSize = PAGE_SIZE }) {
  const state = readState(dataDir);
  if (state.backfill.complete) return state;
  const retry = { sleep, onRetry: makeRetryHandler(dataDir, state) };
  try {
    for (;;) {
      const offset = state.backfill.cursor;
      const page = await withRetry(() => listSubmissions(client, { offset, limit: pageSize }), retry);
      const work = dedupeById([...state.pending, ...page.submissions]);
      const result = await withRetry(() => ingestItems({ client, dataDir, items: work }), retry);
      state.pending = result.pending;
      state.status = 'ok';
      state.lastError = null;
      const done = page.submissions.length === 0 || !page.hasNext;
      if (done) state.backfill.complete = true;
      else state.backfill.cursor = offset + page.submissions.length;
      writeState(dataDir, state);
      if (done) break;
    }
    appendEvent(dataDir, { type: 'BACKFILL_DONE', detail: 'complete' });
    return state;
  } catch (err) {
    recordFailure(dataDir, state, err);
    throw err;
  }
}
