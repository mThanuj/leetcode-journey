import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const WRITE_NAMES = new Set([
  'writeFile', 'writeFileSync', 'appendFile', 'appendFileSync', 'createWriteStream', 'mkdir', 'mkdirSync',
  'rm', 'rmSync', 'rmdir', 'rmdirSync', 'unlink', 'unlinkSync', 'rename', 'renameSync', 'copyFile',
  'copyFileSync', 'truncate', 'truncateSync', 'symlink', 'symlinkSync', 'chmod', 'chmodSync', 'utimes',
  'utimesSync', 'open', 'openSync',
]);
const STORE_ALLOWED = new Set(['assertInside']);
const FS_MODULES = new Set(['fs', 'node:fs', 'fs/promises', 'node:fs/promises']);
const IMPORT = /import\s+(\*\s+as\s+\w+|\{[^}]*\}|\w+)\s+from\s+'([^']+)'/g;

const namesIn = (braces) =>
  braces.slice(1, -1).split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean);

export function findOffences(text, file) {
  const offences = [];
  for (const [, what, from] of text.matchAll(IMPORT)) {
    if (FS_MODULES.has(from)) {
      if (!what.startsWith('{')) {
        offences.push(`${file}: "${what}" from ${from} (name the imports)`);
        continue;
      }
      for (const name of namesIn(what)) if (WRITE_NAMES.has(name)) offences.push(`${file}: ${name} from ${from}`);
    }
    if (from.endsWith('/store.mjs') && what.startsWith('{')) {
      for (const name of namesIn(what)) if (!STORE_ALLOWED.has(name)) offences.push(`${file}: ${name} from ${from}`);
    }
  }
  return offences;
}

function sources(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'test') out.push(...sources(path));
    } else if (entry.name.endsWith('.mjs')) {
      out.push(path);
    }
  }
  return out;
}

test('the guard flags file-writing imports and store.mjs imports other than assertInside', () => {
  assert.deepEqual(findOffences("import { readFileSync, writeFileSync } from 'node:fs';", 'x'), ['x: writeFileSync from node:fs']);
  assert.deepEqual(findOffences("import * as fs from 'node:fs';", 'x'), ['x: "* as fs" from node:fs (name the imports)']);
  assert.deepEqual(findOffences("import { assertInside, appendEvent } from '../../sync/store.mjs';", 'x'), ['x: appendEvent from ../../sync/store.mjs']);
  assert.deepEqual(findOffences("import { readFileSync, statSync, watch } from 'node:fs';", 'x'), []);
});

test('no module under tools/ui imports a file-writing function', () => {
  const files = sources(ROOT);
  assert.ok(files.length > 0);
  const offences = files.flatMap((file) => findOffences(readFileSync(file, 'utf8'), file));
  assert.deepEqual(offences, []);
});
