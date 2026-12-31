import { createLayout } from './force-layout.mjs';
import { edgeEnds, fitView, panIntoView, toScreen, toWorld, zoomAt } from './graph-math.mjs';
import { DEFAULT_SIZE, graphModel } from './render-brain.mjs';

// Keeps the Brain graph alive across redraws. The page replaces #app's HTML on every live update, so everything that
// must survive (positions, zoom, pan, the running layout, what is hovered) lives in one state object made here, and the
// markup is always rendered from it. Nothing at the top level of this module touches the DOM, so Node can import it.

const TICKS_PER_FRAME = 3;
const DRAG_THRESHOLD = 4; // pixels a press must move before it is a drag and not a click
const BUTTON_ZOOM = 1.25;

export function createGraphState() {
  return {
    size: { ...DEFAULT_SIZE },
    view: null,
    touched: false, // true once the user has panned, zoomed or dragged a dot; until then the view keeps fitting the whole graph
    layout: null,
    signature: '',
    // browser-only, filled in by resumeGraph and the event handlers
    svg: null,
    nodes: new Map(),
    edges: [],
    frame: 0,
    drag: null,
    overId: null,
    focusId: null,
    hover: null,
    suppressClick: false,
    observer: null,
  };
}

// Same string for the same graph, whatever order its parts come in. A different string means a node or link appeared,
// disappeared or changed between approved and drafted.
export function signatureOf(model) {
  const nodes = model.nodes.map((n) => n.id).sort().join(',');
  const tags = model.tags.map((t) => `${t.from}>${t.to}`).sort().join(',');
  const prerequisites = model.prerequisites.map((p) => `${p.from}>${p.to}${p.draft ? '?' : ''}`).sort().join(',');
  return `${nodes}|${tags}|${prerequisites}`;
}

// Called before each draw. Returns what the renderer needs ({ positions, view, size }) or null when there is no graph.
// A new graph shape starts a new layout from the old positions, so nothing already on screen jumps.
export function prepareGraph(state, brain, { reduceMotion = false } = {}) {
  if (!brain?.graph?.ok) return null;
  const model = graphModel(brain);
  const signature = signatureOf(model);
  if (!state.layout || signature !== state.signature) {
    const layout = createLayout(model, { previous: state.layout?.positions ?? null });
    if (reduceMotion) layout.settle();
    state.layout = layout;
    state.signature = signature;
  }
  if (!state.view || !state.touched) state.view = fitView([...state.layout.positions.values()], state.size);
  return { positions: state.layout.positions, view: state.view, size: state.size };
}

