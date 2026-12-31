#!/usr/bin/env node
// tools/sync/sync.mjs
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigError, loadConfig } from './config.mjs';
import { createClient, createThrottle } from './client.mjs';
import { redact, registerSecret } from './store.mjs';
import { runBackfill } from './backfill.mjs';
import { runWatch } from './watch.mjs';
import { buildBrain } from './brain/build-brain.mjs';
import { runSmoke } from './smoke.mjs';
import { defaultSleep } from './policy.mjs';

const MODES = ['smoke', 'backfill', 'watch'];

export async function main(argv, env = process.env) {
  const mode = argv[2];
  if (!MODES.includes(mode)) {
    console.error(`usage: sync.mjs ${MODES.join('|')}`);
    return 2;
  }
  let config;
  try {
    config = loadConfig(env);
  } catch (err) {
    if (err instanceof ConfigError) {
      console.error(`config: ${err.message}`);
      return 2;
    }
    throw err;
  }
  Object.values(config.cookies).forEach((v) => registerSecret(v));
  const client = createClient({
    baseUrl: config.baseUrl,
    cookies: config.cookies,
    throttle: createThrottle(Number(env.LEETCODE_MIN_INTERVAL_MS ?? 1000)),
  });
  try {
    if (mode === 'smoke') {
      await runSmoke({ client });
      return 0;
    }
    if (mode === 'backfill') {
      const state = await runBackfill({ client, dataDir: config.dataDir, sleep: defaultSleep });
      return state.backfill.complete ? 0 : 1;
    }
    const outcome = await runWatch({
      client,
      dataDir: config.dataDir,
      sleep: defaultSleep,
      // Keep brain/ current: rebuild it whenever a problem is synced for the first time.
      onNewProblems: () => buildBrain({ journeyRoot: config.journeyRoot, dataDir: config.dataDir }),
    });
    return outcome === 'auth_expired' ? 1 : 0;
  } catch (err) {
    console.error(`error: ${redact(err.message)}`);
    return 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main(process.argv).then((code) => {
    process.exitCode = code;
  });
}
