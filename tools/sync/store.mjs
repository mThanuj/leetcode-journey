import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';

const secrets = new Set();

export function registerSecret(value) {
  if (value) secrets.add(value);
}

export function redact(text) {
  let out = String(text);
  for (const s of secrets) out = out.split(s).join('[redacted]');
  return out;
}

export function assertInside(root, target) {
  const base = resolve(root);
  const abs = resolve(target);
  if (abs !== base && !abs.startsWith(base + sep)) {
    throw new Error(`refusing to write outside ${base}: ${abs}`);
  }
  return abs;
}

export function atomicWriteText(root, target, text) {
  const abs = assertInside(root, target);
  mkdirSync(dirname(abs), { recursive: true });
  const tmp = `${abs}.tmp-${process.pid}-${Math.random().toString(36).slice(2)}`;
  try {
    writeFileSync(tmp, text, { mode: 0o600 });
    renameSync(tmp, abs);
  } catch (err) {
    try {
      unlinkSync(tmp);
    } catch {
      // temp file may not exist; the original error is the one to report
    }
    throw err;
  }
}

export function atomicWriteJson(root, target, obj) {
  atomicWriteText(root, target, `${JSON.stringify(obj, null, 2)}\n`);
}

const clean = (v) => redact(v ?? '-').replace(/[\t\r\n]+/g, ' ') || '-';

export function formatEvent({ at = new Date(), type, submissionId, slug, detail }) {
  return [at.toISOString(), type, clean(submissionId), clean(slug), clean(detail)].join('\t') + '\n';
}

export function appendEvent(dataDir, event) {
  const target = assertInside(dataDir, join(dataDir, 'events.log'));
  mkdirSync(dataDir, { recursive: true });
  appendFileSync(target, formatEvent(event), { mode: 0o600 });
}

export function defaultState() {
  return { status: 'ok', backfill: { complete: false, cursor: 0 }, pending: [], lastPollAt: null, lastError: null };
}

export function readState(dataDir) {
  const p = join(dataDir, 'state.json');
  if (!existsSync(p)) return defaultState();
  const saved = JSON.parse(readFileSync(p, 'utf8'));
  return { ...defaultState(), ...saved, backfill: { ...defaultState().backfill, ...saved.backfill } };
}

export function writeState(dataDir, state) {
  atomicWriteJson(dataDir, join(dataDir, 'state.json'), state);
}

const EXT = { python: 'py', python3: 'py', java: 'java', cpp: 'cpp', c: 'c', javascript: 'js', typescript: 'ts', golang: 'go', kotlin: 'kt', rust: 'rs' };

export function submissionSeen(dataDir, id) {
  return existsSync(join(dataDir, 'submissions', `${id}.json`));
}

// Code file first, JSON last: "seen" means both exist.
export function saveSubmission(dataDir, sub) {
  if (sub.code) {
    atomicWriteText(dataDir, join(dataDir, 'submissions', `${sub.id}.${EXT[sub.lang] ?? 'txt'}`), sub.code);
  }
  atomicWriteJson(dataDir, join(dataDir, 'submissions', `${sub.id}.json`), sub);
}

export function problemExists(dataDir, slug) {
  return existsSync(join(dataDir, 'problems', `${slug}.json`));
}

export function saveProblem(dataDir, meta) {
  atomicWriteJson(dataDir, join(dataDir, 'problems', `${meta.titleSlug}.json`), meta);
}

export function saveRawError(dataDir, raw) {
  const stamp = `${new Date().toISOString().replace(/[:.]/g, '-')}-${Math.random().toString(36).slice(2, 6)}`;
  const text = typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2);
  atomicWriteText(dataDir, join(dataDir, 'errors', `${stamp}.json`), `${redact(text)}\n`);
  return stamp;
}

export function readJsonDir(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
}
