import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderTabs } from '../public/render.mjs';
import { graphModel, renderBrainPage, renderBrainView } from '../public/render-brain.mjs';

const STATUS_OK = { ok: true, status: 'ok', backfillComplete: true, lastPollAt: 'x', lastPollAgeSec: 31, lastErrorKind: null, pending: 0 };
const OVERVIEW = {
  generatedAt: '2026-12-31T12:00:00.000Z',
  today: '2026-12-31',
  status: STATUS_OK,
  alerts: { ok: true, alerts: [] },
  progress: { ok: true, progress: { topics: [], reviewQueue: [] } },
  journey: { ok: true, entries: [] },
  recent: { ok: true, items: [] },
};

const brain = {
  graph: {
    ok: true,
    nodes: [
      { id: 'pattern:array', type: 'pattern', name: 'array' },
      { id: 'pattern:hash-table', type: 'pattern', name: 'hash-table' },
      { id: 'problem:two-sum', type: 'problem', titleSlug: 'two-sum', title: 'Two Sum', frontendId: '1', difficulty: 'Easy', topic: 'arrays' },
      { id: 'problem:min-ops', type: 'problem', titleSlug: 'min-ops', title: 'Min <b>Ops</b>', frontendId: '3942', difficulty: 'Medium', topic: 'arrays' },
    ],
    edges: [
      { from: 'problem:two-sum', to: 'pattern:array', kind: 'tag' },
      { from: 'problem:two-sum', to: 'pattern:hash-table', kind: 'tag' },
      { from: 'problem:min-ops', to: 'pattern:array', kind: 'tag' },
    ],
  },
  patterns: {
    ok: true,
    skipped: 0,
    items: [
      { name: 'array', text: '# array\n\n<!-- GENERATED:START -->\n## Problems (generated)\n- [[arrays/easy/0001-two-sum/NOTES]] (Easy)\n<!-- GENERATED:END -->\n\n## Hand-written notes\n' },
      { name: 'hash-table', text: '# hash-table\n' },
    ],
  },
  prerequisites: { ok: true, approved: [{ from: 'array', to: 'hash-table' }], drafts: [{ from: 'hash-table', to: 'two-pointers' }] },
  solved: ['two-sum'],
};

test('graphModel adds a node for a draft endpoint that graph.json does not know yet', () => {
  const model = graphModel(brain);
  assert.ok(model.nodes.some((n) => n.id === 'pattern:two-pointers' && n.synthetic === true));
  assert.deepEqual(model.prerequisites, [
    { from: 'pattern:array', to: 'pattern:hash-table', draft: false },
    { from: 'pattern:hash-table', to: 'pattern:two-pointers', draft: true },
  ]);
  assert.equal(model.tags.length, 3);
});

test('a draft that repeats an approved edge is not drawn twice', () => {
  const dup = { ...brain, prerequisites: { ok: true, approved: [{ from: 'a', to: 'b' }], drafts: [{ from: 'a', to: 'b' }] } };
  assert.equal(graphModel(dup).prerequisites.length, 1);
});

test('the graph is a labelled group of links: patterns to their notes, problems to their pages', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.match(html, /<svg class="graph" viewBox="0 0 \d+ \d+" role="group" aria-label="Graph of problems and patterns">/);
  assert.match(html, /<a class="node node-pattern" href="#\/brain\/array"/);
  assert.match(html, /<a class="node node-pattern" href="#\/brain\/hash-table"/);
  assert.match(html, /<a class="node node-problem" href="#\/problems\/two-sum"/);
  assert.match(html, /aria-label="array pattern, 2 problems"/);
  assert.match(html, /aria-label="✔ 1 Two Sum, solved"/);
  assert.match(html, /aria-label="3942 Min &lt;b&gt;Ops&lt;\/b&gt;, not solved"/);
  assert.match(html, /<tspan class="label-short">✔ 1<\/tspan>/);
  assert.match(html, /<tspan class="label-short">3942<\/tspan>/);
});

test('approved and drafted prerequisites are drawn differently, and each tag is a plain line', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.equal(html.split('class="edge edge-prereq"').length - 1, 1);
  assert.equal(html.split('class="edge edge-draft"').length - 1, 1);
  assert.equal(html.split('class="edge edge-tag"').length - 1, 3);
  assert.equal(html.split('<marker').length - 1, 1);
  assert.match(html, /Dashed arrow: drafted prerequisite, awaiting your approval/);
});

