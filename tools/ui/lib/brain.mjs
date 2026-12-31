import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parsePrerequisites } from '../../sync/brain/graph.mjs';
import { readJsonCached, readTextFile, reasonFor } from './safe-read.mjs';
import { solvedSlugs } from './problems.mjs';

const NAME = /^[a-z0-9-]+$/;
const DRAFT = /^\s*-\s+draft:\s+([a-z0-9-]+)\s+->\s+([a-z0-9-]+)\s*$/;
const EDGE_KINDS = new Set(['tag', 'similar', 'prerequisite']);

export function parseDrafts(text) {
  const drafts = [];
  for (const line of String(text ?? '').split('\n')) {
    const m = line.match(DRAFT);
    if (m) drafts.push({ from: m[1], to: m[2] });
  }
  return drafts;
}

function cleanGraph(value) {
  const nodes = [];
  const ids = new Set();
  for (const n of Array.isArray(value?.nodes) ? value.nodes : []) {
    if (typeof n?.id !== 'string') continue;
    if (n.type === 'pattern' && NAME.test(String(n.name))) {
      nodes.push({ id: n.id, type: 'pattern', name: n.name });
      ids.add(n.id);
    } else if (n.type === 'problem' && NAME.test(String(n.titleSlug))) {
      nodes.push({
        id: n.id,
        type: 'problem',
        titleSlug: n.titleSlug,
        title: String(n.title ?? n.titleSlug),
        frontendId: String(n.frontendId ?? ''),
        difficulty: n.difficulty ?? null,
        topic: n.topic ?? null,
      });
      ids.add(n.id);
    }
  }
  const edges = [];
  for (const e of Array.isArray(value?.edges) ? value.edges : []) {
    if (EDGE_KINDS.has(e?.kind) && ids.has(e.from) && ids.has(e.to)) edges.push({ from: e.from, to: e.to, kind: e.kind });
  }
  return { nodes, edges };
}

function readPatterns(brainDir) {
  const dir = join(brainDir, 'patterns');
  let names;
  try {
    names = readdirSync(dir).filter((n) => /^[a-z0-9-]+\.md$/.test(n)).sort();
  } catch (err) {
    return { ok: false, reason: reasonFor(err) };
  }
  const items = [];
  let skipped = 0;
  for (const name of names) {
    const r = readTextFile(join(dir, name));
    if (r.ok) items.push({ name: name.slice(0, -3), text: r.value });
    else skipped += 1;
  }
  return { ok: true, skipped, items };
}

// Every part reports { ok, ... } on its own, so one unreadable file only affects its panel.
export function readBrain(journeyRoot) {
  const brainDir = join(journeyRoot, 'brain');
  const graph = readJsonCached(join(brainDir, 'graph.json'));
  const prerequisites = readTextFile(join(brainDir, 'prerequisites.md'));
  return {
    graph: graph.ok ? { ok: true, ...cleanGraph(graph.value) } : { ok: false, reason: graph.reason },
    patterns: readPatterns(brainDir),
    prerequisites: prerequisites.ok
      ? { ok: true, approved: parsePrerequisites(prerequisites.value), drafts: parseDrafts(prerequisites.value) }
      : { ok: false, reason: prerequisites.reason },
    solved: solvedSlugs(journeyRoot),
  };
}
