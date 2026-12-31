import { degrees, linksOf, radiusOf } from './graph-math.mjs';

const TAG_LENGTH = 130;
const PREREQ_LENGTH = 170;
const SPRING = 0.08;
const REPEL = 9000;
const REPEL_RANGE = 500;
const REPEL_MIN = 10; // closer than this the push stops growing, so two dots that start almost on top of each other are not flung apart
const CENTER = 0.01;
const GAP = 6;
const COLLIDE = 0.7;
const DAMPING = 0.6;
const KEEP = 0.9772; // alpha is multiplied by this every tick: about 300 ticks from 1 down to ALPHA_MIN
const ALPHA_MIN = 0.001;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A force layout of the graph model { nodes, tags, prerequisites }. Deterministic: nodes are handled in sorted-id
// order and every random choice comes from one seeded generator. `previous` (a Map of id to { x, y }) keeps the
// dots that already had a place where they were, and puts a new dot near the dots it links to.
export function createLayout(model, { previous = null, seed = 1 } = {}) {
  const nodes = [...model.nodes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const n = nodes.length;
  const index = new Map(nodes.map((node, i) => [node.id, i]));
  const deg = degrees(model);
  const radius = nodes.map((node) => radiusOf(node.type, deg.get(node.id)));
  // Sorted, so the order the links arrive in never changes the floating-point sums and the layout is exactly repeatable.
  const links = linksOf(model)
    .map((l) => ({ a: index.get(l.from), b: index.get(l.to), length: l.kind === 'tag' ? TAG_LENGTH : PREREQ_LENGTH }))
    .sort((p, q) => p.a - q.a || p.b - q.b || p.length - q.length);
  const adjacent = nodes.map(() => []);
  for (const { a, b } of links) {
    adjacent[a].push(b);
    adjacent[b].push(a);
  }

  const rand = mulberry32(seed);
  const pos = nodes.map(() => ({ x: 0, y: 0 }));
  const placed = nodes.map(() => false);
  let carried = 0;
  nodes.forEach((node, i) => {
    const p = previous?.get(node.id);
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
      pos[i] = { x: p.x, y: p.y };
      placed[i] = true;
      carried += 1;
    }
  });
  let spiral = 0;
  for (let i = 0; i < n; i += 1) {
    if (placed[i]) continue;
    const near = adjacent[i].filter((j) => placed[j]);
    if (near.length > 0) {
      const cx = near.reduce((sum, j) => sum + pos[j].x, 0) / near.length;
      const cy = near.reduce((sum, j) => sum + pos[j].y, 0) / near.length;
      pos[i] = { x: cx + (rand() - 0.5) * 40, y: cy + (rand() - 0.5) * 40 };
    } else {
      const r = 40 * Math.sqrt(spiral); // the first free dot sits at the origin
      const angle = spiral * 2.399963;
      pos[i] = { x: r * Math.cos(angle), y: r * Math.sin(angle) };
      spiral += 1;
    }
    placed[i] = true;
  }

  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  const pinned = new Map();
  let alpha = carried > 0 ? 0.3 : 1; // a layout that keeps earlier positions starts warm, not hot

  function step() {
    if (alpha < ALPHA_MIN) return false;
    alpha *= KEEP;
    for (const { a, b, length } of links) {
      const dx = pos[b].x - pos[a].x;
      const dy = pos[b].y - pos[a].y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const f = ((d - length) / d) * SPRING * alpha * 0.5;
      vx[a] += dx * f;
      vy[a] += dy * f;
      vx[b] -= dx * f;
      vy[b] -= dy * f;
    }
    for (let i = 0; i < n; i += 1) {
      vx[i] -= pos[i].x * CENTER * alpha;
      vy[i] -= pos[i].y * CENTER * alpha;
      for (let j = i + 1; j < n; j += 1) {
        let dx = pos[j].x - pos[i].x;
        let dy = pos[j].y - pos[i].y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 1e-6) {
          dx = (i - j) * 1e-3;
          dy = 1e-3;
          d2 = dx * dx + dy * dy;
        }
        const d = Math.sqrt(d2);
        if (d2 <= REPEL_RANGE * REPEL_RANGE) {
          const k = (REPEL * alpha) / (Math.max(d2, REPEL_MIN * REPEL_MIN) * d);
          vx[i] -= dx * k;
          vy[i] -= dy * k;
          vx[j] += dx * k;
          vy[j] += dy * k;
        }
        const least = radius[i] + radius[j] + GAP;
        if (d < least) {
          const push = ((least - d) / d) * 0.5 * COLLIDE;
          vx[i] -= dx * push;
          vy[i] -= dy * push;
          vx[j] += dx * push;
          vy[j] += dy * push;
        }
      }
    }
    for (let i = 0; i < n; i += 1) {
      const hold = pinned.get(i);
      if (hold) {
        pos[i].x = hold.x;
        pos[i].y = hold.y;
        vx[i] = 0;
        vy[i] = 0;
      } else {
        vx[i] *= DAMPING;
        vy[i] *= DAMPING;
        pos[i].x += vx[i];
        pos[i].y += vy[i];
      }
    }
    return alpha >= ALPHA_MIN;
  }

  const reheat = (a = 0.3) => {
    alpha = Math.max(alpha, a);
  };

  return {
    positions: new Map(nodes.map((node, i) => [node.id, pos[i]])),
    step,
    settle(maxTicks = 600) {
      for (let tick = 0; tick < maxTicks && step(); tick += 1);
    },
    pin(id, x, y) {
      const i = index.get(id);
      if (i === undefined) return;
      pinned.set(i, { x, y });
      pos[i].x = x;
      pos[i].y = y;
      reheat();
    },
    release(id) {
      const i = index.get(id);
      if (i === undefined) return;
      pinned.delete(i);
      reheat();
    },
    reheat,
    isSettled: () => alpha < ALPHA_MIN,
  };
}