function paint(state) {
  if (!state.layout || !state.svg) return;
  const { positions } = state.layout;
  for (const [id, node] of state.nodes) {
    const p = positions.get(id);
    if (!p) continue;
    const s = toScreen(state.view, p);
    node.el.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`);
  }
  for (const edge of state.edges) {
    const a = positions.get(edge.a);
    const b = positions.get(edge.b);
    if (!a || !b) continue;
    const from = toScreen(state.view, a);
    const to = toScreen(state.view, b);
    const ends = edge.arrow
      ? edgeEnds(from, to, state.nodes.get(edge.a)?.r ?? 8, state.nodes.get(edge.b)?.r ?? 8)
      : { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
    edge.el.setAttribute('x1', ends.x1.toFixed(1));
    edge.el.setAttribute('y1', ends.y1.toFixed(1));
    edge.el.setAttribute('x2', ends.x2.toFixed(1));
    edge.el.setAttribute('y2', ends.y2.toFixed(1));
  }
}

function fit(state) {
  if (!state.touched && state.layout) state.view = fitView([...state.layout.positions.values()], state.size);
}

function tick(state) {
  state.frame = 0;
  if (!state.svg?.isConnected || !state.layout) return;
  for (let i = 0; i < TICKS_PER_FRAME; i += 1) state.layout.step();
  fit(state);
  paint(state);
  kick(state);
}

// Runs the layout, a few steps per animation frame, until it is at rest.
function kick(state) {
  if (state.frame || !state.svg || !state.layout || state.layout.isSettled()) return;
  state.frame = requestAnimationFrame(() => tick(state));
}

function measure(state) {
  const svg = state.svg;
  if (!svg?.isConnected) return;
  const box = svg.getBoundingClientRect();
  const w = Math.round(box.width);
  const h = Math.round(box.height);
  if (w < 50 || h < 50 || (w === state.size.w && h === state.size.h)) return;
  state.size = { w, h };
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); // one world unit at zoom 1 is one pixel, so text keeps its size
  fit(state);
  paint(state);
}

const nodeIdOf = (target) => target?.closest?.('a.node')?.dataset.id ?? null;

function applyHover(state) {
  const svg = state.svg;
  if (!svg) return;
  const id = state.hover && state.nodes.has(state.hover) ? state.hover : null;
  svg.classList.toggle('has-focus', id !== null);
  const near = new Set(id ? [id, ...(state.nodes.get(id).el.dataset.near ?? '').split(' ').filter(Boolean)] : []);
  for (const [nodeId, node] of state.nodes) node.el.classList.toggle('is-near', near.has(nodeId));
  for (const edge of state.edges) edge.el.classList.toggle('is-near', id !== null && (edge.a === id || edge.b === id));
}

function refreshHover(state) {
  state.hover = state.overId ?? state.focusId;
  applyHover(state);
}

// Called after each draw: finds the new SVG, repaints the spotlight and restarts the layout if it is still moving.
export function resumeGraph(state, root) {
  const svg = root.querySelector('svg.graph');
  state.svg = svg;
  state.nodes = new Map();
  state.edges = [];
  state.observer?.disconnect();
  if (!svg) return;
  for (const el of svg.querySelectorAll('a.node')) state.nodes.set(el.dataset.id, { el, r: Number(el.dataset.r) });
  for (const el of svg.querySelectorAll('line.edge')) {
    state.edges.push({ el, a: el.dataset.a, b: el.dataset.b, arrow: el.classList.contains('edge-prereq') || el.classList.contains('edge-draft') });
  }
  if (typeof ResizeObserver !== 'undefined') {
    state.observer = new ResizeObserver(() => measure(state));
    state.observer.observe(svg);
  }
  applyHover(state);
  kick(state);
}

function act(state, action) {
  if (!state.svg || !state.layout) return;
  if (action === 'reset') {
    state.touched = false;
    fit(state);
  } else {
    const factor = action === 'zoom-in' ? BUTTON_ZOOM : 1 / BUTTON_ZOOM;
    state.view = zoomAt(state.view, factor, state.size.w / 2, state.size.h / 2);
    state.touched = true;
  }
  paint(state);
}

function onPointerDown(state, event) {
  if (event.button !== 0 || !state.svg?.contains(event.target)) return;
  state.drag = { id: nodeIdOf(event.target), pointerId: event.pointerId, x0: event.clientX, y0: event.clientY, view0: { ...state.view }, moved: false };
}

function onPointerMove(state, event) {
  const drag = state.drag;
  if (!drag || event.pointerId !== drag.pointerId || !state.svg) return;
  const dx = event.clientX - drag.x0;
  const dy = event.clientY - drag.y0;
  if (!drag.moved) {
    if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    drag.moved = true;
    state.touched = true;
    state.svg.setPointerCapture?.(event.pointerId);
  }
  if (drag.id) {
    const box = state.svg.getBoundingClientRect();
    const world = toWorld(state.view, { x: event.clientX - box.left, y: event.clientY - box.top });
    state.layout.pin(drag.id, world.x, world.y);
    kick(state);
  } else {
    state.view = { k: drag.view0.k, tx: drag.view0.tx + dx, ty: drag.view0.ty + dy };
    paint(state);
  }
}

function onPointerEnd(state, event) {
  const drag = state.drag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  state.drag = null;
  if (!drag.moved) return;
  if (drag.id) {
    state.layout?.release(drag.id);
    kick(state);
  }
  state.suppressClick = true; // the click that ends a drag must not follow the link under the pointer
  setTimeout(() => {
    state.suppressClick = false;
  }, 50);
}

function onWheel(state, event) {
  if (!state.svg?.contains(event.target) || !state.layout) return;
  event.preventDefault();
  const box = state.svg.getBoundingClientRect();
  const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
  const factor = Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.0015)); // a trackpad pinch arrives as ctrl + wheel with small deltas
  state.view = zoomAt(state.view, factor, event.clientX - box.left, event.clientY - box.top);
  state.touched = true;
  paint(state);
}

function onClick(state, event) {
  if (state.suppressClick && state.svg?.contains(event.target)) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  const button = event.target.closest?.('button[data-graph]');
  if (button) act(state, button.dataset.graph);
}

function onFocusIn(state, event) {
  state.focusId = nodeIdOf(event.target);
  refreshHover(state);
  const p = state.focusId && state.layout?.positions.get(state.focusId);
  if (!p) return;
  const next = panIntoView(state.view, p, state.size, 40); // a dot that takes focus off screen is brought into view
  if (next !== state.view) {
    state.view = next;
    state.touched = true;
    paint(state);
  }
}

// Listeners go on #app itself, which is never replaced, so they survive every redraw.
export function attachGraph(state, root) {
  root.addEventListener('pointerdown', (event) => onPointerDown(state, event));
  root.addEventListener('pointermove', (event) => onPointerMove(state, event));
  root.addEventListener('pointerup', (event) => onPointerEnd(state, event));
  root.addEventListener('pointercancel', (event) => onPointerEnd(state, event));
  root.addEventListener('wheel', (event) => onWheel(state, event), { passive: false });
  root.addEventListener('click', (event) => onClick(state, event), true);
  root.addEventListener('dragstart', (event) => {
    if (event.target.closest?.('svg.graph')) event.preventDefault(); // links are draggable by default and would steal the drag
  });
  root.addEventListener('pointerover', (event) => {
    state.overId = nodeIdOf(event.target);
    refreshHover(state);
  });
  root.addEventListener('pointerleave', () => {
    state.overId = null;
    refreshHover(state);
  });
  root.addEventListener('focusin', (event) => onFocusIn(state, event));
  root.addEventListener('focusout', () => {
    state.focusId = null;
    refreshHover(state);
  });
}
