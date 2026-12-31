export const MIN_ZOOM = 0.4;
export const MAX_ZOOM = 4;

// Dot radius in pixels. Patterns are bigger than problems; both grow with the number of links.
export function radiusOf(type, degree) {
  const d = Math.max(0, degree);
  return type === 'pattern' ? 7 + 2.5 * Math.sqrt(d) : 5 + 1.5 * Math.sqrt(d);
}

// The links that count, as { from, to, kind: 'tag' | 'prerequisite', draft? }: between nodes that exist, never from a node to itself.
export function linksOf(model) {
  const ids = new Set(model.nodes.map((n) => n.id));
  const all = [
    ...model.tags.map((l) => ({ from: l.from, to: l.to, kind: 'tag' })),
    ...model.prerequisites.map((l) => ({ from: l.from, to: l.to, kind: 'prerequisite', draft: l.draft })),
  ];
  return all.filter((l) => l.from !== l.to && ids.has(l.from) && ids.has(l.to));
}

export function degrees(model) {
  const out = new Map(model.nodes.map((n) => [n.id, 0]));
  for (const l of linksOf(model)) {
    out.set(l.from, out.get(l.from) + 1);
    out.set(l.to, out.get(l.to) + 1);
  }
  return out;
}

export function neighbours(model, id) {
  const out = new Set();
  for (const l of linksOf(model)) {
    if (l.from === id) out.add(l.to);
    else if (l.to === id) out.add(l.from);
  }
  return out;
}

export const clampZoom = (k) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));

// A view is { k, tx, ty }: the world point (x, y) is drawn at (k * x + tx, k * y + ty) pixels.
export const toScreen = (view, p) => ({ x: view.k * p.x + view.tx, y: view.k * p.y + view.ty });
export const toWorld = (view, p) => ({ x: (p.x - view.tx) / view.k, y: (p.y - view.ty) / view.k });

// Zooms by `factor` (clamped) and keeps the world point under the screen point (cx, cy) where it was.
export function zoomAt(view, factor, cx, cy) {
  const k = clampZoom(view.k * factor);
  const world = toWorld(view, { x: cx, y: cy });
  return { k, tx: cx - k * world.x, ty: cy - k * world.y };
}

// Moves the view as little as needed so the world point is at least `margin` pixels inside `size`. Returns the same
// view object when the point is already inside.
export function panIntoView(view, point, size, margin = 40) {
  const s = toScreen(view, point);
  const dx = s.x < margin ? margin - s.x : s.x > size.w - margin ? size.w - margin - s.x : 0;
  const dy = s.y < margin ? margin - s.y : s.y > size.h - margin ? size.h - margin - s.y : 0;
  return dx === 0 && dy === 0 ? view : { k: view.k, tx: view.tx + dx, ty: view.ty + dy };
}

// Centres the points in `size`. Zooms out (never in past 1) when they do not fit within `pad` pixels of the edge.
export function fitView(points, size, pad = 60) {
  if (points.length === 0) return { k: 1, tx: size.w / 2, ty: size.h / 2 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = clampZoom(Math.min(1, (size.w - 2 * pad) / Math.max(1, maxX - minX), (size.h - 2 * pad) / Math.max(1, maxY - minY)));
  return { k, tx: size.w / 2 - (k * (minX + maxX)) / 2, ty: size.h / 2 - (k * (minY + maxY)) / 2 };
}

// Where a link is drawn: from the edge of dot `a` to the edge of dot `b` (radii ra and rb, plus `pad` at the b end so an
// arrowhead is not buried). Dots that nearly touch fall back to centre to centre.
export function edgeEnds(a, b, ra, rb, pad = 2) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d <= ra + rb + pad + 1) return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  const ux = dx / d;
  const uy = dy / d;
  return { x1: a.x + ux * ra, y1: a.y + uy * ra, x2: b.x - ux * (rb + pad), y2: b.y - uy * (rb + pad) };
}
