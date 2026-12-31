import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffLines, splitLines } from '../public/diff.mjs';

const shape = (rows) => rows.map((r) => `${r.type === 'same' ? ' ' : r.type === 'add' ? '+' : '-'}${r.text}`);

test('splitLines handles empty text, a trailing newline and CRLF', () => {
  assert.deepEqual(splitLines(''), []);
  assert.deepEqual(splitLines('a\nb\n'), ['a', 'b']);
  assert.deepEqual(splitLines('a\r\nb'), ['a', 'b']);
  assert.deepEqual(splitLines('a\n\nb'), ['a', '', 'b']);
});

test('identical text is all unchanged lines with both line numbers', () => {
  const rows = diffLines('a\nb\n', 'a\nb\n');
  assert.deepEqual(shape(rows), [' a', ' b']);
  assert.deepEqual(rows.map((r) => [r.oldNo, r.newNo]), [[1, 1], [2, 2]]);
});

test('an inserted line is an add with no old line number', () => {
  const rows = diffLines('a\nc', 'a\nb\nc');
  assert.deepEqual(shape(rows), [' a', '+b', ' c']);
  assert.deepEqual(rows.map((r) => [r.oldNo, r.newNo]), [[1, 1], [null, 2], [2, 3]]);
});

test('a removed line is a del with no new line number', () => {
  const rows = diffLines('a\nb\nc', 'a\nc');
  assert.deepEqual(shape(rows), [' a', '-b', ' c']);
  assert.deepEqual(rows.map((r) => [r.oldNo, r.newNo]), [[1, 1], [2, null], [3, 2]]);
});

test('a changed line shows the removal before the addition', () => {
  assert.deepEqual(shape(diffLines('return a;\n', 'return b;\n')), ['-return a;', '+return b;']);
});

test('an empty side is all adds or all dels', () => {
  assert.deepEqual(shape(diffLines('', 'x\ny')), ['+x', '+y']);
  assert.deepEqual(shape(diffLines('x\ny', '')), ['-x', '-y']);
  assert.deepEqual(diffLines('', ''), []);
  assert.deepEqual(diffLines(null, null), []);
});

test('CRLF and LF versions of the same text have no differences', () => {
  assert.deepEqual(shape(diffLines('a\r\nb\r\n', 'a\nb\n')), [' a', ' b']);
});

test('the longest common subsequence is kept, so unchanged lines are never reported as removed and added', () => {
  assert.deepEqual(shape(diffLines('a\nb\nc\nd', 'b\nd\ne')), ['-a', ' b', '-c', ' d', '+e']);
});

test('keeping the old lines, then the new lines, reproduces each side, for pseudo-random inputs', () => {
  let seed = 7;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed;
  };
  const words = ['x', 'y', 'z', 'if (a) {', '}', 'return 0;'];
  const make = () => Array.from({ length: next() % 12 }, () => words[next() % words.length]);
  for (let round = 0; round < 200; round += 1) {
    const a = make();
    const b = make();
    const rows = diffLines(a.join('\n'), b.join('\n'));
    assert.deepEqual(rows.filter((r) => r.type !== 'add').map((r) => r.text), a);
    assert.deepEqual(rows.filter((r) => r.type !== 'del').map((r) => r.text), b);
  }
});

test('very large inputs fall back to remove-all then add-all instead of building a huge table', () => {
  const a = Array.from({ length: 2500 }, (_, i) => `old ${i}`).join('\n');
  const b = Array.from({ length: 2500 }, (_, i) => `new ${i}`).join('\n');
  const rows = diffLines(a, b);
  assert.equal(rows.length, 5000);
  assert.ok(rows.slice(0, 2500).every((r) => r.type === 'del'));
  assert.ok(rows.slice(2500).every((r) => r.type === 'add'));
});
