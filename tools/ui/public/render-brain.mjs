import { layoutGraph } from './graph-layout.mjs';
import { renderMarkdown } from './markdown.mjs';
import { escapeHtml, panelError, renderFrame } from './render.mjs';
import { brainHref, problemHref } from './route.mjs';

const e = escapeHtml;
const PATTERN = { w: 140, h: 34 };
const PROBLEM = { w: 96, h: 30 };
const shorten = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Nodes and edges to draw: graph.json's nodes and tag edges, the approved edges and the drafts from
// prerequisites.md. An edge end that graph.json does not know yet (it is rebuilt only on request) gets a node.
export function graphModel(brain) {
  const graph = brain?.graph?.ok ? brain.graph : { nodes: [], edges: [] };
  const approved = brain?.prerequisites?.ok ? brain.prerequisites.approved : [];
  const drafts = brain?.prerequisites?.ok ? brain.prerequisites.drafts : [];
  const nodes = [...graph.nodes];
  const known = new Set(nodes.map((n) => n.id));
  const ends = [...approved, ...drafts].flatMap((edge) => [edge.from, edge.to]);
  for (const name of ends) {
    const id = `pattern:${name}`;
    if (!known.has(id)) {
      known.add(id);
      nodes.push({ id, type: 'pattern', name, synthetic: true });
    }
  }
  const approvedKeys = new Set(approved.map((a) => `${a.from}>${a.to}`));
  const prerequisites = [
    ...approved.map((a) => ({ from: `pattern:${a.from}`, to: `pattern:${a.to}`, draft: false })),
    ...drafts
      .filter((d) => !approvedKeys.has(`${d.from}>${d.to}`))
      .map((d) => ({ from: `pattern:${d.from}`, to: `pattern:${d.to}`, draft: true })),
  ];
  return { nodes, tags: graph.edges.filter((edge) => edge.kind === 'tag'), prerequisites };
}

function renderGraph(model, selected, solved) {
  const layout = layoutGraph({ nodes: model.nodes, prerequisites: model.prerequisites, tags: model.tags });
  const at = (id) => layout.positions[id];
  const countFor = (id) => model.tags.filter((t) => t.to === id).length;
  const edges = [];
  for (const t of model.tags) {
    const a = at(t.from);
    const b = at(t.to);
    if (a && b) edges.push(`<line class="edge edge-tag" x1="${a.x}" y1="${a.y - PROBLEM.h / 2}" x2="${b.x}" y2="${b.y + PATTERN.h / 2}"/>`);
  }
  for (const p of model.prerequisites) {
    const a = at(p.from);
    const b = at(p.to);
    if (a && b) {
      edges.push(`<line class="edge ${p.draft ? 'edge-draft' : 'edge-prereq'}" x1="${a.x}" y1="${a.y + PATTERN.h / 2}" x2="${b.x}" y2="${b.y - PATTERN.h / 2}" marker-end="url(#arrow)"/>`);
    }
  }
  const nodes = model.nodes.filter((n) => at(n.id)).map((n) => {
    const { x, y } = at(n.id);
    if (n.type === 'pattern') {
      const current = n.name === selected ? ' aria-current="true"' : '';
      const label = `${n.name} pattern, ${plural(countFor(n.id), 'problem')}`;
      return `<a class="node node-pattern" href="${e(brainHref(n.name))}" aria-label="${e(label)}"${current}><rect x="${x - PATTERN.w / 2}" y="${y - PATTERN.h / 2}" width="${PATTERN.w}" height="${PATTERN.h}" rx="8"/><text x="${x}" y="${y}">${e(shorten(n.name, 18))}</text></a>`;
    }
    const done = solved.has(n.titleSlug);
    const drawn = `${done ? '✔ ' : ''}${n.frontendId}`;
    const label = `${drawn}. ${n.title}, ${done ? 'solved' : 'not solved'}`;
    return `<a class="node node-problem" href="${e(problemHref(n.titleSlug))}" aria-label="${e(label)}"><rect x="${x - PROBLEM.w / 2}" y="${y - PROBLEM.h / 2}" width="${PROBLEM.w}" height="${PROBLEM.h}" rx="4"/><text x="${x}" y="${y}">${done ? '✔ ' : ''}${e(n.frontendId)}</text></a>`;
  });
  const defs = '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path class="arrow" d="M0,0 L10,5 L0,10 z"/></marker></defs>';
  return `<svg class="graph" viewBox="0 0 ${layout.width} ${layout.height}" role="group" aria-label="Graph of problems and patterns">${defs}${edges.join('')}${nodes.join('')}</svg>`;
}

