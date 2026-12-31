import { renderOverview, statusSummary } from './render.mjs';

const root = document.getElementById('app');
const announcer = document.getElementById('status-announce');
let overview = null;
let live = false;
let settled = false; // stays false until the stream has opened or failed once, so the first paint is not announced twice
let announced = '';

function announce() {
  if (!settled) return;
  const text = overview ? statusSummary(overview.status, overview.alerts, live).announce : 'could not reach the server';
  if (text === announced) return;
  announced = text;
  announcer.textContent = text;
}

function draw() {
  root.innerHTML = renderOverview(overview, { live });
  announce();
}

async function load() {
  try {
    const res = await fetch('/api/overview', { cache: 'no-store' });
    overview = res.ok ? await res.json() : null;
  } catch {
    overview = null;
  }
  draw();
}

function connect() {
  const source = new EventSource('/api/stream');
  source.onopen = () => {
    live = true;
    settled = true;
    load();
  };
  source.onmessage = (event) => {
    try {
      if (JSON.parse(event.data).type === 'changed') load();
    } catch {
      // ignore a malformed message
    }
  };
  source.onerror = () => {
    live = false;
    settled = true;
    draw();
  };
}

window.addEventListener('focus', load);
load();
connect();
