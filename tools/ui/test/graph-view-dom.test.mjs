// The interaction layer of the Brain graph, run against a tiny fake DOM (no browser needed): just enough elements,
// events and animation frames to check what a drag, a click, the wheel, the buttons and the spotlight do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attachGraph, createGraphState, prepareGraph, resumeGraph } from '../public/graph-view.mjs';
import { toWorld } from '../public/graph-math.mjs';

class FakeEl {
  constructor(tag, { classes = [], dataset = {}, parent = null } = {}) {
    this.tag = tag;
    this.classes = new Set(classes);
    this.dataset = dataset;
    this.parent = parent;
    this.children = [];
    this.attrs = {};
    this.isConnected = true;
    this.captured = [];
    this.classList = {
      contains: (name) => this.classes.has(name),
      toggle: (name, force) => {
        const on = force === undefined ? !this.classes.has(name) : force;
        if (on) this.classes.add(name);
        else this.classes.delete(name);
        return on;
      },
    };
    parent?.children.push(this);
  }
  setAttribute(name, value) {
    this.attrs[name] = String(value);
  }
  matches(selector) {
    if (selector === 'a.node') return this.tag === 'a' && this.classes.has('node');
    if (selector === 'svg.graph') return this.tag === 'svg' && this.classes.has('graph');
    if (selector === 'button[data-graph]') return this.tag === 'button' && this.dataset.graph !== undefined;
    return false;
  }
  closest(selector) {
    for (let el = this; el; el = el.parent) if (el.matches(selector)) return el;
    return null;
  }
  contains(other) {
    for (let el = other; el; el = el.parent) if (el === this) return true;
    return false;
  }
  descendants() {
    return this.children.flatMap((c) => [c, ...c.descendants()]);
  }
  querySelectorAll(selector) {
    const [tag, cls] = selector.split('.');
    return this.descendants().filter((el) => el.tag === tag && el.classes.has(cls));
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 900, height: 560 };
  }
  setPointerCapture(id) {
    this.captured.push(id);
  }
}

const brain = {
  graph: {
    ok: true,
    nodes: [
      { id: 'pattern:array', type: 'pattern', name: 'array' },
      { id: 'pattern:hash-table', type: 'pattern', name: 'hash-table' },
      { id: 'problem:two-sum', type: 'problem', titleSlug: 'two-sum', title: 'Two Sum', frontendId: '1', difficulty: 'Easy', topic: 'arrays' },
    ],
    edges: [
      { from: 'problem:two-sum', to: 'pattern:array', kind: 'tag' },
      { from: 'problem:two-sum', to: 'pattern:hash-table', kind: 'tag' },
    ],
  },
  prerequisites: { ok: true, approved: [], drafts: [] },
  solved: ['two-sum'],
};

function setup({ settled = true } = {}) {
  const frames = [];
  globalThis.requestAnimationFrame = (fn) => frames.push(fn);
  const handlers = {};
  const root = {
    handlers,
    addEventListener: (type, fn) => (handlers[type] ??= []).push(fn),
    querySelector: (sel) => root.svg.matches(sel) ? root.svg : null,
  };
  const state = createGraphState();
  prepareGraph(state, brain, { reduceMotion: settled });
  const svg = new FakeEl('svg', { classes: ['graph'] });
  root.svg = svg;
  const near = { 'pattern:array': 'problem:two-sum', 'pattern:hash-table': 'problem:two-sum', 'problem:two-sum': 'pattern:array pattern:hash-table' };
  const nodes = {};
  for (const id of Object.keys(near)) nodes[id] = new FakeEl('a', { classes: ['node'], dataset: { id, r: '8', near: near[id] }, parent: svg });
  const label = new FakeEl('text', { parent: nodes['pattern:array'] });
  const edges = [
    new FakeEl('line', { classes: ['edge', 'edge-tag'], dataset: { a: 'problem:two-sum', b: 'pattern:array' }, parent: svg }),
    new FakeEl('line', { classes: ['edge', 'edge-tag'], dataset: { a: 'problem:two-sum', b: 'pattern:hash-table' }, parent: svg }),
  ];
  const buttons = Object.fromEntries(['zoom-in', 'zoom-out', 'reset'].map((a) => [a, new FakeEl('button', { dataset: { graph: a } })]));
  attachGraph(state, root);
  resumeGraph(state, root);
  const fire = (type, props = {}) => {
    const event = { type, button: 0, pointerId: 1, clientX: 0, clientY: 0, ctrlKey: false, deltaY: 0, deltaMode: 0, prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...props };
    for (const fn of handlers[type] ?? []) fn(event);
    return event;
  };
  const flush = () => {
    for (let guard = 0; guard < 2000 && frames.length > 0; guard += 1) frames.shift()();
  };
  return { state, svg, nodes, label, edges, buttons, fire, flush, frames, root };
}

