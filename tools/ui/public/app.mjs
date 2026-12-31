import { focusMain } from './focus.mjs';
import { attachGraph, createGraphState, prepareGraph, resumeGraph } from './graph-view.mjs';
import { nextAction } from './live.mjs';
import { pageTitle, renderPage } from './page.mjs';
import { statusSummary } from './render.mjs';
import { pickAttempt } from './render-problems.mjs';
import { parseRoute, routeKey } from './route.mjs';

const root = document.getElementById('app');
const announcer = document.getElementById('status-announce');
const state = { overview: null, problems: null, detail: null, selected: null, previous: null, brain: null, graph: null };
const graphState = createGraphState();
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let route = parseRoute(location.hash) ?? { view: 'progress' };
let live = false;
let settled = false; // stays false until the stream has opened or failed once, so the first paint is not announced twice
let announced = '';
let boot = null; // the server process id from the first hello; a different one later means the server restarted

function announce() {
  if (!settled) return;
  const { overview } = state;
  const text = overview ? statusSummary(overview.status, overview.alerts, live).announce : 'could not reach the server';
  if (text === announced) return;
  announced = text;
  announcer.textContent = text;
}

function draw() {
  state.graph = route.view === 'brain' ? prepareGraph(graphState, state.brain, { reduceMotion: reducedMotion() }) : null;
  root.innerHTML = renderPage(state, route, { live });
  if (route.view === 'brain') resumeGraph(graphState, root);
  document.title = pageTitle(route, state);
  announce();
}

// A 404 still carries a JSON reason the page can show; any other failure is "no data".
async function getJson(url) {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    const body = await res.json();
    return res.ok || res.status === 404 ? body : null;
  } catch {
    return null;
  }
}

// Fetches what the current route needs and draws it. Returns false when the user moved on meanwhile.
async function load() {
  const wanted = route;
  state.overview = await getJson('/api/overview');
  if (wanted.view === 'problems') state.problems = await getJson('/api/problems');
  if (wanted.view === 'problem') {
    state.detail = await getJson(`/api/problems/${wanted.slug}`);
    const pick = state.detail?.ok ? pickAttempt(state.detail.attempts, wanted.attempt) : null;
    state.selected = pick ? await getJson(`/api/submissions/${pick.attempt.id}`) : null;
    state.previous = pick?.previous ? await getJson(`/api/submissions/${pick.previous.id}`) : null;
  }
  if (wanted.view === 'brain') state.brain = await getJson('/api/brain');
  if (wanted !== route) return false;
  draw();
  return true;
}

function connect() {
  const source = new EventSource('/api/stream');
  source.onopen = () => {
    live = true;
    settled = true;
    load();
  };
  source.onmessage = (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return; // ignore a malformed message
    }
    const next = nextAction(message, boot);
    boot = next.boot;
    if (next.action === 'reload') location.reload();
    else if (next.action === 'load') load();
  };
  source.onerror = () => {
    live = false;
    settled = true;
    draw();
  };
}

window.addEventListener('hashchange', async () => {
  const next = parseRoute(location.hash);
  if (next === null || JSON.stringify(next) === JSON.stringify(route)) return;
  const viewChanged = routeKey(next) !== routeKey(route);
  route = next;
  if ((await load()) && viewChanged) focusMain();
});

// The skip link moves focus itself, so the hash (and with it the current view) is left alone.
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a.skip-link');
  if (!link) return;
  event.preventDefault();
  document.getElementById('main')?.focus();
});

// Left and right arrows step through attempts, except while a scrollable code region has focus.
document.addEventListener('keydown', (event) => {
  if (route.view !== 'problem' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  if (event.target.closest?.('.code-region, .table-wrap')) return;
  const link = document.querySelector(event.key === 'ArrowLeft' ? 'a[rel="prev"]' : 'a[rel="next"]');
  if (!link) return;
  event.preventDefault();
  location.hash = link.getAttribute('href');
});

window.addEventListener('focus', load);
attachGraph(graphState, root);
load();
connect();
