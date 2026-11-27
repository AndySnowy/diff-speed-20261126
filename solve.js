// solve.js — a fast line diff whose output is byte-identical to makefun-diff 1.0.0.
// Own implementation from scratch: an integer Myers search over interned line
// ids, keeping the reference's tie-break (a deletion wins a tie, and the
// smallest diagonal is tried first), then the reference's patch layout.

const KEEP = 0;
const DEL = 1;
const INS = 2;
const CONTEXT = 3;

// Cut a text after every "\n"; a last line without one is a line too.
function splitLines(text) {
  const lines = [];
  let start = 0;
  for (;;) {
    const at = text.indexOf('\n', start);
    if (at < 0) break;
    lines.push(text.slice(start, at + 1));
    start = at + 1;
  }
  if (start < text.length) lines.push(text.slice(start));
  return lines;
}

// Give the middle lines of both texts small integer ids (one id per distinct
// line), with a guard value past the end of each side so a snake stops there.
function internMiddle(a, b, a0, a1, b0, b1) {
  const ids = new Map();
  const A = new Int32Array(a1 - a0 + 1);
  const B = new Int32Array(b1 - b0 + 1);
  let next = 0;
  for (let i = a0; i < a1; i++) {
    const s = a[i];
    let id = ids.get(s);
    if (id === undefined) { id = next++; ids.set(s, id); }
    A[i - a0] = id;
  }
  for (let j = b0; j < b1; j++) {
    const s = b[j];
    let id = ids.get(s);
    if (id === undefined) { id = next++; ids.set(s, id); }
    B[j - b0] = id;
  }
  A[a1 - a0] = -1;
  B[b1 - b0] = -2;
  return [A, B];
}

// Myers's greedy search on the interned middles. Rows hold x+1 (0 = no path);
// every row is kept as a slice so the script can be walked back afterwards.
function myersSearch(A, B, N, M) {
  const max = N + M;
  const off = max + 1;
  const width = 2 * max + 3;
  let Vp = new Int32Array(width);
  let Vn = new Int32Array(width);
  const rows = [];
  let x = 0, y = 0;
  while (A[x] === B[y]) { x++; y++; }
  Vp[off] = x + 1;
  rows.push(Vp.slice(off, off + 1));
  if (x >= N && y >= M) return { rows, D: 0, kf: 0 };
  let D = -1, kf = 0;
  outer:
  for (let d = 1; d <= max; d++) {
    {
      const vi = off - d;
      const right = Vp[vi + 1];
      if (right !== 0 && right - 1 - (-d + 1) < M) {
        let xx = right - 1;
        let yy = xx + d;
        while (A[xx] === B[yy]) { xx++; yy++; }
        Vn[vi] = xx + 1;
        if (xx >= N && yy >= M) { rows.push(Vn.slice(off - d, off + d + 1)); D = d; kf = -d; break outer; }
      } else {
        Vn[vi] = 0;
      }
    }
    let k = -d + 2, vi = off - d + 2;
    const kend = d - 2;
    for (; k <= kend - 2; k += 4, vi += 4) {
      {
        const down = Vp[vi - 1];
        const right = Vp[vi + 1];
        const canRemove = down !== 0 && down <= N;
        const canAdd = right !== 0 && right - k <= M + 1;
        if (!canRemove && !canAdd) Vn[vi] = 0;
        else {
          const byDel = canRemove ? down : -2;
          const byIns = canAdd ? right - 1 : -2;
          let xx = byDel >= byIns ? byDel : byIns;
          let yy = xx - k;
          while (A[xx] === B[yy]) { xx++; yy++; }
          Vn[vi] = xx + 1;
          if (xx >= N && yy >= M) { rows.push(Vn.slice(off - d, off + d + 1)); D = d; kf = k; break outer; }
        }
      }
      {
        const k2 = k + 2, vi2 = vi + 2;
        const down = Vp[vi2 - 1];
        const right = Vp[vi2 + 1];
        const canRemove = down !== 0 && down <= N;
        const canAdd = right !== 0 && right - k2 <= M + 1;
        if (!canRemove && !canAdd) Vn[vi2] = 0;
        else {
          const byDel = canRemove ? down : -2;
          const byIns = canAdd ? right - 1 : -2;
          let xx = byDel >= byIns ? byDel : byIns;
          let yy = xx - k2;
          while (A[xx] === B[yy]) { xx++; yy++; }
          Vn[vi2] = xx + 1;
          if (xx >= N && yy >= M) { rows.push(Vn.slice(off - d, off + d + 1)); D = d; kf = k2; break outer; }
        }
      }
    }
    for (; k <= kend; k += 2, vi += 2) {
      const down = Vp[vi - 1];
      const right = Vp[vi + 1];
      const canRemove = down !== 0 && down <= N;
      const canAdd = right !== 0 && right - k <= M + 1;
      if (!canRemove && !canAdd) { Vn[vi] = 0; continue; }
      const byDel = canRemove ? down : -2;
      const byIns = canAdd ? right - 1 : -2;
      let xx = byDel >= byIns ? byDel : byIns;
      let yy = xx - k;
      while (A[xx] === B[yy]) { xx++; yy++; }
      Vn[vi] = xx + 1;
      if (xx >= N && yy >= M) { rows.push(Vn.slice(off - d, off + d + 1)); D = d; kf = k; break outer; }
    }
    {
      const vi = off + d;
      const down = Vp[vi - 1];
      if (down !== 0 && down <= N) {
        let xx = down;
        let yy = xx - d;
        while (A[xx] === B[yy]) { xx++; yy++; }
        Vn[vi] = xx + 1;
        if (xx >= N && yy >= M) { rows.push(Vn.slice(off - d, off + d + 1)); D = d; kf = d; break outer; }
      } else {
        Vn[vi] = 0;
      }
    }
    rows.push(Vn.slice(off - d, off + d + 1));
    const t = Vp; Vp = Vn; Vn = t;
  }
  return { rows, D, kf };
}

