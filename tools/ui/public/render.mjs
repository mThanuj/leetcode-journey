import { isOverdue, levelWidth, overallPercent, weakest } from './levels.mjs';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

const e = escapeHtml;
export const panelError = (name, reason) => `<p class="panel-error">Couldn't read ${e(name)}: ${e(reason)}</p>`;

export function statusSummary(status, alerts, live) {
  if (!status || !status.ok) {
    const text = `sync status unavailable: ${status?.reason ?? 'no data'}`;
    return { tone: 'bad', symbol: '✖', text, announce: text };
  }
  let tone = status.status === 'ok' ? 'ok' : 'bad';
  const warn = () => {
    if (tone === 'ok') tone = 'warn';
  };
  const age = status.lastPollAgeSec;
  // `parts` is what the strip shows. `calm` is what a screen reader hears: the same facts without the poll age,
  // which changes every few seconds and would otherwise be re-announced on every refresh.
  const parts = [`sync ${status.status}`];
  const calm = [`sync ${status.status}`];
  if (age === null) {
    parts.push('no poll yet');
    calm.push('no poll yet');
    warn();
  } else if (age > 300) {
    parts.push(`last poll ${age} s ago, the poller may be stopped`);
    calm.push('the poller may be stopped');
    warn();
  } else {
    parts.push(`last poll ${age} s ago`);
  }
  parts.push(`${status.pending} pending`);
  calm.push(`${status.pending} pending`);
  if (status.lastErrorKind) {
    parts.push(`last error: ${status.lastErrorKind}`);
    calm.push(`last error: ${status.lastErrorKind}`);
    warn();
  }
  if (alerts && alerts.ok && alerts.alerts.length > 0) {
    calm.push(`${alerts.alerts.length} alert${alerts.alerts.length === 1 ? '' : 's'}`);
    warn();
  }
  if (!live) {
    parts.push('live updates paused');
    calm.push('live updates paused');
    warn();
  }
  const symbol = tone === 'ok' ? '●' : tone === 'warn' ? '▲' : '✖';
  return { tone, symbol, text: parts.join(' · '), announce: calm.join(' · ') };
}

export function renderStatusStrip(overview, live) {
  const s = statusSummary(overview.status, overview.alerts, live);
  const alerts = overview.alerts && overview.alerts.ok ? overview.alerts.alerts : [];
  const list = alerts.length
    ? `<ul class="alerts">${alerts.map((a) => `<li><strong>${e(a.type)}</strong> <time>${e(a.at)}</time> ${e(a.detail)}</li>`).join('')}</ul>`
    : '';
  return `<footer class="strip strip-${s.tone}"><p><span aria-hidden="true">${s.symbol}</span> ${e(s.text)}</p>${list}</footer>`;
}

const SECTIONS = [['h-progress', 'Skill levels'], ['h-review', 'Review queue'], ['h-recent', 'Recent submissions'], ['h-journey', 'Journey']];

function renderSectionNav() {
  const links = SECTIONS.map(([id, name]) => `<li><a href="#${id}">${e(name)}</a></li>`).join('');
  return `<nav aria-label="Sections"><ul>${links}</ul></nav>`;
}

function renderBar(level, target) {
  const w = levelWidth(level);
  const t = levelWidth(target);
  return `<svg class="bar" viewBox="0 0 100 10" role="img" aria-label="level ${Number(level)} of 5, target ${Number(target)}"><rect class="track" width="100" height="10"/><rect class="fill" width="${w}" height="10"/><line class="target" x1="${t}" y1="0" x2="${t}" y2="10"/></svg>`;
}

function renderTopic(topic) {
  const low = weakest(topic.subskills);
  const skills = topic.subskills
    .map((s) => {
      const flag = s === low && s.level < topic.target ? ' <span class="flag">▼ weakest</span>' : '';
      const note = s.note ? ` <span class="muted">${e(s.note)}</span>` : '';
      return `<li class="skill"><span class="name">${e(s.name)}</span>${renderBar(s.level, topic.target)}<span class="level">${Number(s.level)}/5</span>${flag}${note}</li>`;
    })
    .join('');
  const details = (title, items) =>
    items.length ? `<details><summary>${e(title)}</summary><ul>${items.map((x) => `<li>${e(x)}</li>`).join('')}</ul></details>` : '';
  return `<section class="topic"><header><h3>${e(topic.id)}. ${e(topic.title)}</h3><p class="overall">${overallPercent(topic.subskills)}% overall · target ${Number(topic.target)}/5</p></header><ul class="skills">${skills}</ul>${details('Evidence', topic.evidence)}${details('Misconceptions and habits', topic.misconceptions)}</section>`;
}

