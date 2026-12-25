const LINE_H = 4;
const CHAR_W = 2;
function frameStyle({ dark, inside: inside2, hover: hover2, drag: drag2 }) {
  if (drag2) return { fill: dark ? 0.22 : 0.16, border: 0.55 };
  if (hover2) return { fill: dark ? 0.17 : 0.12, border: 0.35 };
  if (inside2) return { fill: dark ? 0.13 : 0.09, border: 0.22 };
  return { fill: dark ? 0.12 : 0.08, border: 0 };
}
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
function rows(lineCount, counts = null) {
  const n = Math.max(1, lineCount);
  if (!counts) {
    return { total: n, count: () => 1, rowOf: (l) => clamp(l, 0, n), lineAt: (r) => clamp(r, 0, n) };
  }
  const start = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) start[i + 1] = start[i] + (counts[i] ?? 1);
  const total = start[n];
  const count = (l) => l >= 0 && l < n ? counts[l] ?? 1 : 0;
  return {
    total,
    count,
    rowOf(line) {
      const l = clamp(line, 0, n);
      const i = Math.floor(l);
      return i >= n ? total : start[i] + (l - i) * count(i);
    },
    lineAt(row) {
      const r = clamp(row, 0, total);
      let lo = 0;
      let hi = n;
      while (lo < hi) {
        const mid = lo + hi >> 1;
        if (start[mid + 1] > r) hi = mid;
        else lo = mid + 1;
      }
      if (lo >= n) return n;
      return lo + (r - start[lo]) / (count(lo) || 1);
    }
  };
}
function countsFromFolds(lineCount, folded) {
  if (!folded.length) return null;
  const counts = new Uint8Array(Math.max(1, lineCount)).fill(1);
  for (const f of folded) counts.fill(0, Math.max(0, f.fromLine + 1), Math.min(counts.length, f.toLine + 1));
  return counts;
}
function layout(v, panelH, map = rows(v.lineCount), lineH = LINE_H) {
  const top = map.rowOf(v.firstLine);
  const frameH = Math.max(0, map.rowOf(v.lastLine) - top) * lineH;
  if (map.total * lineH <= panelH) return { offset: 0, frameTop: top * lineH, frameH, travel: 0 };
  const scrollable = v.scrollHeight - v.clientHeight;
  const p = scrollable > 0 ? clamp(v.scrollTop / scrollable, 0, 1) : 0;
  const travel = Math.max(0, panelH - frameH);
  const frameTop = p * travel;
  return { offset: Math.max(0, top * lineH - frameTop), frameTop, frameH, travel };
}
function lineForFrameTop(m, v, frameTop, map = rows(v.lineCount), lineH = LINE_H) {
  if (!m.travel) return map.lineAt(frameTop / lineH);
  const scrollable = Math.max(0, v.scrollHeight - v.clientHeight);
  const target2 = clamp(frameTop / m.travel, 0, 1) * scrollable;
  return map.lineAt(map.rowOf(v.firstLine) + (target2 - v.scrollTop) / (v.scrollHeight / map.total));
}
function lineForClick(m, v, y, map = rows(v.lineCount), lineH = LINE_H) {
  const clicked = (m.offset + y) / lineH;
  const visible = map.rowOf(v.lastLine) - map.rowOf(v.firstLine);
  return map.lineAt(clicked - visible / 2);
}
const openidea = window.openidea;
const MAX_LABEL = 100;
const BREAK = /[\r\u2028\u2029]/;
const REGION = /^[ \t]*(?:(?:\/\/|\/\*|<!--|--|;|')[ \t]*#?|#[ \t]*)region\b/;
function stripClose(s) {
  s = s.trimEnd();
  if (s.endsWith("*/")) s = s.slice(0, -2);
  else if (s.endsWith("-->")) s = s.slice(0, -3);
  return s.trim();
}
function sectionHeader(line) {
  if (!line.includes("MARK:") && !line.includes("region")) return null;
  const cut = line.search(BREAK);
  const text = cut >= 0 ? line.slice(0, cut) : line;
  const at = text.indexOf("MARK:");
  if (at >= 0 && !/\w/.test(text[at - 1] ?? "")) {
    let rest = stripClose(text.slice(at + 5));
    const separator = rest.startsWith("-");
    if (separator) rest = rest.slice(1).trim();
    return rest || separator ? { label: rest.slice(0, MAX_LABEL), separator } : null;
  }
  const m = REGION.exec(text);
  if (!m) return null;
  const label = stripClose(text.slice(m[0].length));
  return label ? { label: label.slice(0, MAX_LABEL), separator: false } : null;
}
const editor = openidea.editor;
const canvas = document.getElementById("map");
const ctx = canvas.getContext("2d");
const BLOCK = 1e3;
const WRAP_BLOCK = 2e3;
const CHANGE_FALLBACK = { added: "#5fb865", modified: "#548af7", deleted: "#868a91" };
const PROBLEM_COLOR = { error: "--openidea-danger", warning: "--openidea-warning" };
const PROBLEM_RANK = { error: 2, warning: 1 };
const SCAN = Math.ceil(400 / CHAR_W);
let tab = 4;
let generation = 0;
let target = null;
let view = null;
let lines = [];
let shapes = [];
let colors = [];
let wanted = [];
let loaded = [];
let inflight = /* @__PURE__ */ new Set();
let problems = [];
let folds = [];
let selections = [];
let changes = [];
let wrapCounts = null;
let rowMap = rows(1);
let drag = null;
let hover = false;
let inside = false;
let queued = false;
function shapeOf(i) {
  let s = shapes[i];
  if (s) return s;
  const text = (lines[i] ?? "").slice(0, SCAN);
  let xs = null;
  if (text.includes("	")) {
    xs = new Uint16Array(text.length + 1);
    let x = 0;
    for (let c = 0; c < text.length; c++) {
      xs[c] = x;
      x = text[c] === "	" ? (Math.floor(x / tab) + 1) * tab : x + 1;
    }
    xs[text.length] = x;
  }
  const runs = [];
  for (const m of text.matchAll(/\S+/g)) {
    const a = m.index;
    const b = a + m[0].length;
    runs.push(xs ? xs[a] : a, xs ? xs[b] : b);
  }
  s = { runs, xs, header: sectionHeader(lines[i] ?? "") };
  shapes[i] = s;
  return s;
}
const greyCache = /* @__PURE__ */ new Map();
function isGrey(color) {
  let grey = greyCache.get(color);
  if (grey === void 0) {
    const c = rgbOf(color);
    grey = !!c && Math.max(...c) - Math.min(...c) < 24;
    greyCache.set(color, grey);
  }
  return grey;
}
function rgbOf(color) {
  ctx.fillStyle = "#000";
  ctx.fillStyle = color;
  const s = String(ctx.fillStyle);
  if (s.startsWith("#")) return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(s);
  return m ? [+m[1], +m[2], +m[3]] : null;
}
const mixCache = /* @__PURE__ */ new Map();
function lightColor(color, bg) {
  const key = `${color}|${bg}`;
  let out = mixCache.get(key);
  if (out === void 0) {
    const c = rgbOf(color);
    const b = rgbOf(bg) ?? [255, 255, 255];
    const t = isGrey(color) ? 0.25 : 0.5;
    out = c ? `rgb(${c.map((v, i) => Math.round(v * t + b[i] * (1 - t))).join(",")})` : color;
    mixCache.set(key, out);
  }
  return out;
}
const themeVar = (name, fallback) => openidea.theme?.vars[name] || fallback;
function redraw() {
  if (queued) return;
  queued = true;
  queueMicrotask(draw);
}
function currentLayout() {
  return view ? layout(view, canvas.clientHeight, rowMap) : null;
}
function updateRows() {
  const counts = wrapCounts?.length === lines.length ? wrapCounts : countsFromFolds(lines.length, folds);
  rowMap = rows(lines.length, counts);
}
function rectWrapped(path, x0, x1, y, wc, lineH, charW, glyphH) {
  if (!wc) {
    path.rect(x0 * charW, y, (x1 - x0) * charW, glyphH);
    return;
  }
  while (x0 < x1) {
    const r = Math.floor(x0 / wc);
    const end = Math.min(x1, (r + 1) * wc);
    path.rect((x0 - r * wc) * charW, y + r * lineH, (end - x0) * charW, glyphH);
    x0 = end;
  }
}
function draw() {
  queued = false;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const m = currentLayout();
  if (!m) return;
  const lineH = Math.round(LINE_H * dpr);
  const glyphH = lineH - Math.max(1, Math.round(dpr));
  const charW = CHAR_W * dpr;
  const offset = Math.round(m.offset * dpr);
  const firstRow = Math.max(0, Math.floor(offset / lineH));
  const first = Math.floor(rowMap.lineAt(firstRow));
  const last = Math.min(lines.length, Math.floor(rowMap.lineAt(Math.ceil((offset + h) / lineH))) + 1);
  const gx = editor.changes ? Math.round(3 * dpr) : 0;
  const maxX = Math.ceil((w - gx) / charW);
  const yOf = (i) => Math.round(rowMap.rowOf(i)) * lineH - offset;
  const px = Math.max(1, Math.round(dpr));
  for (const sel of selections) {
    const a = Math.min(sel.anchor.line, sel.head.line);
    const b = Math.max(sel.anchor.line, sel.head.line);
    const top = yOf(a);
    const bottom = yOf(b + 1);
    if (bottom <= top || bottom < 0 || top > h) continue;
    const caret = sel.anchor.line === sel.head.line && sel.anchor.column === sel.head.column;
    ctx.fillStyle = caret ? themeVar("--openidea-fg", "#888") : themeVar("--openidea-bg-selected", "#2e436e");
    ctx.globalAlpha = caret ? 0.1 : 0.9;
    ctx.fillRect(0, top, w, bottom - top);
  }
  const fg = themeVar("--openidea-fg", "#888");
  const groups = /* @__PURE__ */ new Map();
  const base = new Path2D();
  for (let i = first; i < last; i++) {
    const n = rowMap.count(i);
    if (!n) continue;
    const y = yOf(i);
    const { runs, xs } = shapeOf(i);
    if (!runs.length) continue;
    const wc = n > 1 ? Math.max(1, Math.ceil(runs[runs.length - 1] / n)) : 0;
    for (let r2 = 0; r2 < runs.length; r2 += 2) {
      if (!wc && runs[r2] >= maxX) break;
      rectWrapped(base, runs[r2], runs[r2 + 1], y, wc, lineH, charW, glyphH);
    }
    const spans = colors[i];
    if (!spans) continue;
    let r = 0;
    for (const s of spans) {
      const a = xs ? xs[Math.min(s.from, xs.length - 1)] : s.from;
      const b = xs ? xs[Math.min(s.to, xs.length - 1)] : s.to;
      if (!wc && a >= maxX) break;
      while (r < runs.length && runs[r + 1] <= a) r += 2;
      let path = groups.get(s.color);
      if (!path) groups.set(s.color, path = new Path2D());
      for (let k = r; k < runs.length && runs[k] < b; k += 2) {
        const x0 = Math.max(a, runs[k]);
        const x1 = Math.min(b, runs[k + 1]);
        if (x1 > x0) rectWrapped(path, x0, x1, y, wc, lineH, charW, glyphH);
      }
    }
  }
  const dark = !!openidea.theme?.dark;
  const bg = themeVar("--openidea-bg", "#fff");
  ctx.setTransform(1, 0, 0, 1, gx, 0);
  ctx.fillStyle = fg;
  ctx.globalAlpha = dark ? 0.3 : 0.18;
  ctx.fill(base);
  for (const [color, path] of groups) {
    if (dark) {
      ctx.fillStyle = color;
      ctx.globalAlpha = isGrey(color) ? 0.45 : 0.9;
    } else {
      ctx.fillStyle = lightColor(color, bg);
      ctx.globalAlpha = 1;
    }
    ctx.fill(path);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const fontPx = Math.round(9 * dpr);
  const boxH = fontPx + 2 * px;
  ctx.font = `600 ${fontPx}px system-ui, sans-serif`;
  ctx.textBaseline = "top";
  const headFirst = Math.floor(rowMap.lineAt(Math.max(0, firstRow - Math.ceil(boxH / lineH))));
  for (let i = headFirst; i < last; i++) {
    if (!rowMap.count(i)) continue;
    const hd = shapeOf(i).header;
    if (!hd) continue;
    const y = yOf(i);
    ctx.globalAlpha = 1;
    ctx.fillStyle = bg;
    ctx.fillRect(0, y, w, boxH);
    ctx.fillStyle = fg;
    if (hd.separator) {
      ctx.globalAlpha = 0.5;
      ctx.fillRect(0, y, w, px);
    }
    if (hd.label) {
      ctx.globalAlpha = 0.9;
      ctx.fillText(hd.label, gx + 2 * px, y + px);
    }
  }
  const barW = Math.max(2, Math.round(3 * dpr));
  for (const p of problems) {
    const top = yOf(p.line);
    const bottom = Math.max(yOf(p.lastLine + 1), top + 2 * lineH);
    if (bottom < 0 || top > h) continue;
    ctx.globalAlpha = PROBLEM_COLOR[p.severity] ? 1 : 0.7;
    ctx.fillStyle = themeVar(PROBLEM_COLOR[p.severity] ?? "--openidea-fg-muted", p.severity === "error" ? "#e55765" : "#c9a23a");
    ctx.fillRect(w - barW, top, barW, bottom - top);
  }
  const cw = Math.max(2, gx - px);
  for (const c of changes) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = themeVar(`--openidea-change-${c.kind}`, CHANGE_FALLBACK[c.kind] ?? "#868a91");
    const top = yOf(c.line);
    if (c.kind === "deleted") {
      if (top >= -px && top <= h) ctx.fillRect(0, top - px, 2 * cw, 2 * px);
      continue;
    }
    const bottom = Math.max(yOf(c.lastLine + 1), top + lineH);
    if (bottom < 0 || top > h) continue;
    ctx.fillRect(0, top, cw, bottom - top);
  }
  drawFrame(m, dpr, w, fg, px, dark);
  ctx.globalAlpha = 1;
  const margin = Math.ceil(h / lineH);
  ensureHighlights(Math.max(0, first - margin), Math.min(lines.length, last + margin));
}
function drawFrame(m, dpr, w, fg, px, dark) {
  const lineH = Math.round(LINE_H * dpr);
  const top = Math.round(m.frameTop * dpr);
  const frameH = Math.max(Math.round(m.frameH * dpr), 2 * lineH);
  const { fill, border } = frameStyle({ dark, inside, hover, drag: !!drag });
  ctx.fillStyle = fg;
  ctx.globalAlpha = fill;
  ctx.fillRect(0, top, w, frameH);
  if (border > 0) {
    ctx.globalAlpha = border;
    ctx.fillRect(0, top, w, px);
    ctx.fillRect(0, top + frameH - px, w, px);
    ctx.fillRect(0, top, px, frameH);
    ctx.fillRect(w - px, top, px, frameH);
  }
}
function ensureHighlights(from, to) {
  for (let b = Math.floor(from / BLOCK); b * BLOCK < to; b++) {
    if (!inflight.has(b) && loaded[b] !== (wanted[b] ?? 0)) void fetchBlock(b);
  }
}
async function fetchBlock(b) {
  const gen = generation;
  const version = wanted[b] ?? 0;
  inflight.add(b);
  try {
    const from = b * BLOCK;
    const result = await editor.highlights(from, from + BLOCK);
    if (gen !== generation) return;
    result.forEach((spans, i) => colors[from + i] = spans);
  } catch (err) {
    console.warn("minimap: highlights", err);
  }
  if (gen !== generation) return;
  inflight.delete(b);
  loaded[b] = version;
  redraw();
}
function setText(text) {
  lines = text.split("\n");
  shapes = [];
  updateRows();
}
function setProblems(p) {
  problems = [...p].sort((a, b) => (PROBLEM_RANK[a.severity] ?? 0) - (PROBLEM_RANK[b.severity] ?? 0));
}
let wrapFetching = false;
let wrapAgain = false;
async function fetchWrapped() {
  if (!editor.wrapped) return;
  if (wrapFetching) {
    wrapAgain = true;
    return;
  }
  wrapFetching = true;
  try {
    do {
      wrapAgain = false;
      const gen = generation;
      const n = lines.length;
      const parts = [];
      for (let from = 0; from < n; from += WRAP_BLOCK) parts.push(editor.wrapped(from, Math.min(n, from + WRAP_BLOCK)));
      const got = await Promise.all(parts);
      if (gen !== generation) {
        wrapAgain = true;
        continue;
      }
      wrapCounts = got.some((g) => !g) ? null : got.flat();
    } while (wrapAgain);
    updateRows();
    redraw();
  } catch (err) {
    console.warn("minimap: wrapped", err);
  } finally {
    wrapFetching = false;
  }
}
async function retarget(t) {
  const gen = ++generation;
  target = null;
  view = null;
  colors = [];
  wanted = [];
  loaded = [];
  inflight = /* @__PURE__ */ new Set();
  drag = null;
  problems = [];
  folds = [];
  wrapCounts = null;
  selections = [];
  changes = [];
  if (!t) {
    setText("");
    redraw();
    return;
  }
  try {
    const [doc, vp, p, f, sel, ch] = await Promise.all([
      editor.document.get(),
      editor.viewport(),
      // 新接口出错不影响画代码
      editor.problems?.().catch(() => []) ?? [],
      editor.folded?.().catch(() => []) ?? [],
      editor.selections?.().catch(() => []) ?? [],
      editor.changes?.().catch(() => []) ?? []
    ]);
    if (gen !== generation) return;
    target = t;
    setProblems(p);
    folds = f;
    selections = sel;
    changes = ch;
    setTab(t.tabSize);
    setText(doc.text);
    view = vp;
    void fetchWrapped();
  } catch (err) {
    if (gen !== generation) return;
    console.warn("minimap: load", err);
    setText("");
  }
  redraw();
}
function setTab(size) {
  const next = size && size > 0 ? size : 4;
  if (next === tab) return false;
  tab = next;
  shapes = [];
  return true;
}
editor.onTarget((t) => {
  if (t && target && t.path === target.path && t.version === target.version) {
    if (setTab(t.tabSize)) redraw();
    return;
  }
  void retarget(t);
});
editor.document.onChange((doc) => {
  if (!target) return;
  target = { ...target, version: doc.version };
  setText(doc.text);
  if (wrapCounts) void fetchWrapped();
  redraw();
});
editor.onSelections?.((sel) => {
  if (!target) return;
  selections = sel;
  redraw();
});
editor.onChanges?.((ch) => {
  if (!target) return;
  changes = ch;
  redraw();
});
editor.onProblems?.((p) => {
  if (!target) return;
  setProblems(p);
  redraw();
});
editor.onLayout?.(({ folded, softWrap }) => {
  if (!target) return;
  folds = folded;
  if (softWrap) void fetchWrapped();
  else {
    wrapCounts = null;
    wrapAgain = wrapFetching;
  }
  updateRows();
  redraw();
});
editor.onViewport((v) => {
  if (!target) return;
  view = v;
  steer();
  redraw();
});
editor.onHighlights(({ fromLine, toLine }) => {
  for (let b = Math.floor(fromLine / BLOCK); b * BLOCK < toLine; b++) wanted[b] = (wanted[b] ?? 0) + 1;
  redraw();
});
openidea.onThemeChange(redraw);
new ResizeObserver(redraw).observe(canvas);
window.addEventListener("resize", redraw);
function steer() {
  const m = currentLayout();
  if (!drag || !m || !view) return;
  const line = lineForFrameTop(m, view, drag.y - drag.grab, rowMap);
  if (Math.abs(line - drag.sent) < 0.01) return;
  drag.sent = line;
  void editor.scrollTo(line);
}
function inFrame(y) {
  const m = currentLayout();
  return !!m && y >= m.frameTop && y <= m.frameTop + m.frameH;
}
canvas.addEventListener("pointerdown", (e) => {
  const m = currentLayout();
  if (!m || !view || e.button !== 0) return;
  if (!inFrame(e.offsetY)) {
    void editor.scrollTo(lineForClick(m, view, e.offsetY, rowMap));
    return;
  }
  drag = { grab: e.offsetY - m.frameTop, y: e.offsetY, sent: -1 };
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
  }
  steer();
  redraw();
});
canvas.addEventListener("pointermove", (e) => {
  if (drag) {
    drag.y = e.offsetY;
    steer();
    return;
  }
  const over = inFrame(e.offsetY);
  if (over !== hover) {
    hover = over;
    redraw();
  }
});
const endDrag = () => {
  if (!drag) return;
  drag = null;
  redraw();
};
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);
canvas.addEventListener("pointerenter", () => {
  inside = true;
  redraw();
});
canvas.addEventListener("pointerleave", () => {
  inside = false;
  hover = false;
  redraw();
});
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? view?.clientHeight ?? 600 : 1;
    void editor.scrollBy(e.deltaY * unit);
  },
  { passive: false }
);
void editor.get().then(retarget);
