import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '../../client.mjs';
import { finalDetailBody } from './fake-leetcode.mjs';

export const COOKIES = { LEETCODE_SESSION: 'good-session', CSRFTOKEN: 'csrf-test' };
export const noThrottle = async () => {};
export const noSleep = async () => {};

export const tmpData = () => join(mkdtempSync(join(tmpdir(), 'lcj-')), 'data');

export function listItem(id, titleSlug = 'two-sum') {
  return { id: String(id), titleSlug, statusDisplay: 'Accepted', timestamp: '1767225600' };
}

// GraphQL submissionDetails bodies. Final has a numeric statusCode.
// A null statusCode is only a guess at a pending body. The live in-flight body (numeric 16) is in inflight.test.mjs.
export const finalDetail = (id) => finalDetailBody(id);
export const PENDING_DETAIL = { statusCode: null, code: null };

export const QUESTION = {
  questionFrontendId: '1',
  title: 'Two Sum',
  titleSlug: 'two-sum',
  difficulty: 'Easy',
  topicTags: [
    { name: 'Array', slug: 'array' },
    { name: 'Hash Table', slug: 'hash-table' },
  ],
  similarQuestions: '[]',
};

// Newest first: ids n, n-1, ..., 1
export function makeSubmissions(n) {
  return Array.from({ length: n }, (_, i) => listItem(n - i));
}

export function makeDetails(n) {
  const details = {};
  for (let i = 1; i <= n; i += 1) details[String(i)] = [finalDetail(i)];
  return details;
}

export function readAll(dir) {
  let out = '';
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    out += entry.isDirectory() ? readAll(p) : readFileSync(p, 'utf8');
  }
  return out;
}

export function countJson(dir) {
  try {
    return readdirSync(dir).filter((f) => f.endsWith('.json')).length;
  } catch {
    return 0;
  }
}

export const clientFor = (fake, cookies = COOKIES) => createClient({ baseUrl: fake.url, cookies, throttle: noThrottle });
