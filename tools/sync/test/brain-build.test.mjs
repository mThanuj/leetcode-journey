import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GEN_END, GEN_START, renderPatternNote } from '../brain/patterns.mjs';
import { buildBrain } from '../brain/build-brain.mjs';
import { tmpData } from './support/common.mjs';

test('a new pattern note gets a stub with a generated block and a hand-written section', () => {
  const text = renderPatternNote({ existing: null, pattern: 'array', generatedBody: '## Problems (generated)\n- none yet' });
  assert.match(text, /^# array/);
  assert.ok(text.includes(GEN_START) && text.includes(GEN_END));
  assert.match(text, /## Hand-written notes/);
});

test('re-rendering replaces only the generated block; hand-written text is byte-identical', () => {
  const before = `# array\n\nMy own notes, untouched.\n\n${GEN_START}\nold\n${GEN_END}\n\nMore of mine.\n`;
  const after = renderPatternNote({ existing: before, pattern: 'array', generatedBody: 'new' });
  assert.equal(after, `# array\n\nMy own notes, untouched.\n\n${GEN_START}\nnew\n${GEN_END}\n\nMore of mine.\n`);
});

test('an existing note without markers keeps its text and gets a block appended', () => {
  const before = '# array\n\nHand-written only.\n';
  const after = renderPatternNote({ existing: before, pattern: 'array', generatedBody: 'gen' });
  assert.ok(after.startsWith('# array\n\nHand-written only.'));
  assert.ok(after.includes(`${GEN_START}\ngen\n${GEN_END}`));
});

test('buildBrain writes graph.json and pattern notes, and keeps prerequisites the user owns', () => {
  const root = tmpData().replace(/\/data$/, '');
  const data = join(root, 'data');
  mkdirSync(join(data, 'problems'), { recursive: true });
  writeFileSync(join(data, 'problems', 'two-sum.json'), JSON.stringify({
    titleSlug: 'two-sum', title: 'Two Sum', frontendId: '1', difficulty: 'Easy',
    topicTags: [{ name: 'Array', slug: 'array' }], similarQuestions: [],
  }));
  const topicsPath = join(root, 'tools', 'topics.json');
  mkdirSync(join(root, 'tools'), { recursive: true });
  writeFileSync(topicsPath, JSON.stringify({ array: 'arrays' }));
  const brainDir = join(root, 'brain');

  buildBrain({ journeyRoot: root, dataDir: data, brainDir, topicsPath });
  assert.ok(existsSync(join(brainDir, 'graph.json')));
  const note = readFileSync(join(brainDir, 'patterns', 'array.md'), 'utf8');
  assert.match(note, /\[\[arrays\/easy\/0001-two-sum\/NOTES\]\]/);
  assert.ok(existsSync(join(brainDir, 'prerequisites.md')));

  // The user edits prerequisites and adds notes. A rebuild must keep both.
  writeFileSync(join(brainDir, 'prerequisites.md'), '- array -> hash-table\n');
  writeFileSync(join(brainDir, 'patterns', 'array.md'), `${note}\nMy mistake log.\n`);
  buildBrain({ journeyRoot: root, dataDir: data, brainDir, topicsPath });
  assert.equal(readFileSync(join(brainDir, 'prerequisites.md'), 'utf8'), '- array -> hash-table\n');
  assert.match(readFileSync(join(brainDir, 'patterns', 'array.md'), 'utf8'), /My mistake log\./);
  const graph = JSON.parse(readFileSync(join(brainDir, 'graph.json'), 'utf8'));
  assert.ok(graph.edges.some((e) => e.kind === 'prerequisite' && e.from === 'pattern:array' && e.to === 'pattern:hash-table'));
});
