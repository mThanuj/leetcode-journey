import { join } from 'node:path';
import { readJsonFile } from './safe-read.mjs';

export function readStatus(journeyRoot, now = Date.now()) {
  const r = readJsonFile(join(journeyRoot, 'data', 'state.json'));
  if (!r.ok) return { ok: false, reason: r.reason };
  const s = r.value;
  const polled = s.lastPollAt ? Date.parse(s.lastPollAt) : Number.NaN;
  return {
    ok: true,
    status: s.status ?? 'unknown',
    backfillComplete: Boolean(s.backfill?.complete),
    lastPollAt: s.lastPollAt ?? null,
    lastPollAgeSec: Number.isNaN(polled) ? null : Math.max(0, Math.round((now - polled) / 1000)),
    lastErrorKind: s.lastError?.kind ?? null,
    pending: Array.isArray(s.pending) ? s.pending.length : 0,
  };
}
