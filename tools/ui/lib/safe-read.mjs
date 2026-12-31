import { readFileSync, statSync } from 'node:fs';

export function reasonFor(err) {
  return err.code === 'ENOENT' ? 'file not found' : `cannot read: ${err.code ?? err.message}`;
}

// One more try after a parse failure: the poller writes atomically, but a read can still race a rename.
export function readJsonFile(path) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let text;
    try {
      text = readFileSync(path, 'utf8');
    } catch (err) {
      return { ok: false, reason: reasonFor(err) };
    }
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch {
      // fall through and try once more
    }
  }
  return { ok: false, reason: 'not valid JSON' };
}

export function readTextFile(path) {
  try {
    return { ok: true, value: readFileSync(path, 'utf8') };
  } catch (err) {
    return { ok: false, reason: reasonFor(err) };
  }
}

const cache = new Map();

// Same result object while the file's modification time is unchanged. Callers must not mutate it.
export function readJsonCached(path) {
  let mtimeMs;
  try {
    mtimeMs = statSync(path).mtimeMs;
  } catch (err) {
    cache.delete(path);
    return { ok: false, reason: reasonFor(err) };
  }
  const hit = cache.get(path);
  if (hit && hit.mtimeMs === mtimeMs) return hit.result;
  const result = readJsonFile(path);
  if (result.ok) cache.set(path, { mtimeMs, result });
  return result;
}
