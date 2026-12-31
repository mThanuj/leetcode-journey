import { escapeHtml } from './render.mjs';

const FENCE = /^```\s*[\w+-]*\s*$/;
const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const COMMENT = /^\s*<!--.*-->\s*$/;
// code | [[wiki]] | [text](url) | **bold** | *italic* (not between word characters, so 2*10^9 stays text)
const TOKEN = /(`[^`\n]+`)|(\[\[[^\]\n]+\]\])|(\[[^\]\n]+\]\([^)\s]+\))|(\*\*[^*\n]+\*\*)|((?<![\w*])\*[^*\s](?:[^*\n]*[^*\s])?\*(?![\w*]))/g;

function link(token) {
  const m = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
  if (!m || !/^https?:\/\//i.test(m[2])) return escapeHtml(token);
  return `<a href="${escapeHtml(m[2])}" rel="noopener noreferrer">${escapeHtml(m[1])}</a>`;
}

function wikiLink(target) {
  const m = target.match(/(?:^|\/)(\d+-([a-z0-9-]+))\/NOTES$/);
  if (!m) return escapeHtml(`[[${target}]]`);
  return `<a href="#/problems/${m[2]}">${escapeHtml(m[1])}</a>`;
}

function inline(text) {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    out += escapeHtml(text.slice(last, m.index));
    const token = m[0];
    if (m[1]) out += `<code>${escapeHtml(token.slice(1, -1))}</code>`;
    else if (m[2]) out += wikiLink(token.slice(2, -2));
    else if (m[3]) out += link(token);
    else if (m[4]) out += `<strong>${inline(token.slice(2, -2))}</strong>`;
    else out += `<em>${inline(token.slice(1, -1))}</em>`;
    last = m.index + token.length;
  }
  return out + escapeHtml(text.slice(last));
}

// Renders items[pos.i..] that sit at `indent` or deeper; deeper items nest under the item before them.
function renderLevel(items, pos, indent) {
  const tag = items[pos.i].ordered ? 'ol' : 'ul';
  let html = `<${tag}>`;
  while (pos.i < items.length && items[pos.i].indent >= indent) {
    const item = items[pos.i];
    if (item.indent > indent) {
      html += `<li>${renderLevel(items, pos, item.indent)}</li>`;
      continue;
    }
    pos.i += 1;
    let inner = inline(item.text);
    if (pos.i < items.length && items[pos.i].indent > indent) inner += renderLevel(items, pos, items[pos.i].indent);
    html += `<li>${inner}</li>`;
  }
  return `${html}</${tag}>`;
}

function renderList(items) {
  const pos = { i: 0 };
  let html = '';
  while (pos.i < items.length) html += renderLevel(items, pos, items[pos.i].indent);
  return html;
}

export function renderMarkdown(text, { headingOffset = 3 } = {}) {
  const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '' || COMMENT.test(line)) {
      i += 1;
      continue;
    }
    if (FENCE.test(line)) {
      const body = [];
      i += 1;
      while (i < lines.length && !FENCE.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1;
      out.push(`<pre><code>${escapeHtml(body.join('\n'))}</code></pre>`);
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      const level = Math.min(6, headingOffset + heading[1].length);
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      i += 1;
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(LIST_ITEM);
        if (m) {
          items.push({ indent: m[1].replace(/\t/g, '    ').length, ordered: /\d/.test(m[2]), text: m[3] });
        } else if (items.length > 0 && /^\s+\S/.test(lines[i]) && !FENCE.test(lines[i])) {
          items[items.length - 1].text += ` ${lines[i].trim()}`;
        } else {
          break;
        }
        i += 1;
      }
      out.push(renderList(items));
      continue;
    }
    const paragraph = [];
    while (
      i < lines.length
      && lines[i].trim() !== ''
      && !COMMENT.test(lines[i])
      && !FENCE.test(lines[i])
      && !HEADING.test(lines[i])
      && !LIST_ITEM.test(lines[i])
    ) {
      paragraph.push(lines[i].trim());
      i += 1;
    }
    out.push(`<p>${inline(paragraph.join(' '))}</p>`);
  }
  return out.join('');
}
