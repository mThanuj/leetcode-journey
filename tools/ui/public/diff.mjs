// Line diff by longest common subsequence. Rows come back in display order.
const MAX_CELLS = 4_000_000;

export function splitLines(text) {
  if (text === '' || text === null || text === undefined) return [];
  const lines = String(text).replace(/\r\n/g, '\n').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

function middleOps(a, b) {
  if (a.length * b.length > MAX_CELLS) {
    return [...a.map((text) => ({ type: 'del', text })), ...b.map((text) => ({ type: 'add', text }))];
  }
  const n = a.length;
  const m = b.length;
  // lcs[i][j] is the length of the longest common subsequence of a[i..] and b[j..].
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ type: 'same', text: a[i] });
      i += 1;
      j += 1;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      ops.push({ type: 'del', text: a[i] });
      i += 1;
    } else {
      ops.push({ type: 'add', text: b[j] });
      j += 1;
    }
  }
  for (; i < n; i += 1) ops.push({ type: 'del', text: a[i] });
  for (; j < m; j += 1) ops.push({ type: 'add', text: b[j] });
  return ops;
}

export function diffLines(before, after) {
  const a = splitLines(before);
  const b = splitLines(after);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  const rows = [];
  let oldNo = 1;
  let newNo = 1;
  const push = (type, text) => {
    rows.push({ type, text, oldNo: type === 'add' ? null : oldNo, newNo: type === 'del' ? null : newNo });
    if (type !== 'add') oldNo += 1;
    if (type !== 'del') newNo += 1;
  };
  for (let k = 0; k < start; k += 1) push('same', a[k]);
  for (const op of middleOps(a.slice(start, endA), b.slice(start, endB))) push(op.type, op.text);
  for (let k = endA; k < a.length; k += 1) push('same', a[k]);
  return rows;
}