export function renderProgress(progress) {
  if (!progress || !progress.ok) {
    const fallback = progress && progress.fallbackText
      ? `<details open><summary>skill-map.md (shown as text)</summary><pre>${e(progress.fallbackText)}</pre></details>`
      : '';
    return `${panelError('progress', progress?.reason ?? 'no data')}${fallback}`;
  }
  return progress.progress.topics.map(renderTopic).join('') || '<p class="muted">No topics yet.</p>';
}

export function renderReviewQueue(progress, today) {
  if (!progress || !progress.ok) return panelError('the review queue', progress?.reason ?? 'no data');
  const key = (q) => q.due ?? '9999-99-99';
  const queue = [...progress.progress.reviewQueue].sort((a, b) => key(a).localeCompare(key(b)));
  if (queue.length === 0) return '<p class="muted">Nothing queued.</p>';
  const items = queue.map((q) => {
    const late = isOverdue(q.due, today);
    const when = q.due ? `<time datetime="${e(q.due)}">${e(q.due)}</time>` : '<span class="muted">no date</span>';
    const topic = q.topic ? ` <span class="muted">(${e(q.topic)})</span>` : '';
    return `<li class="${late ? 'overdue' : ''}">${late ? '<span class="flag">⚠ overdue</span> ' : ''}${when} ${e(q.item)}${topic}</li>`;
  });
  return `<ul class="queue">${items.join('')}</ul>`;
}

export function renderTimeline(journey) {
  if (!journey || !journey.ok) return panelError('JOURNEY.md', journey?.reason ?? 'no data');
  if (journey.entries.length === 0) return '<p class="muted">No entries yet.</p>';
  const items = journey.entries.map(
    (en) => `<li><p><time>${e(en.date ?? '')}</time> <strong>${e(en.title)}</strong></p>${en.outcome ? `<p class="muted">${e(en.outcome)}</p>` : ''}</li>`,
  );
  return `<ol class="timeline">${items.join('')}</ol>`;
}

export const symbolFor = (verdict) => (verdict === 'Accepted' ? '✔' : verdict === 'Pending' ? '…' : '✖');

export function renderRecent(recent) {
  if (!recent || !recent.ok) return panelError('the submissions', recent?.reason ?? 'no data');
  if (recent.items.length === 0) return '<p class="muted">No submissions yet.</p>';
  const items = recent.items.map((s) => {
    const tests = s.total ? `${s.passed ?? 0}/${s.total} tests` : '';
    const runtime = s.runtimeDisplay && s.runtimeDisplay !== 'N/A' ? s.runtimeDisplay : '';
    const when = s.at ? `${s.at.slice(0, 16).replace('T', ' ')} UTC` : '';
    const meta = [tests, runtime, when].filter(Boolean).join(' · ');
    return `<li><span class="verdict"><span aria-hidden="true">${symbolFor(s.verdict)}</span> ${e(s.verdict)}</span> <span class="title">${e(s.title)}</span> <span class="muted">${e(meta)}</span></li>`;
  });
  return `<ul class="recent">${items.join('')}</ul>`;
}

const MAIN_OPEN = '<main id="main" tabindex="-1"><h1>LeetCode journey</h1>';
const TABS = [['progress', 'Progress', '#/'], ['problems', 'Problems', '#/problems'], ['brain', 'Brain', '#/brain']];

export function renderTabs(view) {
  const active = view === 'problem' ? 'problems' : view;
  const links = TABS.map(([id, name, href]) => `<li><a href="${href}"${id === active ? ' aria-current="page"' : ''}>${e(name)}</a></li>`).join('');
  return `<nav aria-label="Views"><ul>${links}</ul></nav>`;
}

// The tab bar, `before`, one main landmark around the view's panels, then the status strip as the page footer.
export function renderFrame({ overview, live = true, view, before = '', body }) {
  if (!overview) return `${MAIN_OPEN}<p class="panel-error">Could not reach the server. Is it still running?</p></main>`;
  return [renderTabs(view), before, MAIN_OPEN, body, '</main>', renderStatusStrip(overview, live)].join('');
}

export function renderOverview(overview, { live = true } = {}) {
  const body = overview
    ? [
      `<section class="panel wide" aria-labelledby="h-progress"><h2 id="h-progress">Progress</h2>${renderProgress(overview.progress)}</section>`,
      `<section class="panel" aria-labelledby="h-review"><h2 id="h-review">Review queue</h2>${renderReviewQueue(overview.progress, overview.today)}</section>`,
      `<section class="panel" aria-labelledby="h-recent"><h2 id="h-recent">Recent submissions</h2>${renderRecent(overview.recent)}</section>`,
      `<section class="panel wide" aria-labelledby="h-journey"><h2 id="h-journey">Journey</h2>${renderTimeline(overview.journey)}</section>`,
    ].join('')
    : '';
  return renderFrame({ overview, live, view: 'progress', before: renderSectionNav(), body });
}
