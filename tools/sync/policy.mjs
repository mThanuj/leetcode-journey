import { LeetCodeError } from './client.mjs';
import { appendEvent, redact, saveRawError, writeState } from './store.mjs';

export const BASE_BACKOFF_MS = 90_000;
export const MAX_BACKOFF_MS = 15 * 60_000;
export const POLL_ERROR_AFTER = 5;
const RETRYABLE = new Set(['rate_limit', 'server', 'network', 'blocked']);

export const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function backoffMs(failures) {
  return Math.min(BASE_BACKOFF_MS * 2 ** (failures - 1), MAX_BACKOFF_MS);
}

// Retries transient errors until the call succeeds. Auth and shape errors propagate at once.
export async function withRetry(fn, { sleep = defaultSleep, onRetry = () => {} } = {}) {
  let failures = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      if (!(err instanceof LeetCodeError) || !RETRYABLE.has(err.kind)) throw err;
      failures += 1;
      const waitMs = backoffMs(failures);
      onRetry({ kind: err.kind, failures, waitMs, message: err.message });
      await sleep(waitMs);
    }
  }
}

// POLL_ERROR: the first 'blocked' failure, then every POLL_ERROR_AFTER-th consecutive failure.
export function makeRetryHandler(dataDir, state) {
  return ({ kind, failures, waitMs, message }) => {
    state.lastError = { kind, message: redact(message), at: new Date().toISOString() };
    if (kind === 'blocked') state.status = 'blocked';
    if ((kind === 'blocked' && failures === 1) || failures === POLL_ERROR_AFTER) {
      appendEvent(dataDir, {
        type: 'POLL_ERROR',
        detail: `${kind}: ${message}; retry in ${Math.round(waitMs / 1000)}s`,
      });
    }
    writeState(dataDir, state);
  };
}

export function recordFailure(dataDir, state, err) {
  const at = new Date().toISOString();
  if (err instanceof LeetCodeError && err.kind === 'auth') {
    state.status = 'auth_expired';
    state.lastError = { kind: 'auth', message: 'LeetCode rejected the cookies', at };
    appendEvent(dataDir, { type: 'AUTH_EXPIRED', detail: 'LeetCode rejected the cookies; re-paste credentials' });
  } else if (err instanceof LeetCodeError && err.kind === 'shape') {
    const dump = saveRawError(dataDir, err.raw ?? err.message);
    state.lastError = { kind: 'shape', message: redact(err.message), at };
    appendEvent(dataDir, { type: 'SHAPE_ERROR', detail: `${err.message}; raw saved to errors/${dump}.json` });
  } else {
    state.lastError = { kind: 'unexpected', message: redact(err.message), at };
    appendEvent(dataDir, { type: 'POLL_ERROR', detail: `unexpected: ${err.message}` });
  }
  writeState(dataDir, state);
}