// Walk the stored rows back from the first arrival and rebuild the runs.
function runsFrom(rows, D, kf, N, M) {
  if (D === 0) return N === 0 ? [] : [{ kind: KEEP, count: N }];
  const rev = [];
  let k = kf;
  let cx = rows[D][kf + D] - 1;
  for (let d = D; d >= 1; d--) {
    const Vp = rows[d - 1];
    let prevK, edit;
    if (k === -d) { prevK = k + 1; edit = INS; }
    else if (k === d) { prevK = k - 1; edit = DEL; }
    else {
      const down = Vp[(k - 1) + (d - 1)];
      const right = Vp[(k + 1) + (d - 1)];
      const canRemove = down !== 0 && down <= N;
      const canAdd = right !== 0 && right - k <= M + 1;
      const byDel = canRemove ? down : -2;
      const byIns = canAdd ? right - 1 : -2;
      if (byDel >= byIns) { prevK = k - 1; edit = DEL; } else { prevK = k + 1; edit = INS; }
    }
    const prevX = Vp[prevK + (d - 1)] - 1;
    const ex = edit === DEL ? prevX + 1 : prevX;
    const keep = cx - ex;
    if (keep > 0) rev.push({ kind: KEEP, count: keep });
    rev.push({ kind: edit, count: 1 });
    cx = prevX;
    k = prevK;
  }
  if (cx > 0) rev.push({ kind: KEEP, count: cx });
  rev.reverse();
  const runs = [];
  for (const r of rev) {
    const last = runs[runs.length - 1];
    if (last !== undefined && last.kind === r.kind) last.count += r.count;
    else runs.push({ kind: r.kind, count: r.count });
  }
  return runs;
}

// The patch for one case's input: the same header, hunks and lines as the reference.
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('solve: the input is { old, new }, two strings');
  }
  const a = splitLines(input.old);
  const b = splitLines(input.new);
  const n = a.length;
  const m = b.length;
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;
  const N = n - prefix - suffix;
  const M = m - prefix - suffix;
  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  if (N > 0 || M > 0) {
    const [A, B] = internMiddle(a, b, prefix, n - suffix, prefix, m - suffix);
    const found = myersSearch(A, B, N, M);
    for (const r of runsFrom(found.rows, found.D, found.kf, N, M)) runs.push(r);
  }
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  const changes = [];
  let o = 0, p = 0, deleted = 0, inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) { o += r.count; p += r.count; continue; }
    let c = changes[changes.length - 1];
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DEL) { c.dels += r.count; o += r.count; deleted += r.count; }
    else { c.ins += r.count; p += r.count; inserted += r.count; }
  }

  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h === undefined ? undefined : h[h.length - 1];
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }

  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  const emit = (op, line) => {
    out.push(op);
    out.push(line);
    if (line.charCodeAt(line.length - 1) !== 10) out.push('\n%\n');
  };
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) emit('=', a[at]);
      for (let i = 0; i < c.dels; i++) emit('-', a[c.o + i]);
      for (let i = 0; i < c.ins; i++) emit('+', b[c.p + i]);
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) emit('=', a[at]);
  }
  return out.join('');
}
