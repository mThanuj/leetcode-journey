import { watch } from 'node:fs';
import { sep } from 'node:path';

// Which part of the page a changed file affects. Everything else (.git, tools, error dumps) is ignored.
export function areaFor(rel) {
  const p = rel.split(sep).join('/');
  if (p === 'data/state.json' || p === 'data/events.log') return 'status';
  if (p.startsWith('data/submissions/')) return 'submissions';
  if (p.startsWith('data/problems/')) return 'problems';
  if (p === 'progress.json' || p === 'skill-map.md') return 'progress';
  if (p === 'JOURNEY.md') return 'journey';
  if (p.startsWith('brain/')) return 'brain';
  if (p.endsWith('/NOTES.md')) return 'problems';
  return null;
}

export function createStream({ journeyRoot, heartbeatMs = 30_000, debounceMs = 150 }) {
  const clients = new Set();
  const timers = new Map();

  const broadcast = (chunk) => {
    for (const res of clients) {
      try {
        res.write(chunk);
      } catch {
        clients.delete(res);
      }
    }
  };

  function emit(area) {
    clearTimeout(timers.get(area));
    timers.set(
      area,
      setTimeout(() => {
        timers.delete(area);
        broadcast(`data: ${JSON.stringify({ type: 'changed', area })}\n\n`);
      }, debounceMs),
    );
  }

  let watcher = null;
  try {
    watcher = watch(journeyRoot, { recursive: true }, (_event, filename) => {
      if (!filename) return;
      const area = areaFor(String(filename));
      if (area) emit(area);
    });
    watcher.on('error', () => {
      // keep serving; the page re-fetches when it reconnects or regains focus
    });
  } catch {
    // recursive watching unsupported: the heartbeat and the page's re-fetch on focus still work
  }

  const heartbeat = setInterval(() => broadcast(': ping\n\n'), heartbeatMs);
  heartbeat.unref();

  return {
    emit,
    add(res) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
        'X-Content-Type-Options': 'nosniff',
      });
      res.write('retry: 3000\n\ndata: {"type":"hello"}\n\n');
      clients.add(res);
      res.on('close', () => clients.delete(res));
    },
    close() {
      clearInterval(heartbeat);
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      watcher?.close();
      for (const res of clients) res.end();
      clients.clear();
    },
  };
}
