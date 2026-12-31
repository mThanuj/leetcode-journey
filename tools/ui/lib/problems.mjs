import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { assertInside } from '../../sync/store.mjs';
import { readJsonCached, readTextFile, reasonFor } from './safe-read.mjs';

const SLUG = /^[a-z0-9-]+$/;
const ID = /^\d+$/;
const CLIP = 4000;
const NOT_TOPIC_DIRS = new Set(['data', 'brain', 'tools', 'node_modules']);
const NOT_FOUND = { ok: false, reason: 'not found', notFound: true };

const clip = (value) => {
  if (typeof value !== 'string') return null;
  return value.length > CLIP ? `${value.slice(0, CLIP)}…` : value;
};

function isoFrom(timestamp) {
  const seconds = Number(timestamp);
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toISOString() : null;
}

const byTime = (a, b) => Number(a.timestamp ?? 0) - Number(b.timestamp ?? 0);

function readRecords(journeyRoot) {
  const dir = join(journeyRoot, 'data', 'submissions');
  let names;
  try {
    names = readdirSync(dir).filter((n) => /^\d+\.json$/.test(n));
  } catch {
    return [];
  }
  const records = [];
  for (const name of names) {
    const r = readJsonCached(join(dir, name));
    if (r.ok && r.value && typeof r.value === 'object') records.push(r.value);
  }
  return records;
}

function attemptSummary(s) {
  const verdict = s.statusDisplay || 'Pending';
  let failure = null;
  if (verdict !== 'Accepted') {
    const candidate = {
      input: clip(s.lastTestcase),
      actual: s.compileError ? null : clip(s.codeOutput),
      expected: clip(s.expectedOutput),
      error: clip(s.compileError ?? s.runtimeError),
    };
    if (Object.values(candidate).some((v) => v !== null)) failure = candidate;
  }
  return {
    id: String(s.id),
    verdict,
    passed: s.totalCorrect ?? null,
    total: s.totalTestcases ?? null,
    runtimeDisplay: s.runtimeDisplay ?? null,
    memoryDisplay: s.memoryDisplay ?? null,
    lang: s.lang ?? null,
    at: isoFrom(s.timestamp),
    failure,
  };
}

function meta(p) {
  const tags = Array.isArray(p.topicTags) ? p.topicTags : [];
  return {
    slug: p.titleSlug,
    number: String(p.frontendId ?? ''),
    title: typeof p.title === 'string' ? p.title : p.titleSlug,
    difficulty: p.difficulty ?? null,
    tags: tags.map((t) => t?.name).filter((n) => typeof n === 'string'),
  };
}

export function readProblems(journeyRoot) {
  const dir = join(journeyRoot, 'data', 'problems');
  let names;
  try {
    names = readdirSync(dir).filter((n) => n.endsWith('.json'));
  } catch (err) {
    return { ok: false, reason: reasonFor(err) };
  }
  const records = readRecords(journeyRoot);
  const items = [];
  let skipped = 0;
  for (const name of names) {
    const r = readJsonCached(join(dir, name));
    if (!r.ok || !r.value || !SLUG.test(String(r.value.titleSlug ?? ''))) {
      skipped += 1;
      continue;
    }
    const mine = records.filter((s) => s.titleSlug === r.value.titleSlug).sort(byTime);
    const last = mine[mine.length - 1];
    items.push({
      ...meta(r.value),
      attempts: mine.length,
      solved: mine.some((s) => s.statusDisplay === 'Accepted'),
      lastVerdict: last ? last.statusDisplay || 'Pending' : null,
      lastAt: last ? isoFrom(last.timestamp) : null,
    });
  }
  items.sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? '') || Number(a.number) - Number(b.number));
  return { ok: true, skipped, items };
}

function subdirs(path) {
  try {
    return readdirSync(path, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.') && !NOT_TOPIC_DIRS.has(d.name))
      .map((d) => d.name);
  } catch {
    return [];
  }
}

// <topic>/<difficulty>/<NNNN>-<slug>/NOTES.md, found by scanning, so no request text is ever joined into a path.
function readNotes(journeyRoot, number, slug) {
  if (!/^\d{1,6}$/.test(number)) return { ok: false, reason: 'no NOTES.md yet' };
  const folder = `${number.padStart(4, '0')}-${slug}`;
  for (const topic of subdirs(journeyRoot)) {
    for (const difficulty of subdirs(join(journeyRoot, topic))) {
      const file = join(journeyRoot, topic, difficulty, folder, 'NOTES.md');
      try {
        if (!statSync(file).isFile()) continue;
      } catch {
        continue;
      }
      const text = readTextFile(file);
      return text.ok ? { ok: true, text: text.value, path: relative(journeyRoot, file) } : { ok: false, reason: text.reason };
    }
  }
  return { ok: false, reason: 'no NOTES.md yet' };
}

export function readProblem(journeyRoot, slug) {
  if (typeof slug !== 'string' || !SLUG.test(slug)) return NOT_FOUND;
  const dir = join(journeyRoot, 'data', 'problems');
  const r = readJsonCached(assertInside(dir, join(dir, `${slug}.json`)));
  if (!r.ok) return { ok: false, reason: r.reason, notFound: r.reason === 'file not found' };
  const problem = meta(r.value);
  const attempts = readRecords(journeyRoot)
    .filter((s) => s.titleSlug === slug)
    .sort(byTime)
    .map(attemptSummary);
  return {
    ok: true,
    problem: { ...problem, link: `https://leetcode.com/problems/${slug}/` },
    attempts,
    notes: readNotes(journeyRoot, problem.number, slug),
  };
}

export function readSubmission(journeyRoot, id) {
  if (typeof id !== 'string' || !ID.test(id)) return NOT_FOUND;
  const dir = join(journeyRoot, 'data', 'submissions');
  const r = readJsonCached(assertInside(dir, join(dir, `${id}.json`)));
  if (!r.ok) return { ok: false, reason: r.reason, notFound: r.reason === 'file not found' };
  const s = r.value;
  return {
    ok: true,
    submission: { ...attemptSummary(s), slug: s.titleSlug ?? null, code: typeof s.code === 'string' ? s.code : '' },
  };
}

export function solvedSlugs(journeyRoot) {
  const slugs = readRecords(journeyRoot)
    .filter((s) => s.statusDisplay === 'Accepted' && typeof s.titleSlug === 'string')
    .map((s) => s.titleSlug);
  return [...new Set(slugs)].sort();
}
