import { renderOverview } from './render.mjs';

const root = document.getElementById('app');
let overview = null;
let live = false;

function draw() {
  root.innerHTML = renderOverview(overview, { live });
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
    draw();
  };
}

window.addEventListener('focus', load);
load();
connect();
