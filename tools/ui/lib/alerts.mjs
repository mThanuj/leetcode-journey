import { join } from 'node:path';
import { readTextFile } from './safe-read.mjs';

const ALERT_TYPES = new Set(['AUTH_EXPIRED', 'SHAPE_ERROR', 'POLL_ERROR', 'BRAIN_ERROR']);

// events.log lines are: <iso time> TAB <type> TAB <submission id> TAB <slug> TAB <detail>.
export function readAlerts(journeyRoot, now = Date.now(), windowMs = 24 * 3600 * 1000, limit = 5) {
  const r = readTextFile(join(journeyRoot, 'data', 'events.log'));
  if (!r.ok) return { ok: false, reason: r.reason };
  const alerts = [];
  for (const line of r.value.split('\n')) {
    const [at, type, , , detail = ''] = line.split('\t');
    if (!ALERT_TYPES.has(type)) continue;
    const time = Date.parse(at);
    if (Number.isNaN(time) || now - time > windowMs) continue;
    alerts.push({ at, type, detail });
  }
  return { ok: true, alerts: alerts.slice(-limit).reverse() };
}
