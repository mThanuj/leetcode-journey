export const GEN_START = '<!-- GENERATED:START -->';
export const GEN_END = '<!-- GENERATED:END -->';

// Only the text between the markers is rewritten. Everything else in the note is left as it was.
export function renderPatternNote({ existing, pattern, generatedBody }) {
  const block = `${GEN_START}\n${generatedBody.trimEnd()}\n${GEN_END}`;
  if (existing == null) return `# ${pattern}\n\n${block}\n\n## Hand-written notes\n\n`;
  const s = existing.indexOf(GEN_START);
  const e = existing.indexOf(GEN_END);
  if (s !== -1 && e > s) return existing.slice(0, s) + block + existing.slice(e + GEN_END.length);
  return `${existing.trimEnd()}\n\n${block}\n`;
}

// problems: [{topic, titleSlug, frontendId, difficulty}]. Links use the journey folder layout.
export function patternBody({ problems, prereqs, unlocks }) {
  const link = (p) =>
    `[[${p.topic}/${p.difficulty.toLowerCase()}/${String(p.frontendId).padStart(4, '0')}-${p.titleSlug}/NOTES]]`;
  const list = (items, fmt) => (items.length ? items.map(fmt).join('\n') : '- none yet');
  return [
    '## Problems (generated)',
    list(problems, (p) => `- ${link(p)} (${p.difficulty})`),
    '',
    '## Prerequisites (generated)',
    list(prereqs, (x) => `- [[${x}]]`),
    '',
    '## Unlocks (generated)',
    list(unlocks, (x) => `- [[${x}]]`),
  ].join('\n');
}