const LEGEND = '<p class="muted">✔ marks a solved problem. A plain line joins a problem to its pattern. Solid arrow: approved prerequisite. Dashed arrow: drafted prerequisite, awaiting your approval.</p>';

function renderPatternList(model, selected) {
  const patterns = model.nodes.filter((n) => n.type === 'pattern').sort((a, b) => a.name.localeCompare(b.name));
  if (patterns.length === 0) return '<p class="muted">No patterns yet.</p>';
  const items = patterns.map((n) => {
    const count = model.tags.filter((t) => t.to === n.id).length;
    const current = n.name === selected ? ' aria-current="true"' : '';
    return `<li><a href="${e(brainHref(n.name))}"${current}>${e(n.name)}</a> <span class="muted">(${plural(count, 'problem')})</span></li>`;
  });
  return `<ul class="patterns">${items.join('')}</ul>`;
}

function renderPrerequisites(prerequisites) {
  if (!prerequisites || !prerequisites.ok) return panelError('prerequisites.md', prerequisites?.reason ?? 'no data');
  const link = (name) => `<a href="${e(brainHref(name))}">${e(name)}</a>`;
  const approved = prerequisites.approved.map((p) => `<li>${link(p.from)} → ${link(p.to)} <span class="muted">approved</span></li>`);
  const drafts = prerequisites.drafts.map((p) => `<li><span class="flag">drafted, awaiting your approval</span> ${link(p.from)} → ${link(p.to)}</li>`);
  if (approved.length + drafts.length === 0) {
    return '<p class="muted">No prerequisite edges yet. Claude drafts them and you approve each one in chat.</p>';
  }
  return `<ul class="prereqs">${[...approved, ...drafts].join('')}</ul>`;
}

function renderNote(brain, selected) {
  const open = '<section class="panel wide" aria-labelledby="h-note">';
  if (!selected) {
    return `${open}<h3 id="h-note">Pattern note</h3><p class="muted">Choose a pattern in the graph or the list to read its note.</p></section>`;
  }
  let body;
  if (!brain.patterns || !brain.patterns.ok) body = panelError('the pattern notes', brain.patterns?.reason ?? 'no data');
  else {
    const note = brain.patterns.items.find((p) => p.name === selected);
    body = note ? `<div class="notes">${renderMarkdown(note.text)}</div>` : '<p class="muted">No note file for this pattern yet.</p>';
  }
  return `${open}<h3 id="h-note">Pattern note: ${e(selected)}</h3>${body}</section>`;
}

export function renderBrainView({ brain, selected }) {
  if (!brain) {
    return `<section class="panel wide" aria-labelledby="h-brain"><h2 id="h-brain">Brain</h2>${panelError('the brain', 'no data')}</section>`;
  }
  const model = graphModel(brain);
  const graph = brain.graph?.ok
    ? `${renderGraph(model, selected, new Set(brain.solved ?? []))}${LEGEND}`
    : panelError('graph.json', brain.graph?.reason ?? 'no data');
  return [
    `<section class="panel wide" aria-labelledby="h-brain"><h2 id="h-brain">Brain</h2>${graph}</section>`,
    `<section class="panel" aria-labelledby="h-patterns"><h3 id="h-patterns">Patterns</h3>${renderPatternList(model, selected)}</section>`,
    `<section class="panel" aria-labelledby="h-prereqs"><h3 id="h-prereqs">Prerequisites</h3>${renderPrerequisites(brain.prerequisites)}</section>`,
    renderNote(brain, selected),
  ].join('');
}

export function renderBrainPage({ overview, brain, selected, live }) {
  return renderFrame({ overview, live, view: 'brain', body: renderBrainView({ brain, selected }) });
}
