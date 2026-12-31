// Deterministic layered layout. Patterns sit in rows by prerequisite depth; problems sit in one row below,
// ordered by the average position of the patterns they are tagged with.
export function layoutGraph(
  { nodes, prerequisites = [], tags = [] },
  { colGap = 170, rowGap = 110, margin = 70, minWidth = 420 } = {},
) {
  const patterns = nodes.filter((n) => n.type === 'pattern').map((n) => n.id).sort();
  const problems = nodes.filter((n) => n.type === 'problem').map((n) => n.id).sort();

  // Depth = longest prerequisite chain above a pattern. The cap keeps a cycle from running away.
  const level = new Map(patterns.map((id) => [id, 0]));
  for (let pass = 0; pass < patterns.length; pass += 1) {
    let changed = false;
    for (const e of prerequisites) {
      if (!level.has(e.from) || !level.has(e.to) || e.from === e.to) continue;
      const next = level.get(e.from) + 1;
      if (level.get(e.to) < next && next < patterns.length) {
        level.set(e.to, next);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const rows = [];
  for (const id of patterns) {
    const l = level.get(id);
    if (!rows[l]) rows[l] = [];
    rows[l].push(id);
  }
  const filled = rows.filter(Boolean);

  const widest = Math.max(1, problems.length, ...filled.map((r) => r.length));
  const width = Math.max(minWidth, margin * 2 + (widest - 1) * colGap);
  const positions = {};
  const place = (ids, y) => {
    const span = (ids.length - 1) * colGap;
    ids.forEach((id, i) => {
      positions[id] = { x: Math.round(width / 2 - span / 2 + i * colGap), y };
    });
  };
  filled.forEach((ids, row) => place(ids, margin + row * rowGap));

  const mean = (id) => {
    const xs = tags.filter((t) => t.from === id && positions[t.to]).map((t) => positions[t.to].x);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : width / 2;
  };
  const ordered = [...problems].sort((a, b) => mean(a) - mean(b) || a.localeCompare(b));
  if (ordered.length) place(ordered, margin + filled.length * rowGap);

  const rowCount = filled.length + (ordered.length ? 1 : 0);
  return { width, height: margin * 2 + Math.max(0, rowCount - 1) * rowGap, positions };
}
