# Brain graph, Obsidian style: design

Status: approved in chat on 2026-12-31 (look: follows the page theme; wheel zooms); spec awaiting the user's review.
Supersedes the Brain tab graph described in `2026-12-31-folder-ui-design.md` ("An SVG graph of problems and patterns").
Everything else in that spec (read-only, localhost only, zero dependencies, no build step, live updates) still holds.

## Goal

Replace the layered boxes-and-rows graph on the Brain tab with a graph that looks and behaves like Obsidian's graph
view, so exploring the second brain feels like exploring a knowledge graph instead of reading an org chart.

## What stays and what goes

- Stays: `/api/brain`, `lib/brain.mjs`, `graphModel()` in `render-brain.mjs`, approved edges versus `- draft:` edges,
  the pattern list, the prerequisites list, the pattern note, and all routes (`#/brain`, `#/brain/<pattern>`).
- Goes: `public/graph-layout.mjs` and `test/graph-layout.test.mjs` (the layered layout), and the box-and-row SVG in
  `renderGraph`.

## Behaviour

- Layout: force-directed. Links pull their ends together, dots push each other apart, a weak pull to the centre keeps
  disconnected parts in frame, and dots do not overlap.
- Dots: patterns are larger filled dots with bold labels; problems are smaller dots. Size grows with the number of links
  (degree). A solved problem is a filled dot and its label starts with `✔`; the glyph carries the meaning, not colour.
  An unsolved problem would be a hollow ring (no such node exists today: only synced problems become nodes).
- Labels sit beside the dot at a fixed pixel size, whatever the zoom. A problem shows `✔ 2848` and, while it is
  hovered or has focus, `✔ 2848 Points That Intersect With Cars` as visible text. This replaces the hover tooltip that
  was removed on 2026-12-31 to pass the `label-content-name-mismatch` rule.
- Links: thin and muted. Tag links (problem to pattern) are plain lines. Approved prerequisites are solid with a small
  arrow at the end; drafts are dashed (same meaning as before).
- Spotlight: hovering a dot, or giving it keyboard focus, keeps it and its neighbours at full strength and dims every
  other dot, label and link. Leaving or blurring restores everything. The selected pattern always keeps a ring and
  `aria-current="true"`.
- Drag a dot: it follows the pointer; on release it joins the layout again and the graph settles (a gentle reheat).
  A press that moves less than 4 px is a click and follows the link.
- Pan: drag the background. Zoom: wheel or trackpad pinch, around the pointer, from 0.4x to 4x (plain wheel zooms, as in
  Obsidian). Zoom changes the spacing between dots, not the size of text or dots.
- Buttons for everything the pointer can do without a drag: "Zoom in", "Zoom out", "Reset view" (44 px high, visible
  text). A dot that takes keyboard focus while off screen is panned into view.
- Settling: the graph animates to rest on load and after a change. With `prefers-reduced-motion: reduce` it is settled
  before the first paint and nothing animates.
- Live updates: when `brain/` changes, a new node starts near the dots it links to, existing dots keep their places,
  and the layout reheats briefly. Pan, zoom, dragged positions and the hover state survive every redraw. A route change
  inside the Brain tab (choosing another pattern) keeps positions and zoom too.

## Parts

All under `tools/ui/public/` unless noted. Pure modules import in Node and in the browser, like the rest of `public/`.

