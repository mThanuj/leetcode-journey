#!/usr/bin/env node
// tools/sync/brain/build-brain.mjs
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultPaths } from '../config.mjs';
import { atomicWriteJson, atomicWriteText, readJsonDir } from '../store.mjs';
import { buildGraph, parsePrerequisites } from './graph.mjs';
import { patternBody, renderPatternNote } from './patterns.mjs';

const PREREQ_TEMPLATE =
  '# Pattern prerequisites\n\nHand-maintained. Claude drafts edges, you approve them. Format: `- <prerequisite> -> <pattern>`.\n\n';

export function buildBrain({
  journeyRoot,
  dataDir = join(journeyRoot, 'data'),
  brainDir = join(journeyRoot, 'brain'),
  topicsPath = join(journeyRoot, 'tools', 'topics.json'),
}) {
  const problems = readJsonDir(join(dataDir, 'problems'));
  const topics = existsSync(topicsPath) ? JSON.parse(readFileSync(topicsPath, 'utf8')) : {};
  const prereqPath = join(brainDir, 'prerequisites.md');
  if (!existsSync(prereqPath)) atomicWriteText(brainDir, prereqPath, PREREQ_TEMPLATE);
  const prerequisites = parsePrerequisites(readFileSync(prereqPath, 'utf8'));
  const graph = buildGraph({ problems, prerequisites, topics });
  atomicWriteJson(brainDir, join(brainDir, 'graph.json'), graph);

  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const tagged = new Map();
  const prereqsFor = new Map();
  const unlocksFor = new Map();
  const push = (m, k, v) => {
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(v);
  };
  for (const e of graph.edges) {
    if (e.kind === 'tag') push(tagged, e.to, byId.get(e.from));
    if (e.kind === 'prerequisite') {
      push(prereqsFor, e.to, e.from.slice('pattern:'.length));
      push(unlocksFor, e.from, e.to.slice('pattern:'.length));
    }
  }
  for (const node of graph.nodes.filter((n) => n.type === 'pattern')) {
    const name = node.id.slice('pattern:'.length);
    const body = patternBody({
      problems: tagged.get(node.id) ?? [],
      prereqs: prereqsFor.get(node.id) ?? [],
      unlocks: unlocksFor.get(node.id) ?? [],
    });
    const file = join(brainDir, 'patterns', `${name}.md`);
    const existing = existsSync(file) ? readFileSync(file, 'utf8') : null;
    atomicWriteText(brainDir, file, renderPatternNote({ existing, pattern: name, generatedBody: body }));
  }
  return { graph };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { journeyRoot } = defaultPaths();
  buildBrain({ journeyRoot });
  console.log('brain built: brain/graph.json and brain/patterns/*.md');
}
