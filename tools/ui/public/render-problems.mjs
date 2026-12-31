import { diffLines, splitLines } from './diff.mjs';
import { renderMarkdown } from './markdown.mjs';
import { escapeHtml, panelError, renderFrame, symbolFor } from './render.mjs';
import { problemHref } from './route.mjs';

const e = escapeHtml;
const when = (iso) => (iso ? `${iso.slice(0, 16).replace('T', ' ')} UTC` : '');
const BACK = '<p><a href="#/problems">← All problems</a></p>';
const GUTTER = { same: ' ', add: '+', del: '-' };

export function renderProblemsTable(problems) {
  if (!problems || !problems.ok) return panelError('the problems', problems?.reason ?? 'no data');
  if (problems.items.length === 0) return '<p class="muted">No problems synced yet.</p>';
  const rows = problems.items.map((p) => {
    const status = p.solved ? '<span aria-hidden="true">✔</span> Solved' : '<span aria-hidden="true">–</span> Not solved';
    const last = p.lastAt ? `${e(p.lastVerdict)} <span class="muted">${e(when(p.lastAt))}</span>` : '<span class="muted">none</span>';
    return `<tr><td>${e(p.number)}</td><td><a href="${e(problemHref(p.slug))}">${e(p.title)}</a></td><td>${e(p.difficulty ?? '')}</td><td>${e(p.tags.join(', '))}</td><td>${Number(p.attempts)}</td><td>${status}</td><td>${last}</td></tr>`;
  });
  const heads = ['#', 'Problem', 'Difficulty', 'Tags', 'Attempts', 'Status', 'Last attempt'].map((h) => `<th scope="col">${h}</th>`).join('');
  return `<div class="table-wrap" role="region" aria-label="Problems table" tabindex="0"><table><caption class="sr-only">Problems and your attempts</caption><thead><tr>${heads}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

// The attempt to show: the wanted id when it exists, otherwise the newest.
export function pickAttempt(attempts, wantedId) {
  if (!Array.isArray(attempts) || attempts.length === 0) return null;
  const found = attempts.findIndex((a) => a.id === wantedId);
  const index = found >= 0 ? found : attempts.length - 1;
  return { index, attempt: attempts[index], previous: attempts[index - 1] ?? null, next: attempts[index + 1] ?? null };
}

export function codeRows(code, previousCode) {
  if (typeof previousCode !== 'string') return splitLines(code).map((text) => ({ type: 'same', text }));
  return diffLines(previousCode, code);
}

function renderPassBar(passed, total) {
  if (!total) return '';
  const done = Math.min(Math.max(Number(passed ?? 0), 0), total);
  const width = Math.round((done / total) * 100);
  return `<svg class="bar passbar" viewBox="0 0 100 10" role="img" aria-label="${done} of ${Number(total)} tests passed"><rect class="track" width="100" height="10"/><rect class="fill" width="${width}" height="10"/></svg>`;
}

function renderStrip(slug, attempts, selectedIndex) {
  const items = attempts.map((a, i) => {
    const current = i === selectedIndex ? ' aria-current="true"' : '';
    const tests = a.total ? `${a.passed ?? 0}/${a.total} tests` : '';
    const runtime = a.runtimeDisplay && a.runtimeDisplay !== 'N/A' ? a.runtimeDisplay : '';
    const meta = [tests, runtime, when(a.at)].filter(Boolean).join(' · ');
    return `<li><a href="${e(problemHref(slug, a.id))}"${current}><span class="attempt-no">Attempt ${i + 1}</span> <span class="verdict"><span aria-hidden="true">${symbolFor(a.verdict)}</span> ${e(a.verdict)}</span> ${renderPassBar(a.passed, a.total)} <span class="muted">${e(meta)}</span></a></li>`;
  });
  return `<ol class="attempts">${items.join('')}</ol>`;
}

function renderFailure(failure) {
  if (!failure) return '';
  const row = (label, value) => (value === null ? '' : `<div><dt>${label}</dt><dd><pre>${e(value)}</pre></dd></div>`);
  return `<dl class="failure">${row('Error', failure.error)}${row('Input', failure.input)}${row('Your output', failure.actual)}${row('Expected output', failure.expected)}</dl>`;
}

function renderCode(submission, previous, number) {
  const rows = codeRows(submission.code, previous?.code);
  const lines = rows.map((r) => `<span class="line line-${r.type}"><span class="gutter">${GUTTER[r.type]}</span>${e(r.text)}</span>`);
  const label = previous ? `Code for attempt ${number}, changes since attempt ${number - 1}` : `Code for attempt ${number}`;
  const legend = previous ? '<p class="muted">Lines marked + were added and lines marked - were removed since the previous attempt.</p>' : '';
  return `${legend}<div class="code-region" role="region" aria-label="${label}" tabindex="0"><pre class="code">${lines.join('')}</pre></div>`;
}

function renderAttempts(slug, attempts, wantedId, selected, previous) {
  if (attempts.length === 0) {
    return '<section class="panel wide" aria-labelledby="h-attempts"><h3 id="h-attempts">Attempts</h3><p class="muted">No submissions synced for this problem yet.</p></section>';
  }
  const pick = pickAttempt(attempts, wantedId);
  const a = pick.attempt;
  const links = [
    pick.previous ? `<a rel="prev" href="${e(problemHref(slug, pick.previous.id))}">← Previous attempt</a>` : '',
    pick.next ? `<a rel="next" href="${e(problemHref(slug, pick.next.id))}">Next attempt →</a>` : '',
  ].filter(Boolean).join(' ');
  const stepper = links ? `<p class="stepper">${links} <span class="muted">(the left and right arrow keys also step)</span></p>` : '';
  const heading = `<h4>Attempt ${pick.index + 1} of ${attempts.length}: <span class="verdict"><span aria-hidden="true">${symbolFor(a.verdict)}</span> ${e(a.verdict)}</span></h4>`;
  let code;
  if (selected?.ok && selected.submission.id === a.id) {
    const before = previous?.ok && pick.previous && previous.submission.id === pick.previous.id ? previous.submission : null;
    code = renderCode(selected.submission, before, pick.index + 1);
  } else {
    code = panelError('the code', selected?.reason ?? 'no data');
  }
  return `<section class="panel wide" aria-labelledby="h-attempts"><h3 id="h-attempts">Attempts</h3>${renderStrip(slug, attempts, pick.index)}${stepper}${heading}${renderFailure(a.failure)}${code}</section>`;
}

function renderNotes(notes) {
  let body;
  if (!notes) body = panelError('the notes', 'no data');
  else if (notes.ok) body = `<div class="notes">${renderMarkdown(notes.text)}</div>`;
  else body = `<p class="muted">${e(notes.reason)}</p>`;
  return `<section class="panel wide" aria-labelledby="h-notes"><h3 id="h-notes">Notes</h3>${body}</section>`;
}

export function renderProblemView({ detail, wantedId, selected, previous }) {
  if (!detail || !detail.ok) {
    return `<section class="panel wide" aria-labelledby="h-problem"><h2 id="h-problem">Problem</h2>${BACK}${panelError('this problem', detail?.reason ?? 'no data')}</section>`;
  }
  const { problem, attempts, notes } = detail;
  const facts = [problem.difficulty, problem.tags.join(', ')].filter(Boolean).join(' · ');
  const head = `<section class="panel wide" aria-labelledby="h-problem">${BACK}<h2 id="h-problem">${e(problem.number)}. ${e(problem.title)}</h2><p class="muted">${e(facts)}${facts ? ' · ' : ''}<a href="${e(problem.link)}">Open on LeetCode</a></p></section>`;
  return head + renderAttempts(problem.slug, attempts, wantedId, selected, previous) + renderNotes(notes);
}

export function renderProblemsPage({ overview, problems, live }) {
  const body = `<section class="panel wide" aria-labelledby="h-problems"><h2 id="h-problems">Problems</h2>${renderProblemsTable(problems)}</section>`;
  return renderFrame({ overview, live, view: 'problems', body });
}

export function renderProblemPage({ overview, detail, wantedId, selected, previous, live }) {
  return renderFrame({ overview, live, view: 'problem', body: renderProblemView({ detail, wantedId, selected, previous }) });
}