test('an approved edge is drawn solid and a drafted edge dashed, whichever one is the only edge', () => {
  const only = (approved, drafts) => renderBrainView({ brain: { ...brain, prerequisites: { ok: true, approved, drafts } }, selected: null });
  const solid = only([{ from: 'array', to: 'hash-table' }], []);
  assert.equal(solid.split('edge-prereq').length - 1, 1);
  assert.equal(solid.split('edge-draft').length - 1, 0);
  const dashed = only([], [{ from: 'array', to: 'hash-table' }]);
  assert.equal(dashed.split('edge-draft').length - 1, 1);
  assert.equal(dashed.split('edge-prereq').length - 1, 0);
});

test('the selected pattern is marked current in the graph and the list', () => {
  const html = renderBrainView({ brain, selected: 'array' });
  assert.equal(html.split('aria-current="true"').length - 1, 2);
});

test('the pattern list counts problems and links each pattern', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.match(html, /<li><a href="#\/brain\/array">array<\/a> <span class="muted">\(2 problems\)<\/span><\/li>/);
  assert.match(html, /<li><a href="#\/brain\/hash-table">hash-table<\/a> <span class="muted">\(1 problem\)<\/span><\/li>/);
});

test('the prerequisites list labels approved edges and says drafts await approval', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.match(html, /<li><a href="#\/brain\/array">array<\/a> → <a href="#\/brain\/hash-table">hash-table<\/a> <span class="muted">approved<\/span><\/li>/);
  assert.match(html, /<span class="flag">drafted, awaiting your approval<\/span> <a href="#\/brain\/hash-table">hash-table<\/a> → <a href="#\/brain\/two-pointers">two-pointers<\/a>/);
});

test('with no edges the prerequisites panel explains how they get there', () => {
  const none = { ...brain, prerequisites: { ok: true, approved: [], drafts: [] } };
  assert.match(renderBrainView({ brain: none, selected: null }), /No prerequisite edges yet\. Claude drafts them and you approve each one in chat\./);
});

test('a pattern note is rendered as markdown, without the generated-block comments', () => {
  const html = renderBrainView({ brain, selected: 'array' });
  assert.match(html, /<h3 id="h-note">Pattern note: array<\/h3>/);
  assert.match(html, /<a href="#\/problems\/two-sum">0001-two-sum<\/a> \(Easy\)/);
  assert.doesNotMatch(html, /GENERATED/);
});

test('with no pattern selected the note panel says how to pick one; an unknown pattern says it has no note', () => {
  assert.match(renderBrainView({ brain, selected: null }), /Choose a pattern in the graph or the list to read its note\./);
  assert.match(renderBrainView({ brain, selected: 'two-pointers' }), /No note file for this pattern yet\./);
});

