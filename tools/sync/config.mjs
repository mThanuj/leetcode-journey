import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export class ConfigError extends Error {}

export function defaultPaths(env = process.env, home = homedir()) {
  return {
    credentialsPath: env.LEETCODE_JOURNEY_CREDENTIALS || join(home, '.config', 'leetcode-journey', 'credentials.env'),
    journeyRoot: env.LEETCODE_JOURNEY_ROOT || join(home, 'leetcode-journey'),
    baseUrl: env.LEETCODE_BASE_URL || 'https://leetcode.com',
  };
}

export function parseCredentials(text) {
  const values = {};
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) throw new ConfigError('credentials has a line that is not KEY=VALUE (contents not shown)');
    values[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  const session = values.LEETCODE_SESSION;
  const csrf = values.CSRFTOKEN ?? values.csrftoken;
  if (!session) throw new ConfigError('credentials is missing LEETCODE_SESSION');
  if (!csrf) throw new ConfigError('credentials is missing CSRFTOKEN (or csrftoken)');
  return { LEETCODE_SESSION: session, CSRFTOKEN: csrf };
}

export function readCredentials(path) {
  let st;
  try {
    st = statSync(path);
  } catch {
    throw new ConfigError(`credentials file not found at ${path}`);
  }
  const mode = st.mode & 0o777;
  if (mode !== 0o600) {
    throw new ConfigError(`credentials file must be mode 600 (found ${mode.toString(8)}). Fix: chmod 600 ${path}`);
  }
  return parseCredentials(readFileSync(path, 'utf8'));
}

export function loadConfig(env = process.env, home = homedir()) {
  const paths = defaultPaths(env, home);
  return { ...paths, dataDir: join(paths.journeyRoot, 'data'), cookies: readCredentials(paths.credentialsPath) };
}
