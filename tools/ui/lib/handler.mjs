import { readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { assertInside } from '../../sync/store.mjs';
import { readBrain } from './brain.mjs';
import { readOverview } from './overview.mjs';
import { readProblem, readProblems, readSubmission } from './problems.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};
const TEXT = 'text/plain; charset=utf-8';
const JSON_TYPE = 'application/json; charset=utf-8';
const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};
const HOSTS = new Set(['localhost', '127.0.0.1']);
const PROBLEM_ROUTE = /^\/api\/problems\/([a-z0-9-]+)$/;
const SUBMISSION_ROUTE = /^\/api\/submissions\/(\d+)$/;

const reply = (status, headers, body) => ({ status, headers: { ...BASE_HEADERS, ...headers }, body });
const text = (status, body) => reply(status, { 'Content-Type': TEXT }, body);
const notFound = () => text(404, 'Not Found');
const json = (status, value) => reply(status, { 'Content-Type': JSON_TYPE }, JSON.stringify(value));

function hostnameOf(host) {
  if (typeof host !== 'string' || host === '') return null;
  return host.split(':')[0].toLowerCase();
}

function serveStatic(publicDir, pathname) {
  let rel;
  try {
    rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
  } catch {
    return text(400, 'Bad Request');
  }
  if (rel.includes('\0')) return text(400, 'Bad Request');
  const type = TYPES[extname(rel).toLowerCase()];
  if (!type) return notFound();
  let file;
  try {
    file = assertInside(publicDir, join(publicDir, rel));
  } catch {
    return notFound();
  }
  try {
    if (!statSync(file).isFile()) return notFound();
    return reply(200, { 'Content-Type': type }, readFileSync(file));
  } catch {
    return notFound();
  }
}

// Routes: /api/overview, /api/problems, /api/problems/<slug>, /api/submissions/<id>, /api/brain, /api/stream and static files.
// Everything else under /api/ is 404. Slugs and ids are matched by pattern here and again by the readers.
export function createHandler({ journeyRoot, publicDir, now = Date.now }) {
  return function handle({ method, url, headers = {} }) {
    if (method !== 'GET' && method !== 'HEAD') return reply(405, { Allow: 'GET, HEAD', 'Content-Type': TEXT }, 'Method Not Allowed');
    if (!HOSTS.has(hostnameOf(headers.host))) return text(421, 'Misdirected Request');
    let pathname;
    try {
      pathname = new URL(url, 'http://localhost').pathname;
    } catch {
      return text(400, 'Bad Request');
    }
    if (pathname === '/api/overview') return reply(200, { 'Content-Type': JSON_TYPE }, JSON.stringify(readOverview(journeyRoot, now())));
    if (pathname === '/api/problems') return json(200, readProblems(journeyRoot));
    const problem = pathname.match(PROBLEM_ROUTE);
    if (problem) {
      const result = readProblem(journeyRoot, problem[1]);
      return json(result.notFound ? 404 : 200, result);
    }
    const submission = pathname.match(SUBMISSION_ROUTE);
    if (submission) {
      const result = readSubmission(journeyRoot, submission[1]);
      return json(result.notFound ? 404 : 200, result);
    }
    if (pathname === '/api/brain') return json(200, readBrain(journeyRoot));
    if (pathname === '/api/stream') return { status: 200, headers: BASE_HEADERS, body: '', stream: true };
    if (pathname.startsWith('/api/')) return reply(404, { 'Content-Type': JSON_TYPE }, JSON.stringify({ error: 'not found' }));
    return serveStatic(publicDir, pathname);
  };
}
