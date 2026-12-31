import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown } from '../public/markdown.mjs';

const ALLOWED = /<\/?(h[1-6]|p|ul|ol|li|pre|code|strong|em)>|<a href="[^"<>]*" rel="noopener noreferrer">|<a href="#\/problems\/[a-z0-9-]+">|<\/a>/g;
const bare = (html) => html.replace(ALLOWED, '');

test('headings start below the page headings (a note title becomes h4) and never go past h6', () => {
  assert.equal(renderMarkdown('# Title'), '<h4>Title</h4>');
  assert.equal(renderMarkdown('## A\n### B\n#### C'), '<h5>A</h5><h6>B</h6><h6>C</h6>');
  assert.equal(renderMarkdown('# Title', { headingOffset: 1 }), '<h2>Title</h2>');
});

test('paragraphs join their lines and blank lines separate them', () => {
  assert.equal(renderMarkdown('one\ntwo\n\nthree'), '<p>one two</p><p>three</p>');
  assert.equal(renderMarkdown(''), '');
  assert.equal(renderMarkdown(null), '');
});

test('a hash without a space is text, not a heading', () => {
  assert.equal(renderMarkdown('#nope'), '<p>#nope</p>');
});

test('inline code, bold and italic', () => {
  assert.equal(
    renderMarkdown('use `a < b` and **bold** and *it*'),
    '<p>use <code>a &lt; b</code> and <strong>bold</strong> and <em>it</em></p>',
  );
});

test('stars in arithmetic are not italic', () => {
  assert.equal(renderMarkdown('2*10^9 and 3*10^9'), '<p>2*10^9 and 3*10^9</p>');
});

test('bullet lists nest by indentation and keep continuation lines', () => {
  assert.equal(
    renderMarkdown('- a\n  - b\n  - c\n- d\n  more'),
    '<ul><li>a<ul><li>b</li><li>c</li></ul></li><li>d more</li></ul>',
  );
});

test('numbered lists use ol', () => {
  assert.equal(renderMarkdown('1. one\n2. two'), '<ol><li>one</li><li>two</li></ol>');
});

test('fenced code is escaped and kept verbatim', () => {
  assert.equal(
    renderMarkdown('```java\nif (a < b) {\n  x();\n}\n```'),
    '<pre><code>if (a &lt; b) {\n  x();\n}</code></pre>',
  );
});

test('an unclosed fence runs to the end of the text', () => {
  assert.equal(renderMarkdown('```\na\nb'), '<pre><code>a\nb</code></pre>');
});

test('HTML comments on their own line are dropped', () => {
  assert.equal(renderMarkdown('<!-- GENERATED:START -->\n## Problems\n<!-- GENERATED:END -->'), '<h5>Problems</h5>');
});

test('http links become anchors; other schemes stay as literal text', () => {
  assert.equal(
    renderMarkdown('[LC](https://leetcode.com/problems/two-sum/)'),
    '<p><a href="https://leetcode.com/problems/two-sum/" rel="noopener noreferrer">LC</a></p>',
  );
  assert.equal(renderMarkdown('[x](javascript:alert(1))'), '<p>[x](javascript:alert(1))</p>');
  assert.equal(
    renderMarkdown('[x](https://a.b/"onmouseover="y)'),
    '<p><a href="https://a.b/&quot;onmouseover=&quot;y" rel="noopener noreferrer">x</a></p>',
  );
});

test('a wiki link to a problem note points at the problem page', () => {
  assert.equal(
    renderMarkdown('- [[arrays/easy/0001-two-sum/NOTES]] (Easy)'),
    '<ul><li><a href="#/problems/two-sum">0001-two-sum</a> (Easy)</li></ul>',
  );
  assert.equal(renderMarkdown('[[somewhere/else]]'), '<p>[[somewhere/else]]</p>');
});

test('raw HTML in any position is escaped, and only the allowed tags come out', () => {
  const evil = [
    '<script>alert(1)</script>',
    '# <img src=x onerror=alert(1)>',
    '- <iframe src="//evil"></iframe>',
    '**<b onmouseover=x>bold</b>**',
    '`<u>`',
    '```\n<svg onload=x>\n```',
    '[<i>a</i>](https://ok.example/)',
    '1. <a href="javascript:x">y</a>',
  ].join('\n\n');
  const html = renderMarkdown(evil);
  assert.doesNotMatch(bare(html), /</, `unexpected tag left in: ${html}`);
  assert.doesNotMatch(html, /<(script|img|iframe|svg|b|u|i)\b/i);
});
