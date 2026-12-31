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
  assert.match(html, /aria-label="✔ 1\. Two Sum, solved"/);
  assert.match(html, /aria-label="3942\. Min &lt;b&gt;Ops&lt;\/b&gt;, not solved"/);
  assert.match(html, />✔ 1<\/text>/);
  assert.match(html, />3942<\/text>/);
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

test('each problem node names itself with the text drawn on it (label-content-name-mismatch)', () => {
  const html = renderBrainView({ brain, selected: null });
  const nodes = [...html.matchAll(/<a class="node node-problem" href="[^"]*" aria-label="([^"]*)">[^]*?<text [^>]*>([^<]*)<\/text><\/a>/g)];
  assert.equal(nodes.length, 2);
  for (const [, label, drawn] of nodes) assert.ok(label.includes(drawn), `"${drawn}" is not in "${label}"`);
});

test('problem nodes carry no <title> child, so their visible text is only the number they draw', () => {
  const html = renderBrainView({ brain, selected: null });
  assert.doesNotMatch(html, /<a class="node node-problem"[^>]*>(?:(?!<\/a>)[^])*<title>/);
});
