import { join } from 'node:path';
import { readTextFile } from './safe-read.mjs';

const OUTCOME_MAX = 240;

function extractOutcome(lines) {
  const start = lines.findIndex((l) => l.startsWith('**Outcome:**'));
  if (start < 0) return null;
  const parts = [];
  for (let i = start; i < lines.length && lines[i].trim() !== ''; i += 1) parts.push(lines[i].trim());
  const text = parts.join(' ').replace(/^\*\*Outcome:\*\*\s*/, '').replace(/\s+/g, ' ');
  return text.length > OUTCOME_MAX ? `${text.slice(0, OUTCOME_MAX - 3)}...` : text;
}

// JOURNEY.md is chronological with one "## " heading per entry; the UI shows newest first.
export function parseJourney(text) {
  const sections = [];
  let current = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) {
      if (current) sections.push(current);
      current = { heading: line.slice(3).trim(), lines: [] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) sections.push(current);
  return sections
    .map(({ heading, lines }) => ({
      heading,
      date: heading.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? null,
      title: heading.replace(/^\d{4}-\d{2}-\d{2}\s*:?\s*/, ''),
      outcome: extractOutcome(lines),
    }))
    .reverse();
}

export function readJourney(journeyRoot) {
  const r = readTextFile(join(journeyRoot, 'JOURNEY.md'));
  return r.ok ? { ok: true, entries: parseJourney(r.value) } : { ok: false, reason: r.reason };
}
