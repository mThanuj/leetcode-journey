#!/usr/bin/env node
// tools/sync/baseline.mjs
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultPaths } from './config.mjs';
import { readJsonDir } from './store.mjs';

export function buildBaseline(dataDir) {
  const subs = readJsonDir(join(dataDir, 'submissions'));
  const problems = new Map(readJsonDir(join(dataDir, 'problems')).map((p) => [p.titleSlug, p]));
  const verdicts = {};
  const solved = new Set();
  let accepted = 0;
  for (const s of subs) {
    verdicts[s.statusDisplay] = (verdicts[s.statusDisplay] ?? 0) + 1;
    if (s.statusDisplay === 'Accepted') {
      accepted += 1;
      solved.add(s.titleSlug);
    }
  }
  const byDifficulty = {};
  const byTopic = {};
  for (const slug of solved) {
    const p = problems.get(slug);
    if (!p) continue;
    byDifficulty[p.difficulty] = (byDifficulty[p.difficulty] ?? 0) + 1;
    const topic = p.topicTags?.[0]?.slug ?? 'untagged';
    byTopic[topic] = (byTopic[topic] ?? 0) + 1;
  }
  return {
    submissions: subs.length,
    accepted,
    acceptance: subs.length ? accepted / subs.length : 0,
    solvedProblems: solved.size,
    byDifficulty,
    byTopic,
    verdicts,
  };
}

export function renderBaseline(report) {
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  const table = (obj) =>
    Object.entries(obj)
      .sort((x, y) => y[1] - x[1])
      .map(([k, v]) => `| ${k} | ${v} |`)
      .join('\n');
  return [
    '# Baseline',
    '',
    `Submissions: ${report.submissions}  Accepted: ${report.accepted}  Acceptance: ${pct(report.acceptance)}  Solved problems: ${report.solvedProblems}`,
    '',
    '## Solved by difficulty',
    '| difficulty | count |',
    '| --- | --- |',
    table(report.byDifficulty),
    '',
    '## Solved by topic (first tag)',
    '| topic | count |',
    '| --- | --- |',
    table(report.byTopic),
    '',
    '## Verdicts',
    '| verdict | count |',
    '| --- | --- |',
    table(report.verdicts),
    '',
  ].join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { journeyRoot } = defaultPaths();
  process.stdout.write(renderBaseline(buildBaseline(join(journeyRoot, 'data'))));
}
