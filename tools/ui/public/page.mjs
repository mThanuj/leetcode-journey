import { renderOverview } from './render.mjs';
import { renderProblemPage, renderProblemsPage } from './render-problems.mjs';

const BASE = 'LeetCode journey';

export function renderPage(state, route, { live = true } = {}) {
  const { overview } = state;
  if (route.view === 'problems') return renderProblemsPage({ overview, problems: state.problems, live });
  if (route.view === 'problem') {
    // Data fetched for another problem is never shown under this route.
    const detail = state.detail?.ok && state.detail.problem.slug !== route.slug ? null : state.detail;
    return renderProblemPage({ overview, detail, wantedId: route.attempt, selected: state.selected, previous: state.previous, live });
  }
  return renderOverview(overview, { live });
}

export function pageTitle(route, state) {
  if (route.view === 'problems') return `Problems · ${BASE}`;
  if (route.view === 'problem') {
    const problem = state.detail?.ok ? state.detail.problem : null;
    return `${problem ? `${problem.number}. ${problem.title}` : 'Problem'} · ${BASE}`;
  }
  return BASE;
}