const screenOf = (state, id) => ({ x: state.view.k * state.layout.positions.get(id).x + state.view.tx, y: state.view.k * state.layout.positions.get(id).y + state.view.ty });

test('hovering a dot keeps it and its neighbours at full strength and dims the rest; leaving restores everything', () => {
  const { svg, nodes, edges, fire } = setup();
  fire('pointerover', { target: nodes['pattern:array'] });
  assert.equal(svg.classes.has('has-focus'), true);
  assert.equal(nodes['pattern:array'].classes.has('is-near'), true);
  assert.equal(nodes['problem:two-sum'].classes.has('is-near'), true);
  assert.equal(nodes['pattern:hash-table'].classes.has('is-near'), false);
  assert.equal(edges[0].classes.has('is-near'), true);
  assert.equal(edges[1].classes.has('is-near'), false);
  fire('pointerleave', {});
  assert.equal(svg.classes.has('has-focus'), false);
  for (const el of [...Object.values(nodes), ...edges]) assert.equal(el.classes.has('is-near'), false);
});

test('moving the pointer onto a label inside the same dot keeps the spotlight; onto the background clears it', () => {
  const { svg, nodes, label, fire } = setup();
  fire('pointerover', { target: nodes['pattern:array'] });
  fire('pointerover', { target: label });
  assert.equal(svg.classes.has('has-focus'), true);
  fire('pointerover', { target: svg });
  assert.equal(svg.classes.has('has-focus'), false);
});

test('keyboard focus runs the same spotlight, blur clears it, and a dot that is off screen is panned into view', () => {
  const { state, svg, nodes, fire } = setup();
  fire('focusin', { target: nodes['problem:two-sum'] });
  assert.equal(svg.classes.has('has-focus'), true);
  assert.equal(nodes['pattern:array'].classes.has('is-near'), true);
  fire('focusout', {});
  assert.equal(svg.classes.has('has-focus'), false);
  state.view = { k: 1, tx: 5000, ty: 0 };
  fire('focusin', { target: nodes['pattern:array'] });
  const s = screenOf(state, 'pattern:array');
  assert.ok(s.x >= 40 - 1e-6 && s.x <= 860 + 1e-6 && s.y >= 40 - 1e-6 && s.y <= 520 + 1e-6, 'the focused dot is still off screen');
  assert.equal(state.touched, true);
});

test('a press that barely moves is a click: the link is followed. A press that moves is a drag: the dot follows the pointer and the click is swallowed', () => {
  const { state, nodes, fire } = setup();
  fire('pointerdown', { target: nodes['pattern:array'], clientX: 100, clientY: 100 });
  fire('pointermove', { target: nodes['pattern:array'], clientX: 102, clientY: 101 });
  fire('pointerup', { target: nodes['pattern:array'], clientX: 102, clientY: 101 });
  const plain = fire('click', { target: nodes['pattern:array'] });
  assert.equal(plain.prevented, false);
  assert.equal(state.touched, false);

  fire('pointerdown', { target: nodes['pattern:array'], clientX: 100, clientY: 100 });
  fire('pointermove', { target: nodes['pattern:array'], clientX: 300, clientY: 250 });
  const want = toWorld(state.view, { x: 300, y: 250 });
  assert.deepEqual({ ...state.layout.positions.get('pattern:array') }, { x: want.x, y: want.y });
  fire('pointerup', { target: nodes['pattern:array'], clientX: 300, clientY: 250 });
  const swallowed = fire('click', { target: nodes['pattern:array'] });
  assert.equal(swallowed.prevented, true);
  assert.equal(swallowed.stopped, true);
  assert.equal(state.touched, true);
  assert.equal(state.layout.isSettled(), false, 'releasing the dot should wake the layout');
});

test('dragging the background pans the view, and it stays where the user put it', () => {
  const { state, svg, fire } = setup();
  const before = { ...state.view };
  fire('pointerdown', { target: svg, clientX: 200, clientY: 200 });
  fire('pointermove', { target: svg, clientX: 230, clientY: 220 });
  assert.deepEqual({ ...state.view }, { k: before.k, tx: before.tx + 30, ty: before.ty + 20 });
  fire('pointerup', { target: svg, clientX: 230, clientY: 220 });
  assert.equal(state.touched, true);
  assert.deepEqual(svg.captured, [1]);
});

