#!/usr/bin/env node
// tools/sync/write-credentials.mjs
// Usage (user's terminal, after copying the two cookie lines):
//   pbpaste | /opt/homebrew/bin/node /Users/mullaguri.thanuj/leetcode/tools/sync/write-credentials.mjs
import { chmodSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultPaths, parseCredentials } from './config.mjs';

export function writeCredentials(path, text) {
  const cookies = parseCredentials(text); // throws ConfigError; never echoes values
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const body = `LEETCODE_SESSION=${cookies.LEETCODE_SESSION}\nCSRFTOKEN=${cookies.CSRFTOKEN}\n`;
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, body, { mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, path);
}

async function cli() {
  let text = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) text += chunk;
  try {
    writeCredentials(defaultPaths().credentialsPath, text);
    console.log('credentials written (values not shown)');
    return 0;
  } catch (err) {
    console.error(`credentials: ${err.message}`);
    return 2;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  cli().then((code) => {
    process.exitCode = code;
  });
}
