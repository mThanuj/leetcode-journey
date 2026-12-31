export function parsePrerequisites(text) {
  const edges = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*-\s+([a-z0-9-]+)\s+->\s+([a-z0-9-]+)\s*$/);
    if (m) edges.push({ from: m[1], to: m[2] });
  }
  return edges;
}

export function buildGraph({ problems, prerequisites, topics = {} }) {
  const nodes = new Map();
  const edges = [];
  const known = new Set(problems.map((p) => p.titleSlug));
  const addNode = (id, attrs) => {
    if (!nodes.has(id)) nodes.set(id, { id, ...attrs });
  };

  for (const p of problems) {
    const tags = p.topicTags ?? [];
    const pid = `problem:${p.titleSlug}`;
    addNode(pid, {
      type: 'problem',
      titleSlug: p.titleSlug,
      title: p.title,
      frontendId: p.frontendId,
      difficulty: p.difficulty,
      topic: tags[0] ? (topics[tags[0].slug] ?? tags[0].slug) : 'untagged',
    });
    for (const t of tags) {
      addNode(`pattern:${t.slug}`, { type: 'pattern', name: t.slug });
      edges.push({ from: pid, to: `pattern:${t.slug}`, kind: 'tag' });
    }
    for (const s of p.similarQuestions ?? []) {
      if (known.has(s.titleSlug)) edges.push({ from: pid, to: `problem:${s.titleSlug}`, kind: 'similar' });
    }
  }

  for (const e of prerequisites) {
    addNode(`pattern:${e.from}`, { type: 'pattern', name: e.from });
    addNode(`pattern:${e.to}`, { type: 'pattern', name: e.to });
    edges.push({ from: `pattern:${e.from}`, to: `pattern:${e.to}`, kind: 'prerequisite' });
  }

  return { nodes: [...nodes.values()], edges };
}