| Module | Kind | Responsibility |
| --- | --- | --- |
| `graph-math.mjs` | pure | `radiusOf(type, degree)`, `degrees(model)`, `neighbours(model, id)`, `clampZoom(k)`, `zoomAt(view, factor, cx, cy)`, `panIntoView(view, point, size, margin)`, `fitView(points, size)`, `toScreen(view, p)`, `toWorld(view, p)`, `linksOf(model)`, `edgeEnds(a, b, ra, rb)` (where a link starts and ends so it stops at the dots' edges) |
| `force-layout.mjs` | pure | `createLayout(model, { previous, seed })` returns `{ positions, step(), settle(maxTicks), pin(id, x, y), release(id), reheat(alpha), isSettled() }`. Deterministic: seeded generator, nodes processed in sorted-id order |
| `render-brain.mjs` | pure strings | `renderGraph(model, selected, solved, graph)` where `graph = { positions, view, size }` is optional; without it the renderer settles a throwaway layout so tests and first paint work. `renderBrainView` and `renderBrainPage` take the same optional `graph` and pass it down; `page.mjs` passes `state.graph` |
| `graph-view.mjs` | DOM | `createGraphState`, `signatureOf`, `prepareGraph(state, brain, { reduceMotion })` (pure, runs in Node), then `attachGraph(state, root)` and `resumeGraph(state, root)` (DOM): the animation loop, and pointer, wheel, focus and button handling through delegation on `#app` |
| `app.mjs` | DOM | calls `prepareGraph(state)` before `draw()` and `resumeGraph()` after it |

Layout details (fixed so the plan has no open numbers): link rest length 70 (tag) and 110 (prerequisite), spring
strength 0.08; repulsion proportional to 1/d², ignored beyond 240; centring pull 0.02; collision radius = sum of the two
dot radii + 6; velocity damping 0.6; alpha starts at 1 and is multiplied by 0.9772 each tick (about 300 ticks to rest), and the
layout counts as settled under 0.001; `reheat(a)` raises alpha to at least `a`. The animation loop runs 3 ticks per
animation frame (about 1.7 s from a cold start). Dot radius: pattern `7 + 2.5 * sqrt(degree)`, problem `5 + 1.5 * sqrt(degree)`.
Initial positions: a seeded spiral in sorted-id order; a node whose neighbours already have positions starts at their
centroid plus a small seeded jitter. Self links and links to unknown nodes are ignored. The graph model's signature
(sorted node ids, tag pairs, prerequisite pairs with draft flag) decides whether a new layout is built, and
`previous` positions are carried over by node id.

View model: the view is `{ k, tx, ty }`; a world point `(x, y)` is drawn at `(k*x + tx, k*y + ty)` pixels. Nodes and links are
positioned from that, not scaled by a group transform, which is why text and dots keep their pixel size. The SVG's
`viewBox` equals its measured size in pixels (`graph.size`), refreshed by a `ResizeObserver` (900 by 560 until the first measurement), so one world
unit at `k = 1` is one pixel.

Markup per node (an `<a>` inside the SVG): `data-id`, `data-near` (space-separated neighbour ids), `href`,
`aria-label` containing the drawn text (a problem reads `✔ 2848 Points That Intersect With Cars, solved`, so the name contains both the short and the full label), `aria-current="true"` for the selected pattern, a transparent hit circle of
radius 22 (a 44 px target), the dot, and the label. The label holds the short text and, for problems, a second span
`label-full` that is hidden (`display: none`) until hover or focus. There is no `<title>` child. Links carry
`data-a` and `data-b`.

## Accessibility (carried over, plus what is new)

- Every dot is a real link in the tab order, with a name that contains the text drawn on it. The pattern list and the
  prerequisites list stay as the accessible equivalent, so nothing is only reachable by pointer.
- The spotlight also runs on keyboard focus, never on hover alone.
- Zoom and pan have buttons; dragging a dot is a convenience, since every dot already opens by click or Enter.
- Text colours use the existing tokens, so the 7:1 checks keep covering them. The graph text is at least 12 px.
- Dimmed dots and labels are a transient state during hover or focus; resting state is what the scanner measures.
- `prefers-reduced-motion: reduce` turns off the settling animation and all transitions.
- The wheel handler only acts over the graph; scrolling elsewhere is untouched.

## Testing

Written before the code, run here with `node --test` (no sockets needed):

- `force-layout.test.mjs`: same input gives the same positions; every position is finite; after settling no two dots
  overlap; linked dots are nearer on average than unlinked ones; two disconnected groups stay within a bounded
  distance of the centre; adding a node keeps every existing dot within 60 units of where it was and puts the new dot
  near its neighbours; empty and single-node graphs; self links, unknown ends and cycles are ignored or terminate;
  `pin` holds a position, `release` lets it go; 300 nodes settle within a generous time budget.
- `graph-math.test.mjs`: `zoomAt` keeps the world point under the pointer fixed, clamps to 0.4 to 4, and is reversible
  within rounding; `panIntoView` leaves a visible point alone and moves a hidden one inside the margin; `fitView`
  frames all points; `neighbours` and `degrees` count tag, approved and draft links, and nothing else.
- `render-brain.test.mjs` (updated): dots are links with names that contain their drawn text; solved problems draw
  `✔`; hit circles have radius 22; `data-near` matches the model; drafts are dashed and approved edges solid with an
  arrow; the selected pattern has `aria-current`; no `<title>` child; the three buttons exist with visible text; the
  full-title span exists only inside `label-full`; escaping of names and titles; the empty and error states.
- `graph-view.test.mjs` (pure part): `signatureOf` ignores order and notices a new node, link or draft flag; `prepareGraph` returns positions for every node, keeps the same layout across redraws, starts a new layout from the old positions when a problem is added, and keeps fitting the view until the user has moved it.
- `graph-view-dom.test.mjs`: the interaction layer against a small fake DOM and fake animation frames (no browser): the spotlight on pointer and on focus, click versus drag (a dragged dot follows the pointer and its click is swallowed), background pan, wheel and pinch zoom around the pointer, the three buttons, `dragstart` blocked, the animation running to rest, and a settled layout scheduling nothing. Five deliberate breakages of the code were each caught.
- `a11y.test.mjs` (extended): graph font sizes at least 12 px; tool buttons at least 44 px high; a
  `prefers-reduced-motion` block exists; the dimming rules exist for `.has-focus`.

Run in the browser through the interactive devx-a11y server (hover, click, drag, key press) against the user's running
server, which already serves `public/` changes live:

- hover a dot: neighbours stay full strength, others dim (screenshot); hover off restores.
- drag a dot: its position changes and the others re-settle (screenshot before and after).
- click "Zoom in" twice, then "Reset view" (screenshots); drag the background to pan.
- a live update (a `brain/` change) keeps zoom and positions.
- `scan_page` on `#/brain` and `#/brain/array`; keyboard audit (every dot reachable, focus visible, no trap).

Not drivable in a real browser by any available tool, so left to the user to try by hand: wheel and trackpad-pinch zoom,
and `prefers-reduced-motion`. The wheel handler is covered by the fake-DOM tests, and reduced motion by the CSS test and
the pure `settle` test.

## Limits and risks

- Pre-existing and out of scope: every live redraw replaces the page HTML, so keyboard focus on any element, including a graph dot, is lost when a redraw happens. The page does this on all tabs today.
- Repulsion is O(n squared) per tick. That is fine to a few hundred nodes; beyond that the plan would add a spatial
  grid. The 300-node test pins the current budget.
- A plain wheel over the graph zooms instead of scrolling the page (as Obsidian does). Scrolling works with the
  pointer anywhere else.
- Positions live in memory only. A full page reload starts a fresh settle; saving layouts is out of scope.

## Out of scope

Saving layouts across reloads, search and filters, fading labels by zoom level, node colour groups, a local
(one-hop) graph mode, touch gestures beyond the trackpad pinch, and a spatial index for very large graphs.

## Files

- Create: `public/graph-math.mjs`, `public/force-layout.mjs`, `public/graph-view.mjs`, and their tests
  `test/graph-math.test.mjs`, `test/force-layout.test.mjs`, `test/graph-view.test.mjs`, `test/graph-view-dom.test.mjs`.
- Modify: `public/render-brain.mjs`, `public/app.mjs`, `public/page.mjs` (pass `state.graph` through),
  `public/styles.css` (replace the `.graph` rules), `test/render-brain.test.mjs`, `test/a11y.test.mjs`, and
  (a fix to two flaky file-watcher timing tests found while building this) `test/stream.test.mjs`, `test/server-reload.test.mjs`.
- Delete: `public/graph-layout.mjs`, `test/graph-layout.test.mjs`.
- Docs: the Folder UI bullet in `CLAUDE.md`, a note in `2026-12-31-folder-ui-design.md` pointing here, a `JOURNEY.md`
  entry, and the project memory note about the Obsidian-style graph (mark the rework done).
- No server or `lib/` change, so no server restart is needed; the page reloads itself through hot reload.
