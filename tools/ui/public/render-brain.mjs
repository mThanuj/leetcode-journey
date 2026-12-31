import { createLayout } from './force-layout.mjs';
import { degrees, edgeEnds, fitView, neighbours, radiusOf, toScreen } from './graph-math.mjs';
import { renderMarkdown } from './markdown.mjs';
import { escapeHtml, panelError, renderFrame } from './render.mjs';
import { brainHref, problemHref } from './route.mjs';

const e = escapeHtml;
export const DEFAULT_SIZE = { w: 900, h: 560 };
const HIT_RADIUS = 22; // a 44 px target around every dot
const LABEL_GAP = 6;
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

// The graph to draw: the caller's live state { positions, view, size }, or (tests, first paint) a throwaway layout settled here.
function resolveGraph(model, graph) {
  if (graph?.positions && graph.view && graph.size) return graph;
  const layout = createLayout(model);
  layout.settle();
  const size = graph?.size ?? DEFAULT_SIZE;
  return { positions: layout.positions, view: fitView([...layout.positions.values()], size), size };
}

const px = (n) => n.toFixed(1);

function renderGraph(model, selected, solved, graph) {
  const { positions, view, size } = resolveGraph(model, graph);
  const deg = degrees(model);
  const radii = new Map(model.nodes.map((n) => [n.id, radiusOf(n.type, deg.get(n.id) ?? 0)]));
  const at = (id) => (positions.has(id) ? toScreen(view, positions.get(id)) : null);
  const countFor = (id) => model.tags.filter((t) => t.to === id).length;

  const line = (cls, from, to, arrow) => {
    const a = at(from);
    const b = at(to);
    if (!a || !b) return '';
    const ends = arrow ? edgeEnds(a, b, radii.get(from), radii.get(to)) : { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    const marker = arrow ? ' marker-end="url(#arrow)"' : '';
    return `<line class="${cls}" data-a="${e(from)}" data-b="${e(to)}" x1="${px(ends.x1)}" y1="${px(ends.y1)}" x2="${px(ends.x2)}" y2="${px(ends.y2)}"${marker}/>`;
  };
  const edges = [
    ...model.tags.map((t) => line('edge edge-tag', t.from, t.to, false)),
    ...model.prerequisites.map((p) => line(`edge ${p.draft ? 'edge-draft' : 'edge-prereq'}`, p.from, p.to, true)),
  ];

  const nodes = model.nodes.filter((n) => at(n.id)).map((n) => {
    const p = at(n.id);
    const r = radii.get(n.id);
    const near = [...neighbours(model, n.id)].join(' ');
    const common = `data-id="${e(n.id)}" data-r="${r.toFixed(2)}" data-near="${e(near)}" transform="translate(${px(p.x)} ${px(p.y)})"`;
    const shapes = `<circle class="hit" r="${HIT_RADIUS}"/><circle class="dot" r="${r.toFixed(2)}"/>`;
    const labelX = (r + LABEL_GAP).toFixed(2);
    if (n.type === 'pattern') {
      const current = n.name === selected ? ' aria-current="true"' : '';
      const label = `${n.name} pattern, ${plural(countFor(n.id), 'problem')}`;
      return `<a class="node node-pattern" href="${e(brainHref(n.name))}" aria-label="${e(label)}"${current} ${common}>${shapes}<text class="label" x="${labelX}" y="0">${e(n.name)}</text></a>`;
    }
    const done = solved.has(n.titleSlug);
    const drawn = `${done ? '✔ ' : ''}${n.frontendId}`;
    const label = `${drawn} ${n.title}, ${done ? 'solved' : 'not solved'}`;
    return `<a class="node node-problem" href="${e(problemHref(n.titleSlug))}" aria-label="${e(label)}" data-solved="${done}" ${common}>${shapes}<text class="label" x="${labelX}" y="0"><tspan class="label-short">${e(drawn)}</tspan><tspan class="label-full"> ${e(n.title)}</tspan></text></a>`;
  });

  const defs = '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path class="arrow" d="M0,0 L10,5 L0,10 z"/></marker></defs>';
  const tools = '<div class="graph-tools" role="group" aria-label="Graph view"><button type="button" data-graph="zoom-in">Zoom in</button><button type="button" data-graph="zoom-out">Zoom out</button><button type="button" data-graph="reset">Reset view</button></div>';
  const svg = `<svg class="graph" viewBox="0 0 ${size.w} ${size.h}" role="group" aria-label="Graph of problems and patterns">${defs}${edges.join('')}${nodes.join('')}</svg>`;
  return `<div class="graph-wrap">${tools}${svg}</div>`;
}

const LEGEND = '<p class="muted">✔ marks a solved problem; a bigger dot has more links. A plain line joins a problem to its pattern. Solid arrow: approved prerequisite. Dashed arrow: drafted prerequisite, awaiting your approval. Drag a dot to move it, drag the background to pan, and scroll or pinch over the graph to zoom.</p>';
const EMPTY = '<p class="muted">No problems synced yet. Solve one on leetcode.com and it appears here.</p>';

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

export function renderBrainView({ brain, selected, graph = null }) {
  if (!brain) {
    return `<section class="panel wide" aria-labelledby="h-brain"><h2 id="h-brain">Brain</h2>${panelError('the brain', 'no data')}</section>`;
  }
  const model = graphModel(brain);
  const drawn = !brain.graph?.ok
    ? panelError('graph.json', brain.graph?.reason ?? 'no data')
    : model.nodes.length === 0
      ? EMPTY
      : `${renderGraph(model, selected, new Set(brain.solved ?? []), graph)}${LEGEND}`;
  return [
    `<section class="panel wide" aria-labelledby="h-brain"><h2 id="h-brain">Brain</h2>${drawn}</section>`,
    `<section class="panel" aria-labelledby="h-patterns"><h3 id="h-patterns">Patterns</h3>${renderPatternList(model, selected)}</section>`,
    `<section class="panel" aria-labelledby="h-prereqs"><h3 id="h-prereqs">Prerequisites</h3>${renderPrerequisites(brain.prerequisites)}</section>`,
    renderNote(brain, selected),
  ].join('');
}

export function renderBrainPage({ overview, brain, selected, live, graph = null }) {
  return renderFrame({ overview, live, view: 'brain', body: renderBrainView({ brain, selected, graph }) });
}