test('a press on a button or outside the graph never starts a drag', () => {
  const { state, buttons, fire } = setup();
  fire('pointerdown', { target: buttons['zoom-in'], clientX: 10, clientY: 10 });
  fire('pointermove', { target: buttons['zoom-in'], clientX: 90, clientY: 90 });
  assert.equal(state.touched, false);
  assert.equal(state.drag, null);
});

test('the wheel zooms around the pointer and keeps the page from scrolling; outside the graph it does nothing', () => {
  const { state, svg, buttons, fire } = setup();
  const k0 = state.view.k;
  const before = toWorld(state.view, { x: 300, y: 200 });
  const e = fire('wheel', { target: svg, clientX: 300, clientY: 200, deltaY: -100 });
  assert.equal(e.prevented, true);
  assert.ok(state.view.k > k0, 'scrolling up should zoom in');
  const after = toWorld(state.view, { x: 300, y: 200 });
  assert.ok(Math.abs(before.x - after.x) < 1e-6 && Math.abs(before.y - after.y) < 1e-6);
  const kAfterWheel = state.view.k;
  fire('wheel', { target: svg, clientX: 300, clientY: 200, deltaY: 100 });
  assert.ok(state.view.k < kAfterWheel);
  const outside = fire('wheel', { target: buttons.reset, deltaY: -100 });
  assert.equal(outside.prevented, false);
});

test('a trackpad pinch (ctrl + wheel) zooms more per unit than a plain wheel does', () => {
  const plain = setup();
  const plainStart = plain.state.view.k;
  plain.fire('wheel', { target: plain.svg, clientX: 450, clientY: 280, deltaY: -10 });
  const pinch = setup();
  const pinchStart = pinch.state.view.k;
  pinch.fire('wheel', { target: pinch.svg, clientX: 450, clientY: 280, deltaY: -10, ctrlKey: true });
  assert.ok(plain.state.view.k > plainStart);
  assert.ok(pinch.state.view.k / pinchStart > plain.state.view.k / plainStart);
});

test('Zoom in, Zoom out and Reset view work from the buttons', () => {
  const { state, buttons, fire } = setup();
  const k0 = state.view.k;
  fire('click', { target: buttons['zoom-in'] });
  assert.ok(Math.abs(state.view.k - k0 * 1.25) < 1e-9);
  assert.equal(state.touched, true);
  fire('click', { target: buttons['zoom-out'] });
  assert.ok(Math.abs(state.view.k - k0) < 1e-9);
  fire('pointerdown', { target: state.svg, clientX: 0, clientY: 0 });
  fire('pointermove', { target: state.svg, clientX: 50, clientY: 50 });
  fire('pointerup', { target: state.svg, clientX: 50, clientY: 50 });
  fire('click', { target: buttons.reset });
  assert.equal(state.touched, false);
  assert.ok(Math.abs(state.view.k - k0) < 1e-9);
});

test('links inside the graph cannot be dragged as links by the browser', () => {
  const { nodes, buttons, fire } = setup();
  assert.equal(fire('dragstart', { target: nodes['pattern:array'] }).prevented, true);
  assert.equal(fire('dragstart', { target: buttons.reset }).prevented, false);
});

test('an unsettled layout animates frame by frame, moving the dots and links on screen, and stops when it is at rest', () => {
  const { state, nodes, edges, frames, flush } = setup({ settled: false });
  assert.equal(frames.length, 1, 'the animation should have been scheduled');
  flush();
  assert.equal(state.layout.isSettled(), true);
  assert.equal(frames.length, 0);
  const s = screenOf(state, 'pattern:array');
  assert.equal(nodes['pattern:array'].attrs.transform, `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`);
  assert.ok(Number.isFinite(Number(edges[0].attrs.x1)) && Number.isFinite(Number(edges[0].attrs.y2)));
});

test('a settled layout schedules nothing, and dragging a dot wakes it up', () => {
  const { nodes, frames, fire } = setup();
  assert.equal(frames.length, 0);
  fire('pointerdown', { target: nodes['pattern:array'], clientX: 100, clientY: 100 });
  fire('pointermove', { target: nodes['pattern:array'], clientX: 200, clientY: 200 });
  assert.equal(frames.length, 1);
});
