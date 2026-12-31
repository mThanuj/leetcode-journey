import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readJsonCached, reasonFor } from './safe-read.mjs';

const SLUG = /^[a-z0-9-]+$/;

function problemTitle(journeyRoot, slug) {
  if (typeof slug !== 'string' || !SLUG.test(slug)) return slug ?? '';
  const r = readJsonCached(join(journeyRoot, 'data', 'problems', `${slug}.json`));
  return r.ok && typeof r.value.title === 'string' ? r.value.title : slug;
}

function summarise(journeyRoot, s) {
  const seconds = Number(s.timestamp);
  return {
    id: String(s.id),
    slug: s.titleSlug ?? null,
    title: problemTitle(journeyRoot, s.titleSlug),
    verdict: s.statusDisplay || 'Pending',
    passed: s.totalCorrect ?? null,
    total: s.totalTestcases ?? null,
    runtimeDisplay: s.runtimeDisplay ?? null,
    at: Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toISOString() : null,
  };
}

// Summaries only: the code is never included. Files that cannot be read are counted, not fatal.
export function readRecentSubmissions(journeyRoot, limit = 10) {
  const dir = join(journeyRoot, 'data', 'submissions');
  let names;
  try {
    names = readdirSync(dir).filter((n) => /^\d+\.json$/.test(n));
  } catch (err) {
    return { ok: false, reason: reasonFor(err) };
  }
  const records = [];
  let skipped = 0;
  for (const name of names) {
    const r = readJsonCached(join(dir, name));
    if (r.ok && r.value && typeof r.value === 'object') records.push(r.value);
    else skipped += 1;
  }
  records.sort((a, b) => Number(b.timestamp ?? 0) - Number(a.timestamp ?? 0));
  return { ok: true, skipped, items: records.slice(0, limit).map((s) => summarise(journeyRoot, s)) };
}