test('an unreadable part shows its own reason and the other parts still render', () => {
  const html = renderBrainView({ brain: { ...brain, graph: { ok: false, reason: 'file not found' } }, selected: null });
  assert.match(html, /Couldn't read graph\.json: file not found/);
  assert.match(html, /<h3 id="h-prereqs">Prerequisites<\/h3>/);
  const noNotes = renderBrainView({ brain: { ...brain, patterns: { ok: false, reason: 'file not found' } }, selected: 'array' });
  assert.match(noNotes, /Couldn't read the pattern notes: file not found/);
  assert.match(renderBrainView({ brain: null, selected: null }), /Couldn't read the brain: no data/);
});

test('names, titles and notes from files are escaped', () => {
  const evil = '<script>alert(1)</script>';
  const bad = {
    ...brain,
    patterns: { ok: true, skipped: 0, items: [{ name: 'array', text: `${evil}\n\n- ${evil}\n\n\`\`\`\n${evil}\n\`\`\`` }] },
  };
  const html = renderBrainView({ brain: bad, selected: 'array' });
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /\sstyle=|\son[a-z]+=/i);
});

test('headings go h2 for the graph, then h3 for each other panel', () => {
  const levels = [...renderBrainView({ brain, selected: 'array' }).matchAll(/<h([1-6])[ >]/g)].map((m) => Number(m[1]));
  assert.deepEqual(levels.slice(0, 4), [2, 3, 3, 3]);
});

test('the Brain page sits in the frame with the Brain tab current', () => {
  const html = renderBrainPage({ overview: OVERVIEW, brain, selected: null, live: true });
  assert.equal(html.split('<main').length - 1, 1);
  assert.match(html, /<a href="#\/brain" aria-current="page">Brain<\/a>/);
  assert.match(renderTabs('brain'), /<a href="#\/brain" aria-current="page">Brain<\/a>/);
});

test('each node names itself with the text drawn on it, at rest and while its full title shows (label-content-name-mismatch)', () => {
  const html = renderBrainView({ brain, selected: null });
  const problems = [...html.matchAll(/<a class="node node-problem" href="[^"]*" aria-label="([^"]*)"[^>]*>[^]*?<tspan class="label-short">([^<]*)<\/tspan><tspan class="label-full">([^<]*)<\/tspan>/g)];
  assert.equal(problems.length, 2);
  for (const [, label, short, full] of problems) {
    assert.ok(label.includes(short), `"${short}" is not in "${label}"`);
    assert.ok(label.includes(short + full), `"${short + full}" is not in "${label}"`);
  }
  const patterns = [...html.matchAll(/<a class="node node-pattern" href="[^"]*" aria-label="([^"]*)"[^>]*>[^]*?<text class="label"[^>]*>([^<]*)<\/text>/g)];
  assert.equal(patterns.length, 3); // array, hash-table, and two-pointers from the draft
  for (const [, label, drawn] of patterns) assert.ok(label.includes(drawn), `"${drawn}" is not in "${label}"`);
});

test('problem nodes carry no <title> child, so their visible text is only the number they draw', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.doesNotMatch(html, /<a class="node node-problem"[^>]*>(?:(?!<\/a>)[^])*<title>/);
});

test('every node has a 44 px hit area, and a dot that grows with its links', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.equal(html.split('<circle class="hit" r="22"/>').length - 1, 5); // 3 patterns (one from a draft) and 2 problems
  const radius = (id) => Number(html.match(new RegExp(`data-id="${id}" data-r="([0-9.]+)"`))[1]);
  assert.ok(radius('pattern:array') > radius('problem:min-ops'));
  assert.ok(radius('pattern:array') > radius('pattern:hash-table') - 0.001);
  assert.ok(radius('problem:two-sum') > radius('problem:min-ops'));
});

test('each node lists the ids of its neighbours for the hover spotlight', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.match(html, /data-id="problem:two-sum" data-r="[0-9.]+" data-near="pattern:array pattern:hash-table"/);
  assert.match(html, /data-id="problem:min-ops" data-r="[0-9.]+" data-near="pattern:array"/);
});

test('links name their two ends, and only prerequisite links carry an arrow', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.equal(html.split('<line class="edge ').length - 1, 5);
  assert.match(html, /<line class="edge edge-tag" data-a="problem:two-sum" data-b="pattern:array"/);
  assert.equal(html.split('marker-end="url(#arrow)"').length - 1, 2);
  assert.doesNotMatch(html, /edge-tag"[^>]*marker-end/);
});

test('positions and the view come from the graph state the page passes in', () => {
  const positions = new Map([['pattern:array', { x: 100, y: 50 }]]);
  const graph = { positions, view: { k: 2, tx: 10, ty: 20 }, size: { w: 640, h: 400 } };
  const html = renderBrainView({ brain, selected: null, graph });
  assert.match(html, /<svg class="graph" viewBox="0 0 640 400"/);
  assert.match(html, /data-id="pattern:array"[^>]*transform="translate\(210\.0 120\.0\)"/);
  assert.doesNotMatch(html, /data-id="pattern:hash-table"/);
});

test('without a graph state the same graph always renders the same markup', () => {
  assert.equal(renderBrainView({ brain, selected: null }), renderBrainView({ brain, selected: null }));
});

test('the zoom and pan controls are real buttons with visible text, in a labelled group', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.match(html, /<div class="graph-tools" role="group" aria-label="Graph view">/);
  for (const [action, text] of [['zoom-in', 'Zoom in'], ['zoom-out', 'Zoom out'], ['reset', 'Reset view']]) {
    assert.match(html, new RegExp(`<button type="button" data-graph="${action}">${text}</button>`));
  }
});

test('the full problem title is visible text only inside the hover and focus label, never a title child', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.equal(html.split('class="label-full"').length - 1, 2);
  assert.match(html, /<tspan class="label-full"> Two Sum<\/tspan>/);
  assert.doesNotMatch(html, /<title>/);
});

test('a graph with no nodes says how problems get there instead of drawing an empty canvas', () => {
  const empty = { ...brain, graph: { ok: true, nodes: [], edges: [] }, prerequisites: { ok: true, approved: [], drafts: [] } };
  const html = renderBrainView({ brain: empty, selected: null });
  assert.match(html, /No problems synced yet\. Solve one on leetcode\.com and it appears here\./);
  assert.doesNotMatch(html, /<svg/);
});
