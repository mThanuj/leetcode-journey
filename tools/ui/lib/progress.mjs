import { join } from 'node:path';
import { readJsonCached, readTextFile } from './safe-read.mjs';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_TARGET = 4;

export function validateProgress(p) {
  if (!p || typeof p !== 'object') return 'not an object';
  if (!Array.isArray(p.topics)) return 'topics must be an array';
  for (const [i, t] of p.topics.entries()) {
    if (typeof t.id !== 'string' || typeof t.title !== 'string') return `topics[${i}] needs string id and title`;
    if (!Array.isArray(t.subskills)) return `topics[${i}].subskills must be an array`;
    for (const [j, s] of t.subskills.entries()) {
      if (typeof s.name !== 'string') return `topics[${i}].subskills[${j}] needs a name`;
      if (!Number.isInteger(s.level) || s.level < 0 || s.level > 5) {
        return `topics[${i}].subskills[${j}].level must be an integer 0-5`;
      }
    }
  }
  const queue = p.reviewQueue ?? [];
  if (!Array.isArray(queue)) return 'reviewQueue must be an array';
  for (const [i, q] of queue.entries()) {
    if (typeof q.item !== 'string') return `reviewQueue[${i}] needs an item`;
    if (q.due !== null && !(typeof q.due === 'string' && DATE.test(q.due))) {
      return `reviewQueue[${i}].due must be YYYY-MM-DD or null`;
    }
  }
  return null;
}

function fallbackText(journeyRoot) {
  const t = readTextFile(join(journeyRoot, 'skill-map.md'));
  return t.ok ? t.value : null;
}

export function readProgress(journeyRoot) {
  const r = readJsonCached(join(journeyRoot, 'progress.json'));
  if (!r.ok) {
    const reason = r.reason === 'file not found' ? 'progress.json has not been written yet' : `progress.json: ${r.reason}`;
    return { ok: false, reason, fallbackText: fallbackText(journeyRoot) };
  }
  const problem = validateProgress(r.value);
  if (problem) return { ok: false, reason: `progress.json: ${problem}`, fallbackText: fallbackText(journeyRoot) };
  const p = r.value;
  return {
    ok: true,
    progress: {
      savedAt: p.savedAt ?? null,
      goal: p.goal ?? null,
      topics: p.topics.map((t) => ({
        id: t.id,
        slug: t.slug ?? null,
        title: t.title,
        target: Number.isInteger(t.target) ? t.target : DEFAULT_TARGET,
        subskills: t.subskills.map((s) => ({ name: s.name, level: s.level, note: s.note ?? null })),
        evidence: t.evidence ?? [],
        misconceptions: t.misconceptions ?? [],
      })),
      reviewQueue: (p.reviewQueue ?? []).map((q) => ({ due: q.due, topic: q.topic ?? null, item: q.item })),
    },
  };
}
