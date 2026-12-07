// Handwriting engine: deterministic layout (seeded) + page rendering with
// human imperfections, ballpoint ink texture and camera/scan lighting.
// Units: PDF points (A4 = 595 x 842). Canvas pixels = pt * SCALE.

export const PAGE_W = 595;
export const PAGE_H = 842;
export const SCALE = 2.5; // ~180 DPI

/* ---------------------------------------------------------------- Random */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hashSeed = (seed, salt) => {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (const c of String(salt)) h = Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0;
  return h;
};
// gaussian-ish in [-1, 1]
const tri = (r) => (r() + r() + r()) / 1.5 - 1;

/* ---------------------------------------------------------------- Inline */
// **x** bold-ish, __x__ underline, ~~x~~ scratched out, ^x / ^{x} sup, _{x} sub
export function parseInline(text) {
  const runs = [];
  let i = 0, buf = '';
  const st = { underline: false, strike: false, bold: false };
  const push = (t, extra = {}) => { if (t) runs.push({ text: t, ...st, ...extra }); };
  const flush = () => { push(buf); buf = ''; };
  const s = normalizeText(text);
  while (i < s.length) {
    const two = s.slice(i, i + 2);
    if (two === '__') { flush(); st.underline = !st.underline; i += 2; continue; }
    if (two === '~~') { flush(); st.strike = !st.strike; i += 2; continue; }
    if (two === '**') { flush(); st.bold = !st.bold; i += 2; continue; }
    if ((s[i] === '^' || (s[i] === '_' && s[i + 1] === '{')) && i + 1 < s.length) {
      const kind = s[i] === '^' ? 'sup' : 'sub';
      let j = i + 1, inner = '';
      if (s[j] === '{') {
        const end = s.indexOf('}', j);
        if (end > j) { inner = s.slice(j + 1, end); j = end + 1; }
      } else {
        const m = /^[A-Za-z0-9.+\-*]+/.exec(s.slice(j));
        if (m) { inner = m[0]; j += m[0].length; }
      }
      if (inner) { flush(); push(inner, { [kind]: true }); i = j; continue; }
    }
    buf += s[i++];
  }
  flush();
  return runs;
}

const SUP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', 'ⁿ': 'n', '⁺': '+', '⁻': '-' };
const SUB = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };
export function normalizeText(t) {
  return String(t ?? '')
    .replace(/[\u201C\u201D\u201E\u00AB\u00BB]/g, '"')
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/\u2026/g, '...')
    .replace(/[\u2010\u2011\u2212]/g, '-')
    .replace(/[\u00A0\u2009\u202F]/g, ' ')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ⁺⁻]+/g, (m) => '^{' + [...m].map((c) => SUP[c]).join('') + '}')
    .replace(/[₀₁₂₃₄₅₆₇₈₉]+/g, (m) => '_{' + [...m].map((c) => SUB[c]).join('') + '}');
}

/* ---------------------------------------------------------------- Symbols */
// Hand-drawn strokes for maths symbols the handwriting fonts lack.
// Units: x-height (u). y is negative upward from the baseline. [] with one point = dot.
const lem = () => { const p = []; for (let i = 0; i <= 28; i++) { const t = (i / 28) * Math.PI * 2; const d = 1 + Math.sin(t) ** 2; p.push([0.95 + 0.85 * Math.cos(t) / d, -0.55 + 0.85 * Math.sin(t) * Math.cos(t) / d]); } return p; };
export const SHAPES = {
  '∵': { w: 1.25, s: [[[0.15, -1.05]], [[0.95, -1.05]], [[0.55, -0.12]]] },
  '∴': { w: 1.25, s: [[[0.55, -1.05]], [[0.15, -0.12]], [[0.95, -0.12]]] },
  '→': { w: 1.9, s: [[[0, -0.55], [0.8, -0.57], [1.6, -0.55]], [[1.22, -0.88], [1.62, -0.55], [1.2, -0.24]]] },
  '←': { w: 1.9, s: [[[1.7, -0.55], [0.9, -0.57], [0.1, -0.55]], [[0.48, -0.88], [0.08, -0.55], [0.5, -0.24]]] },
  '⇒': { w: 1.9, s: [[[0, -0.72], [1.45, -0.72]], [[0, -0.38], [1.45, -0.38]], [[1.15, -1.0], [1.65, -0.55], [1.15, -0.1]]] },
  '≈': { w: 1.5, s: [[[0, -0.72], [0.3, -0.88], [0.65, -0.72], [1.0, -0.58], [1.3, -0.74]], [[0, -0.32], [0.3, -0.48], [0.65, -0.32], [1.0, -0.18], [1.3, -0.34]]] },
  '√': { w: 1.9, s: [[[0, -0.62], [0.22, -0.74], [0.55, 0.04], [0.98, -1.62], [1.8, -1.64]]] },
  'π': { w: 1.3, s: [[[0, -0.95], [0.5, -1.02], [1.15, -1.02]], [[0.35, -1.0], [0.32, -0.45], [0.22, 0]], [[0.85, -1.0], [0.86, -0.3], [1.0, -0.02]]] },
  '≤': { w: 1.25, s: [[[1.05, -1.25], [0.05, -0.78], [1.05, -0.38]], [[0.05, -0.08], [1.05, -0.1]]] },
  '≥': { w: 1.25, s: [[[0.05, -1.25], [1.05, -0.78], [0.05, -0.38]], [[0.05, -0.1], [1.05, -0.08]]] },
  '≠': { w: 1.3, s: [[[0, -0.72], [1.15, -0.74]], [[0, -0.34], [1.15, -0.36]], [[0.85, -1.05], [0.3, 0]]] },
  '∞': { w: 1.9, s: [lem()] },
  'Δ': { w: 1.35, s: [[[0.05, 0], [0.62, -1.55], [1.2, 0], [0.05, 0]]] },
  'θ': { w: 1.0, s: [[[0.45, -1.55], [0.1, -0.9], [0.18, -0.1], [0.5, 0.02], [0.82, -0.6], [0.78, -1.3], [0.45, -1.55]], [[0.12, -0.78], [0.82, -0.78]]] },
  '∑': { w: 1.35, s: [[[1.15, -1.55], [0.1, -1.55], [0.7, -0.78], [0.1, 0], [1.15, 0]]] },
  '₹': { w: 1.25, s: [[[0.05, -1.5], [1.15, -1.5]], [[0.05, -1.1], [1.15, -1.1]], [[0.2, -1.5], [0.85, -1.4], [0.85, -0.85], [0.2, -0.72], [0.95, 0]]] },
  '✓': { w: 1.3, s: [[[0, -0.55], [0.4, -0.05], [1.2, -1.3]]] },
};

/* ---------------------------------------------------------------- Outlines */
// Glyph outlines (opentype.js Font) let every letter instance be reshaped.
const outlineCache = new WeakMap();
function getOutline(font, ch) {
  if (!font) return null;
  let m = outlineCache.get(font);
  if (!m) { m = new Map(); outlineCache.set(font, m); }
  if (m.has(ch)) return m.get(ch);
  let out = null;
  try {
    const g = font.charToGlyph(ch);
    if (g && g.index > 0) {
      const path = g.getPath(0, 0, 1);
      const cmds = path.commands.map((c) => [c.type, c.x1, c.y1, c.x2, c.y2, c.x, c.y]);
      out = { cmds, adv: (g.advanceWidth || font.unitsPerEm * 0.5) / font.unitsPerEm };
    }
  } catch { out = null; }
  m.set(ch, out);
  return out;
}

/* ---------------------------------------------------------------- Fonts */
const coverCache = new Map();
export function hasGlyph(ctx, family, ch) {
  if (ch.charCodeAt(0) < 0x7f) return true;
  const key = family + '|' + ch;
  if (coverCache.has(key)) return coverCache.get(key);
  const w = (fb) => { ctx.font = `60px "${family}", ${fb}`; return ctx.measureText(ch).width; };
  const a = w('monospace'), b = w('serif'), c = w('sans-serif');
  const ok = Math.abs(a - b) < 0.05 && Math.abs(b - c) < 0.05;
  coverCache.set(key, ok);
  return ok;
}
const metricCache = new Map();
export function fontMetrics(ctx, family) {
  if (metricCache.has(family)) return metricCache.get(family);
  ctx.font = `100px "${family}"`;
  const x = ctx.measureText('x');
  const H = ctx.measureText('H');
  const m = {
    xh: (x.actualBoundingBoxAscent || 50) / 100,
    capH: (H.actualBoundingBoxAscent || 70) / 100,
  };
  metricCache.set(family, m);
  return m;
}
export const clearMetricCache = () => { metricCache.clear(); coverCache.clear(); };

/* ---------------------------------------------------------------- Layout */
// Produces pages = [{ ops: [...] }] where ops are glyph / stroke / scribble.
export function layout(doc, cfg, measureCtx) {
  const S = cfg;
  const k = S.humanize; // master amount 0..1.5
  const paper = S.paper;
  const gap = paper.lineGap;
  const top = paper.ruleTop;
  const left = paper.marginLeft;
  const right = PAGE_W - paper.marginRight;
  const bottom = PAGE_H - paper.marginBottom;
  const linesPerPage = Math.floor((bottom - top) / gap) + 1;

  const fam = S.font.family;
  const fm = fontMetrics(measureCtx, fam);
  // normalize: target cap height = paper gap * capRatio * size
  const fontSize = (gap * 0.56 * S.size) / fm.capH;

  const pages = [];
  let page = null, lineIdx = 0, pageNo = 0;
  const newPage = () => {
    page = { ops: [], no: ++pageNo, seed: hashSeed(S.seed, 'page' + pageNo) };
    pages.push(page);
    lineIdx = 0;
    const date = doc.date ?? doc.header?.date;
    if (date && paper.header && paper.style !== 'grid' && (pageNo === 1 || doc.dateOnEveryPage)) {
      const w = shapeWord(String(date).replace(/\s+/g, ' '), {}, 0.92);
      const keep = curInk; if (S.penMode === 'mix') curInk = PENS.secondary;
      emitTok(w, PAGE_W - 132, () => top - gap - 7);
      curInk = keep;
    }
  };
  const rnd = mulberry32(hashSeed(S.seed, 'layout'));
  // pens: the writer switches between blue and black; ops carry their own ink
  const PENS = { blue: S.ink, black: S.ink2 || '#1f1f24', primary: S.ink, secondary: S.ink2 || '#1f1f24' };
  const penOf = (v) => (!v ? null : PENS[String(v).toLowerCase()] || (/^#[0-9a-f]{3,8}$/i.test(v) ? v : null));
  let curInk = null, narrow = false, pencilRule = false;
  const pushOp = (o) => { if (curInk && !o.ink) o.ink = curInk; page.ops.push(o); };

  const ensureLine = () => { if (lineIdx >= linesPerPage) newPage(); };
  const ruleY = (i) => top + i * gap;

  // low-frequency wander for a line
  const makeWander = () => {
    const a1 = rnd() * Math.PI * 2, a2 = rnd() * Math.PI * 2;
    const f1 = 0.008 + rnd() * 0.01, f2 = 0.02 + rnd() * 0.02;
    const amp = S.wander * k;
    const slope = Math.tan((tri(rnd) * 0.55 * S.slope * k) * Math.PI / 180);
    return (x) => amp * (0.9 * Math.sin(x * f1 + a1) + 0.45 * Math.sin(x * f2 + a2)) + (x - left) * slope;
  };

  // Build glyph list for a word: returns { glyphs, width, decor }
  const fallbacks = S.fallbacks || [];
  let wordCount = 0;
  const mood0 = rnd() * 6.28, mood1 = rnd() * 6.28;
  // the writer's own hand: real word and letter sprites cut from their pages
  const HM = S.hand && !S.wordMode ? S.hand : null;
  // capitals/letters never captured, built from the writer's own strokes the way they print them
  const ALIAS = { I: [['l', 1, 0, 0]], K: [['k', 1.12, 0, 0]], U: [['u', 1.4, 0, 0]], X: [['x', 1.4, 0, 0]], M: [['m', 1.3, 0, 0]],
    N: [['n', 1.35, 0, 0]], j: [['J', 0.85, 0, 0.18]], w: [['u', 1, 0, 0], ['u', 1, 0.62, 0]], W: [['u', 1.35, 0, 0], ['u', 1.35, 0.62, 0]],
    T: [['l', 1.02, 0.18, 0], ['-', 1.35, 0, -0.55]],
    // never written on the pages: assembled from the writer's own strokes
    G: [['C', 1, 0, 0], ['-', 1.15, 0.52, -0.04], ['l', 0.38, 0.93, 0.01]],
    H: [['l', 1.05, 0, 0], ['l', 1.05, 1.7, 0], ['-', 1.9, 0.15, -0.1]],
    '?': [['2', 0.8, 0, -0.2], ['.', 1, 0.25, 0.02]] };
  // straight pen strokes for symbols that are just lines (in the writer's ink weight)
  const VEC = new Set(['/', '×', '%']);
  if (HM && !HM.glyphs.q && HM.glyphs.a) VEC.add('q');
  const hasHand = (c) => VEC.has(c) || !!HM.glyphs[c] || (ALIAS[c] && ALIAS[c].every(([b]) => HM.glyphs[b]));
  const lastPick = new Map();
  const recentWords = [];
  const missing = new Set();
  const pick = (key, list) => {
    let i = Math.floor(rnd() * list.length);
    if (list.length > 1 && i === lastPick.get(key)) i = (i + 1 + Math.floor(rnd() * (list.length - 1))) % list.length;
    lastPick.set(key, i);
    return list[i];
  };
  const handWord = (word, style, sizeMul) => {
    const u = (gap / HM.pitch) * S.size * sizeMul * (style.sup || style.sub ? 0.62 : 1); // pt per atlas px
    const kv = k * S.letterVar;
    const rise = style.sup ? -gap * 0.3 : style.sub ? gap * 0.12 : 0;
    const wRise = tri(rnd) * 0.9 * k + rise;
    const wTilt = Math.tan((tri(rnd) * 0.35 * kv) * Math.PI / 180);
    const press = 1 - rnd() * 0.08 * S.pressure * k;
    const mk1 = (rec, dx) => ({
      t: 'img', src: rec, u: u * (1 + tri(rnd) * 0.03 * kv), top: rec[4] * HM.pitch,
      dx, dy: wRise + dx * wTilt + tri(rnd) * 0.06 * kv, rot: tri(rnd) * 0.8 * kv * Math.PI / 180,
      a: Math.min(1, press + tri(rnd) * 0.04 * k),
    });
    // numbers are always written digit by digit (whole-number cuts from the pages carry merged zeros and underlines)
    // trailing punctuation is never taken from a whole-word cut (cleanup can lose the dot): bare word + the writer's own marks
    const tm = /^(.*?[^.,:;!?])([.,:;!?]+)$/.exec(word);
    const stem = tm ? tm[1] : word, tail = tm ? tm[2] : '';
    const isNum = /^[\d.,%()+\-=\/:]+$/.test(stem);
    const variants = isNum || (tail && !Array.from(tail).every((c) => HM.glyphs[c])) ? null : HM.words[stem];
    const seen = recentWords.filter((w) => w === stem).length;
    recentWords.push(stem); if (recentWords.length > 60) recentWords.shift();
    if (variants && !(variants.length === 1 && seen > 0 && rnd() < 0.6)) {
      const rec = pick('w:' + stem, variants);
      const glyphs = [mk1(rec, 0)];
      let w = rec[2] * u;
      for (const c of tail) {
        const pr = pick('g:' + c, HM.glyphs[c]);
        const g = mk1(pr, w + HM.pitch * u * 0.03); glyphs.push(g);
        w += HM.pitch * u * 0.03 + (pr[2] - (pr[5] || 0) - (pr[6] || 0)) * g.u;
      }
      return { glyphs, width: w, style, sizeMul, decor: style.underline || style.strike ? [{ x0: 0, x1: rec[2] * u, underline: style.underline, strike: style.strike, mul: sizeMul }] : [] };
    }
    if (!Array.from(word).every(hasHand)) return null;
    const glyphs = [];
    let x = 0;
    const pp = HM.pitch * u;                         // one line pitch, in pt
    const sw = pp * 0.058 * (0.95 + rnd() * 0.1);    // pen stroke width
    const ln = (pts, dx) => ({ t: 'ln', pts: pts.map(([a, b]) => [a * pp + tri(rnd) * 0.008 * pp, b * pp + tri(rnd) * 0.008 * pp]), w: sw, a: Math.min(1, press + 0.02), dx, dy: wRise + dx * wTilt });
    for (const ch of word) {
      let adv = 0;
      if (ch === '/' && !HM.glyphs['/']) {
        glyphs.push(ln([[0.02, 0.05], [0.17, -0.3], [0.33, -0.68]], x)); adv = 0.36 * pp;
      } else if (ch === '×' && !HM.glyphs['×']) {
        glyphs.push(ln([[0.02, -0.1], [0.28, -0.4]], x), ln([[0.03, -0.41], [0.29, -0.09]], x)); adv = 0.32 * pp;
      } else if (ch === 'q' && !HM.glyphs.q) {
        // the writer's own a, with a straight descender down its right side
        const rec = pick('g:a', HM.glyphs.a);
        const g = mk1(rec, x); glyphs.push(g);
        const core = (rec[2] - (rec[5] || 0) - (rec[6] || 0)) * g.u;
        const rx = core / pp - 0.03;
        glyphs.push(ln([[rx, -0.36], [rx - 0.01, -0.05], [rx - 0.03, 0.3]], x));
        adv = core;
      } else if (ch === '%' && !HM.glyphs['%']) {
        const o = HM.glyphs.o || HM.glyphs['0'];
        const small = (dx, lift) => { const g = mk1(pick('g:o', o), dx); g.u *= 0.42; g.top = (o[0][4] * HM.pitch + o[0][3]) / 0.42 * 0 + g.top; g.dy += lift * pp; return g; };
        if (o) { glyphs.push(small(x, -0.36)); glyphs.push(small(x + 0.3 * pp, 0.0)); }
        glyphs.push(ln([[0.04, 0.03], [0.2, -0.3], [0.36, -0.64]], x + 0.04 * pp));
        adv = 0.5 * pp;
      } else if (HM.glyphs[ch]) {
        const rec = pick('g:' + ch, HM.glyphs[ch]);
        const g = mk1(rec, x);
        glyphs.push(g);
        adv = (rec[2] - (rec[5] || 0) - (rec[6] || 0)) * g.u;
      } else {
        // composite: parts placed relative to the first part's width; scale keeps the baseline
        let w0 = 0;
        for (const [b, sc, ox, oy, rt] of ALIAS[ch]) {
          const rec = pick('g:' + b, HM.glyphs[b]);
          const g = mk1(rec, 0);
          g.u *= sc;
          const bottom = (rec[4] * HM.pitch + rec[3]) * (g.u / sc);
          g.top = (bottom - rec[3] * g.u) / g.u; // same bottom line, taller upward
          const core = (rec[2] - (rec[5] || 0) - (rec[6] || 0)) * g.u;
          if (!w0) w0 = core;
          g.dx = x + ox * w0;
          g.dy += oy * gap;
          if (rt) { g.rot = (g.rot || 0) + rt; g.dx += Math.sin(rt) * rec[3] * g.u * 0.1; }
          adv = Math.max(adv, ox * w0 + core + (rt ? Math.sin(rt) * rec[3] * g.u * 0.55 : 0));
          glyphs.push(g);
        }
      }
      const lastRec = glyphs[glyphs.length - 1]?.src;
      const joined = lastRec && (lastRec[6] || 0) > 0;
      x += adv + (joined ? tri(rnd) * 0.008 : 0.015 + tri(rnd) * 0.025 * S.spacingVar * k) * HM.pitch * u + S.tracking * 0.5;
    }
    return { glyphs, width: x, style, sizeMul, decor: style.underline || style.strike ? [{ x0: 0, x1: x, underline: style.underline, strike: style.strike, mul: sizeMul }] : [] };
  };
  const shapeWord = (word, style, sizeMul = 1) => {
    if (HM && (word === 'x' || word === 'X') && S.mathX !== false) word = '×';
    if (HM) {
      const hw = handWord(word, style, sizeMul);
      if (hw) return hw;
      // mixed: write what we have from the hand, font only for characters never captured
      const parts = [];
      let run = '';
      for (const ch of word) {
        if (hasHand(ch)) run += ch;
        else { if (run) parts.push(run); run = ''; parts.push({ font: ch }); missing.add(ch); }
      }
      if (run) parts.push(run);
      if (parts.some((p) => typeof p === 'string')) {
        let out = null;
        for (const p of parts) {
          const t = typeof p === 'string' ? handWord(p, style, sizeMul) : shapeFont(p.font, style, sizeMul);
          out = out ? glue(out, t) : t;
        }
        return out;
      }
    }
    return shapeFont(word, style, sizeMul);
  };
  const shapeFont = (word, style, sizeMul = 1) => {
    const glyphs = [];
    let x = 0;
    const kv = k * S.letterVar;
    // slow drift of "mood": stretches of neater and messier writing
    wordCount++;
    const mood = 1 + 0.35 * Math.sin(wordCount * 0.045 + mood0) * Math.sin(wordCount * 0.013 + mood1);
    const kvm = kv * mood;
    // per-word character: size, slant, rise and tilt
    const wSize = 1 + tri(rnd) * 0.07 * kvm;
    const wSlant = tri(rnd) * 3.2 * kvm;
    const wRise = tri(rnd) * 1.1 * k * mood;
    const wTilt = Math.tan((tri(rnd) * 1.6 * kvm) * Math.PI / 180);
    const press = 1 - rnd() * 0.1 * S.pressure * k;
    const chars = Array.from(word);
    const useOutline = !!S.outline && !S.wordMode;
    const units = S.wordMode && chars.every((c) => hasGlyph(measureCtx, fam, c)) ? [word] : chars;
    for (const ch of units) {
      const fs = fontSize * sizeMul * wSize * (1 + tri(rnd) * 0.05 * kvm);
      const g = {
        t: 'g', ch, fs,
        dx: x,
        dy: tri(rnd) * 0.6 * kvm + wRise + (style.sup ? -fontSize * 0.42 : style.sub ? fontSize * 0.18 : 0),
        rot: tri(rnd) * 2.4 * kvm * Math.PI / 180,
        skew: (S.slant + wSlant + tri(rnd) * 2.6 * kvm) * Math.PI / 180,
        sx: (S.widthScale ?? 1) * (1 + tri(rnd) * 0.06 * kvm),
        a: Math.min(1, press + tri(rnd) * 0.05 * k),
        wt: S.penWeight * (0.75 + rnd() * 0.5) * (style.bold ? 1.8 : 1),
      };
      let w;
      const O = useOutline && ch.length === 1 && ch !== ' ' ? getOutline(S.outline, ch) : null;
      if (O) {
        // unique shape: smooth displacement field + independent ascender/descender/x-height scaling
        const amp = 0.032 * kvm;
        const f1 = 5 + rnd() * 5, f2 = 6 + rnd() * 6, f3 = 5 + rnd() * 5, f4 = 6 + rnd() * 6;
        const p1 = rnd() * 6.28, p2 = rnd() * 6.28, p3 = rnd() * 6.28, p4 = rnd() * 6.28;
        const xh = fm.xh;
        const asc = tri(rnd) * 0.12 * kvm, desc = tri(rnd) * 0.14 * kvm, body = tri(rnd) * 0.06 * kvm;
        const map = (px, py) => {
          if (px == null) return [px, py];
          let y = py;
          if (y < -xh) y = -xh * (1 + body) + (y + xh) * (1 + asc);
          else if (y < 0) y = y * (1 + body);
          else y = y * (1 + desc);
          const X = px + amp * (Math.sin(y * f1 + p1) + 0.5 * Math.sin((px * 0.7 + y) * f2 + p2));
          const Y = y + amp * (Math.sin(px * f3 + p3) + 0.5 * Math.sin((px - y * 0.6) * f4 + p4));
          return [X, Y];
        };
        g.t = 'o';
        g.cmds = O.cmds.map(([t, x1, y1, x2, y2, px, py]) => {
          const [a1, b1] = map(x1, y1), [a2, b2] = map(x2, y2), [a3, b3] = map(px, py);
          return [t, a1, b1, a2, b2, a3, b3];
        });
        // pressure gradient direction and a rare ink blob where the pen lands
        g.pg = [rnd() * 6.28, 0.78 + rnd() * 0.2];
        g.tip = Math.max(0, S.tip ?? 0) * (0.8 + rnd() * 0.4);
        g.blob = rnd() < 0.07 * S.inkTexture ? 0.028 + rnd() * 0.03 : 0;
        w = O.adv * fs;
      } else if (ch.length === 1 && !hasGlyph(measureCtx, fam, ch)) {
        const shape = SHAPES[ch];
        const alt = !shape && fallbacks.find((f) => hasGlyph(measureCtx, f, ch));
        if (shape) {
          const u = fm.xh * fs;
          g.t = 's'; g.u = u;
          g.strokes = shape.s.map((st) => st.map(([px, py]) => [px + tri(rnd) * 0.05, py + tri(rnd) * 0.05]));
          w = shape.w * u + fs * 0.08;
        } else if (alt) {
          g.fam = alt;
          measureCtx.font = `${fs}px "${alt}"`;
          w = measureCtx.measureText(ch).width;
        }
      }
      if (w == null) {
        measureCtx.font = `${fs}px "${fam}"`;
        w = measureCtx.measureText(ch).width;
      }
      g.dy += g.dx * wTilt;
      glyphs.push(g);
      // rhythm: letters sometimes crowd or touch, sometimes open up
      x += w * g.sx + (S.tracking + tri(rnd) * 0.45 * k * S.spacingVar * mood) * sizeMul;
    }
    const decor = style.underline || style.strike ? [{ x0: 0, x1: x, underline: style.underline, strike: style.strike, mul: sizeMul }] : [];
    return { glyphs, width: x, style, sizeMul, decor };
  };
  // whitener: the wrong word lies under a dab of correction fluid
  const useWhitener = () => S.correctionStyle === 'whitener' || (S.correctionStyle !== 'scribble' && rnd() < 0.5);
  const toWhiteout = (tok, rewrite) => {
    const under = tok.glyphs.map((g) => ({ ...g, layer: 'under' }));
    let width = tok.width, over = [];
    if (rewrite) {
      const off = tri(rnd) * 1.5;
      over = rewrite.glyphs.map((g) => ({ ...g, dx: g.dx + off, dy: g.dy - 0.6 - rnd() * 1.2, layer: 'over' }));
      width = Math.max(width, rewrite.width + off);
    }
    const decor = (tok.decor || []).filter((d) => !d.strike);
    decor.push({ x0: -1.2 - rnd() * 2.5, x1: tok.width + 1 + rnd() * 3.5, whiteout: true, mul: tok.sizeMul });
    return { glyphs: under.concat(over), width, style: tok.style, sizeMul: tok.sizeMul, decor };
  };
  const misspell = (w) => {
    const a = Array.from(w);
    if (a.length < 3) return w + a[a.length - 1];
    const i = 1 + Math.floor(rnd() * (a.length - 2));
    if (rnd() < 0.5) [a[i], a[i + 1]] = [a[i + 1] ?? a[i], a[i]];
    else a.splice(i, 1);
    return a.join('');
  };
  // join two tokens written without a space between them (e.g. "(1.10)" + "^3")
  const glue = (a, b) => ({
    glyphs: a.glyphs.concat(b.glyphs.map((g) => ({ ...g, dx: g.dx + a.width }))),
    decor: a.decor.concat(b.decor.map((d) => ({ ...d, x0: d.x0 + a.width, x1: d.x1 + a.width }))),
    width: a.width + b.width, style: a.style, sizeMul: a.sizeMul,
  });
  // write a token at x on a line whose baseline is yAt(x)
  const emitTok = (t, x, yAt) => {
    // a word is written along one straight local line: the line's wander moves whole words, never letters inside one
    const w_ = Math.max(1, t.width || 0), ya = yAt(x), yb = yAt(x + w_);
    const ws = Math.max(-0.02, Math.min(0.02, (yb - ya) / w_));
    const placed = [];
    for (const g of t.glyphs) {
      const gx = x + g.dx;
      const op = { ...g, x: gx, y: ya + (gx - x) * ws + g.dy };
      pushOp(op); placed.push(op);
    }
    const yLine = (px) => ya + (px - x) * ws;     // the word's own straight line
    // the ink a selection covers: where each placed letter image actually lands
    const inkBox = (ops) => {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const o of ops) {
        if (o.t !== 'img') continue;
        const lp = o.src[5] || 0, a0 = o.x - lp * o.u, b0 = o.y + o.top * o.u;
        x0 = Math.min(x0, a0); x1 = Math.max(x1, a0 + o.src[2] * o.u);
        y0 = Math.min(y0, b0); y1 = Math.max(y1, b0 + o.src[3] * o.u);
      }
      return x1 > x0 ? { x0, x1, y0, y1 } : null;
    };
    for (const d of t.decor || []) {
      if (d.underline) pushUnderline(x + d.x0, x + d.x1, yAt, d.mul);
      if (d.strike) {
        const box = inkBox(placed.filter((o) => o.x >= x + d.x0 - 1 && o.x <= x + d.x1 + 1));
        pushScribble(x + d.x0, x + d.x1, box ? yLine : yAt, d.mul, box);
      }
      const under = d.whiteout ? placed.filter((o) => o.layer === 'under' && o.t === 'img') : [];
      const ub = under.length ? inkBox(under) : null;
      if (ub) {
        // select the wrong word's ink, grow the selection, fill it with fluid
        pushOp({ t: 'wo', ink: under.map((o) => ({ src: o.src, x: o.x, y: o.y, u: o.u, top: o.top, rot: o.rot || 0 })),
          box: ub, R: gap * (0.13 + rnd() * 0.04), seed: (rnd() * 1e9) | 0 });
      } else if (d.whiteout) {
        const x1 = x + d.x0, x2 = x + d.x1;
        const ym = yAt((x1 + x2) / 2);
        pushOp({ t: 'wo', x1, x2, y: ym, h: fontSize * (0.78 + rnd() * 0.3) * (d.mul || 1), seed: (rnd() * 1e9) | 0 });
      }
    }
  };

  const spaceW = () => {
    measureCtx.font = `${fontSize}px "${fam}"`;
    const base = measureCtx.measureText(' ').width || fontSize * 0.28;
    return base * S.wordGap * (1 + tri(rnd) * 0.32 * k * S.spacingVar);
  };

  // tokens: words with style, built from inline runs
  const tokenize = (text, sizeMul = 1) => {
    const out = [];
    for (const run of parseInline(text)) {
      const mul = sizeMul * (run.sup || run.sub ? 0.62 : 1);
      const parts = run.text.split(/(\s+)/);
      parts.forEach((p, pi) => {
        if (!p) return;
        if (/^\s+$/.test(p)) { out.push({ space: true }); return; }
        // a whole phrase written wrong, painted out in one long sweep, then written again
        if (!narrow && !run.strike && !run.sup && !run.sub && S.corrections > 0 && S.correctionStyle !== 'scribble' && rnd() < 0) { // phrase wipes disabled
          const words = parts.slice(pi).filter((q) => q && !/^\s+$/.test(q)).slice(0, 2 + Math.floor(rnd() * 4));
          if (words.length >= 2) {
            let ph = null;
            words.forEach((q, qi) => {
              const t = shapeWord(qi === words.length - 1 ? misspell(q) : q, run, mul);
              ph = ph ? glue(glue(ph, { glyphs: [], decor: [], width: spaceW() }), t) : t;
            });
            out.push(toWhiteout(ph, null), { space: true });
          }
        }
        // natural correction: occasionally start a word, scratch it, rewrite
        if (!run.strike && !run.sup && !run.sub && p.length > 3 && rnd() < S.corrections * 0.02) {
          if (useWhitener()) {
            const wrong = shapeWord(misspell(p), run, mul);
            const right = shapeWord(p, run, mul);
            const last = out[out.length - 1];
            const how = narrow ? 0 : rnd();
            if (how < 0.4) {
              // painted over, corrected on top of the dried fluid
              const tokW = toWhiteout(wrong, right);
              if (last && !last.space) out[out.length - 1] = glue(last, tokW); else out.push(tokW);
            } else {
              // painted over and left; the right word follows after it
              const tokW = toWhiteout(how < 0.75 ? wrong : shapeWord(p.slice(0, 1 + Math.floor(rnd() * (p.length - 1))), run, mul), null);
              if (last && !last.space) out[out.length - 1] = glue(last, tokW); else out.push(tokW);
              out.push({ space: true }, right);
            }
            return;
          }
          if (narrow) { const tokW = toWhiteout(shapeWord(misspell(p), run, mul), shapeWord(p, run, mul)); const last = out[out.length - 1]; if (last && !last.space) out[out.length - 1] = glue(last, tokW); else out.push(tokW); return; }
          const cut = 1 + Math.floor(rnd() * Math.min(3, p.length - 2));
          out.push({ ...shapeWord(p.slice(0, cut), { ...run, strike: true }, mul) });
          out.push({ space: true });
        }
        let tok = shapeWord(p, run, mul);
        if (run.strike && useWhitener()) tok = toWhiteout(tok, null);
        const last = out[out.length - 1];
        if (last && !last.space) out[out.length - 1] = glue(last, tok);
        else out.push(tok);
      });
    }
    // attach "glue" flag: sup/sub runs stick to the preceding word
    return out;
  };

  // wrap tokens into lines of width maxW
  const wrap = (tokens, maxW, firstIndent = 0) => {
    const lines = [];
    let cur = [], w = firstIndent, pendingSpace = 0;
    for (const t of tokens) {
      if (t.space) { if (cur.length) pendingSpace = spaceW(); continue; }
      const add = (cur.length ? pendingSpace : 0) + t.width;
      if (cur.length && w + add > maxW) {
        lines.push(cur); cur = []; w = 0; pendingSpace = 0;
      }
      cur.push({ tok: t, gapBefore: cur.length ? pendingSpace : 0 });
      w += (cur.length > 1 ? pendingSpace : 0) + t.width;
      pendingSpace = 0;
    }
    if (cur.length) lines.push(cur);
    return lines;
  };
  const lineWidth = (ln) => ln.reduce((s, it) => s + it.gapBefore + it.tok.width, 0);

  // place a wrapped line on current rule
  const placeLine = (ln, x0, opts = {}) => {
    ensureLine();
    const base = ruleY(lineIdx) - paper.lift * gap;
    const wander = makeWander();
    let x = x0 + rnd() * 2.6 * k * S.marginVar;
    const yAt = (px) => base + wander(px);
    for (const it of ln) {
      x += it.gapBefore;
      emitTok(it.tok, x, yAt);
      x += it.tok.width;
    }
    if (opts.underline) pushUnderline(x0, x, (px) => base + wander(px), 1, true);
    lineIdx++;
    return x;
  };

  const pushUnderline = (x1, x2, yAt, mul = 1, long = false) => {
    const pts = [];
    const y0 = 2.4 * mul + rnd() * 0.8;
    const ext = long ? 4 + rnd() * 6 : 1;
    const n = Math.max(4, Math.round((x2 - x1) / 18));
    for (let i = 0; i <= n; i++) {
      const px = x1 - ext + (x2 - x1 + ext * 1.6) * (i / n);
      pts.push([px, yAt(px) + y0 + tri(rnd) * 0.45 * k + (i / n) * tri(rnd) * 0.8]);
    }
    pushOp({ t: 'path', pts, w: 1.0 + S.penWeight, a: 0.92 });
  };

  const pushScribble = (x1, x2, yAt, mul = 1, box = null) => {
    // every cross-out is a little different: scratch, coil, hatching, a dense blot; a lone strike-through is rare
    // with an ink box it covers the word's real ink: from the line up to its tallest letter
    const h = box ? Math.max(fontSize * 0.45 * mul, (yAt((box.x0 + box.x1) / 2) - box.y0) * (0.92 + rnd() * 0.1)) : fontSize * (0.55 + rnd() * 0.15) * mul;
    if (box) { x1 = Math.min(x1, box.x0); x2 = Math.max(x2, box.x1); }
    if (box && HM && HM.scribbles && HM.scribbles.length) {
      // a real scratch-out, the one whose shape best fits the selection, stretched over it (at most 1.5x out of shape)
      const L = x1 - 0.8 - rnd() * 1.2, R = x2 + 0.6 + rnd() * 1.6, want = (R - L) / h;
      const cands = HM.scribbles.map((rec) => [Math.abs(Math.log((rec[2] / rec[3]) / want)) + rnd() * 0.25, rec]).sort((a, b) => a[0] - b[0]);
      const rec = cands[0][1];
      const u = h * (1.02 + rnd() * 0.12) / rec[3];
      let sx = (R - L) / (rec[2] * u);
      sx = Math.max(1 / 1.5, Math.min(1.5, sx));
      const mid = (L + R) / 2, yc = yAt(mid) - h * 0.5 + tri(rnd) * h * 0.05;
      pushOp({ t: 'img', src: rec, u, sx, top: 0, x: mid - rec[2] * u * sx / 2, y: yc - rec[3] * u / 2,
        rot: tri(rnd) * 0.02, a: 0.95 + rnd() * 0.05 });
      return;
    }
    const w = 1.2 + S.penWeight * 1.1 + rnd() * 0.5;
    const pick = rnd();
    const style = pick < 0.4 ? 'zig' : pick < 0.68 ? 'coil' : pick < 0.82 ? 'blot' : pick < 0.94 ? 'hatch' : 'strike';
    const len = x2 - x1;
    const L = x1 - 1 - rnd() * 1.5, R = x2 + 0.5 + rnd() * 2;
    if (style === 'zig' || style === 'blot') {
      const passes = style === 'blot' ? 3 : 1 + (rnd() < 0.6 ? 1 : 0);
      for (let pass = 0; pass < passes; pass++) {
        const pts = [];
        const step = (style === 'blot' ? 1.0 : 1.4) + rnd() * (style === 'blot' ? 0.5 : 1.4);
        const loops = Math.max(4, Math.round((R - L) / step));
        const tilt = tri(rnd) * 0.25;
        const hi = 0.7 + rnd() * 0.35, lo = rnd() * 0.18;
        for (let i = 0; i <= loops; i++) {
          const t = pass % 2 ? 1 - i / loops : i / loops;
          const px = L + (R - L) * t + tri(rnd) * 0.8;
          const up = i % 2 === 0;
          const yy = up ? h * (hi + tri(rnd) * 0.15) : h * (lo + rnd() * 0.12);
          pts.push([px + (up ? 0.8 : -0.8), yAt(px) - yy - (px - L) * tilt * 0.1]);
        }
        pushOp({ t: 'path', pts, w: w * (style === 'blot' ? 1.25 : 1), a: 0.95, sharp: true });
      }
    } else if (style === 'coil') {
      // cursive loops rolled along the word
      const pts = [];
      const r0 = h * (0.3 + rnd() * 0.12), adv = r0 * (0.55 + rnd() * 0.35);
      const turns = Math.max(3, Math.round((R - L) / adv));
      const cy = h * (0.42 + tri(rnd) * 0.08);
      for (let i = 0; i <= turns * 10; i++) {
        const t = i / 10, an = t * Math.PI * 2;
        const px = L + t * adv + Math.cos(an) * r0 * 0.6;
        pts.push([px, yAt(px) - cy - Math.sin(an) * r0 * (0.9 + tri(rnd) * 0.15)]);
      }
      pushOp({ t: 'path', pts, w: w * 0.85, a: 0.95 });
    } else if (style === 'strike') {
      const n = rnd() < 0.55 ? 1 : 2;
      for (let j = 0; j < n; j++) {
        const yy = h * (0.38 + j * 0.2 + tri(rnd) * 0.08), sl = tri(rnd) * 1.4;
        const pts = [];
        const m = Math.max(3, Math.round(len / 12));
        for (let i = 0; i <= m; i++) { const px = L + (R - L) * i / m; pts.push([px, yAt(px) - yy - sl * (i / m - 0.5) + tri(rnd) * 0.3]); }
        pushOp({ t: 'path', pts, w: w * (0.9 + rnd() * 0.3), a: 0.95 });
      }
    } else {
      const pts = [];
      const step = 2.2 + rnd() * 1.6, n = Math.max(3, Math.round((R - L) / step));
      for (let i = 0; i <= n; i++) {
        const px = L + (R - L) * i / n;
        pts.push([px - h * 0.25, yAt(px) - h * 0.05], [px + h * 0.25, yAt(px) - h * 0.95]);
      }
      pushOp({ t: 'path', pts, w: w * 0.8, a: 0.94, sharp: true });
    }
  };

  const pushRuled = (x1, y1, x2, y2, ruler = false) => {
    // hand-ruled line: nearly straight, small bow + overshoot (with a ruler: straight, slight lean)
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (ruler) {
      const lean = tri(rnd) * 1.2 * k;
      const o1 = rnd() * 2.5, o2 = rnd() * 3;
      const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
      const pts = [];
      const n = Math.max(3, Math.round(len / 40));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const px = x1 - ux * o1 + (x2 - x1 + ux * (o1 + o2)) * t + (uy ? lean * t : 0);
        const py = y1 - uy * o1 + (y2 - y1 + uy * (o1 + o2)) * t + (ux ? lean * t * 0.4 : 0);
        pts.push([px + tri(rnd) * 0.05, py + tri(rnd) * 0.05]);
      }
      pushOp(pencilRule ? { t: 'path', pts, w: 2.3 + rnd() * 0.3, a: 0.86 + rnd() * 0.08, pencil: true, sharp: true }
        : { t: 'path', pts, w: 0.95 + S.penWeight * 0.6, a: 0.92, dark: true });
      return;
    }
    const over = 1 + rnd() * 3;
    const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    const ax = x1 - ux * over * rnd(), ay = y1 - uy * over * rnd();
    const bx = x2 + ux * over * rnd(), by = y2 + uy * over * rnd();
    const bow = tri(rnd) * 0.9 * k;
    const pts = [];
    const n = Math.max(3, Math.round(len / 25));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const b = Math.sin(t * Math.PI) * bow;
      pts.push([ax + (bx - ax) * t - uy * b + tri(rnd) * 0.12, ay + (by - ay) * t + ux * b + tri(rnd) * 0.12]);
    }
    pushOp({ t: 'path', pts, w: 1.05 + S.penWeight * 0.8, a: 0.9 });
  };

  const textWidthAvail = right - left;
  newPage();

  /* ----------------------------- blocks */
  const blocks = Array.isArray(doc.blocks) ? doc.blocks : [];
  for (const b of blocks) {
    const type = (b.type || 'paragraph').toLowerCase();
    const autoBlack = S.penMode === 'mix' && ['heading', 'title', 'fields'].includes(type);
    curInk = penOf(b.pen) || (autoBlack ? PENS.secondary : null);
    if (type === 'pagebreak') { if (lineIdx > 0) newPage(); continue; }
    if (type === 'spacer') { lineIdx += Math.max(1, b.lines | 0 || 1); if (lineIdx >= linesPerPage) newPage(); continue; }

    if (type === 'heading' || type === 'title') {
      const level = b.level || (type === 'title' ? 1 : 2);
      const prev = blocks[blocks.indexOf(b) - 1];
      const before = b.spaceBefore ?? (level >= 2 && prev && !['spacer', 'pagebreak', 'heading', 'title', 'fields'].includes(prev.type) ? 1 : 0);
      if (lineIdx > 0) lineIdx += before;
      const mul = level === 1 ? 1.12 : 1.02;
      const align = b.align || (level === 1 ? 'center' : 'left');
      const lines = wrap(tokenize(b.text, mul), textWidthAvail);
      for (const ln of lines) {
        const w = lineWidth(ln);
        const x0 = align === 'center' ? left + (textWidthAvail - w) / 2 : align === 'right' ? right - w : left + (b.indent || 0) * gap;
        placeLine(ln, x0, { underline: b.underline });
      }
      continue;
    }

    if (type === 'fields') {
      const items = b.items || [];
      const perLine = b.perLine || items.length;
      for (let i = 0; i < items.length; i += perLine) {
        const chunk = items.slice(i, i + perLine);
        const colW = textWidthAvail / chunk.length;
        ensureLine();
        const base = ruleY(lineIdx) - paper.lift * gap;
        const wander = makeWander();
        chunk.forEach((f, ci) => {
          const sep = f.sep ?? b.sep ?? ' : ';
          const txt = (f.label ? f.label + sep : '') + (f.value ?? '');
          const toks = tokenize(txt);
          let x = left + ci * colW + rnd() * 2 * k;
          for (const t of toks) {
            if (t.space) { x += spaceW(); continue; }
            emitTok(t, x, (px) => base + wander(px));
            x += t.width;
          }
        });
        lineIdx++;
      }
      continue;
    }

    if (type === 'list') {
      const items = b.items || [];
      const style = b.style || 'number';
      items.forEach((item, n) => {
        const marker = style === 'bullet' ? '•' : style === 'dash' ? '-' : style === 'roman' ? toRoman(n + 1) + ')' : style === 'alpha' ? String.fromCharCode(97 + n) + ')' : (n + 1) + '.';
        const indent = (b.indent ?? 0.4) * gap;
        const markTok = shapeWord(marker, {});
        const hang = Math.max(markTok.width + spaceW(), gap * 0.9);
        const lines = wrap(tokenize(item), textWidthAvail - indent - hang);
        lines.forEach((ln, li) => {
          const x0 = left + indent + hang;
          if (li === 0) { ln = [{ tok: markTok, gapBefore: 0 }, { tok: { glyphs: [], decor: [], width: 0, style: {} }, gapBefore: hang - markTok.width }, ...ln]; placeLine(ln, left + indent); }
          else placeLine(ln, x0);
        });
      });
      continue;
    }

    if (type === 'equation') {
      const align = b.align || 'left';
      const lines = wrap(tokenize(b.text), textWidthAvail);
      for (const ln of lines) {
        const w = lineWidth(ln);
        const ind = (b.indent ?? 1) * gap;
        const x0 = align === 'center' ? left + (textWidthAvail - w) / 2 : align === 'right' ? right - w - gap * 0.5 : left + ind;
        placeLine(ln, x0);
      }
      continue;
    }

    if (type === 'table') {
      layoutTable(b);
      continue;
    }

    // paragraph (default)
    {
      const indent = (b.indent ?? 0) * gap;
      const align = b.align || 'left';
      const lines = wrap(tokenize(b.text), textWidthAvail, indent);
      lines.forEach((ln, li) => {
        const w = lineWidth(ln);
        const x0 = align === 'center' ? left + (textWidthAvail - w) / 2 : align === 'right' ? right - w : left + (li === 0 ? indent : 0);
        placeLine(ln, x0);
      });
    }
  }

  function layoutTable(b) {
    const cols = b.columns || [];
    const rows = b.rows || [];
    const ncol = Math.max(cols.length, ...rows.map((r) => r.length), 1);
    const x1 = left + (b.inset ?? 0.3) * gap;
    const x2 = right - (b.insetRight ?? 0.1) * gap;
    const W = x2 - x1;
    // column widths: explicit fractions or by content length
    let fr = b.widths;
    if (!Array.isArray(fr) || fr.length !== ncol) {
      fr = Array.from({ length: ncol }, (_, c) => {
        const lens = [cols[c], ...rows.map((r) => r[c])].map((v) => String(v ?? '').length);
        return Math.max(4, Math.min(40, Math.max(...lens))) + 3;
      });
    }
    const sum = fr.reduce((a, v) => a + v, 0);
    const cw = fr.map((v) => (v / sum) * W);
    const cx = [x1];
    cw.forEach((w, i) => cx.push(cx[i] + w));
    const pad = gap * 0.28;
    const aligns = b.align || [];
    // the writer's way: rows sit on the printed rules; only column lines are ruled.
    // 'pencil' = the writer's register tables: a full grid ruled in dark pencil, a blank row under the header
    // 'ledger' = column dividers only; 'box' = also top line, side borders and a line under the header; 'grid' = every row
    const frame = b.frame || S.tableStyle || 'pencil';
    const pencil = frame === 'pencil';
    const headerGap = b.headerGap ?? (frame === 'box' || pencil);
    const rowLines = b.rowLines ?? (frame === 'grid' || pencil);

    // a segment = rows drawn on one page; borders drawn per segment
    let segTop = null; // rule index of top border
    let segRowBounds = [];
    const startSeg = () => {
      ensureLine();
      segTop = lineIdx; // top border on the rule above first text row
      segRowBounds = [];
    };
    const closeSeg = () => {
      if (segTop == null) return;
      const yTop = ruleY(segTop - 1) + gap * 0.12;
      const yBot = ruleY(lineIdx - 1) + gap * 0.05;
      const ruler = frame !== 'grid';
      pencilRule = pencil;
      if (frame !== 'ledger') pushRuled(cx[0], yTop, cx[ncol], yTop, ruler);
      if (frame === 'grid' || pencil) pushRuled(cx[0], yBot, cx[ncol], yBot, ruler);
      const c0 = frame === 'ledger' ? 1 : 0, c1 = frame === 'ledger' ? ncol - 1 : ncol;
      for (let c = c0; c <= c1; c++) pushRuled(cx[c], yTop, cx[c], yBot, ruler);
      segRowBounds.forEach((ri, n) => {
        if (ri >= lineIdx - 1) return;
        if (frame === 'grid' || pencil || (frame === 'box' && n === 0)) { const y = ruleY(ri) + gap * 0.05; pushRuled(cx[0], y, cx[ncol], y, ruler); }
      });
      pencilRule = false;
      segTop = null;
    };
    const writeRow = (cells, isHeader) => {
      const cellLines = cells.map((v, c) => wrap(tokenize(String(v ?? ''), isHeader ? 1.0 : 1), cw[c] - pad * 2));
      const h = Math.max(1, ...cellLines.map((l) => l.length));
      if (segTop == null) startSeg();
      if (lineIdx + h > linesPerPage) { closeSeg(); newPage(); lineIdx = Math.max(lineIdx, 1); startSeg(); }
      for (let r = 0; r < h; r++) {
        const base = ruleY(lineIdx) - paper.lift * gap;
        const wander = makeWander();
        cellLines.forEach((lines, c) => {
          const ln = lines[r];
          if (!ln) return;
          const w = lineWidth(ln);
          const al = aligns[c] || (isHeader ? 'center' : 'left');
          let x = al === 'center' ? cx[c] + (cw[c] - w) / 2 : al === 'right' ? cx[c + 1] - pad - w : cx[c] + pad;
          x += tri(rnd) * 1.2 * k;
          for (const it of ln) {
            x += it.gapBefore;
            emitTok(it.tok, x, (px) => base + wander(px));
            x += it.tok.width;
          }
        });
        lineIdx++;
      }
      return h;
    };
    // top border needs a free rule above: if at very first line of page, skip one
    if (lineIdx === 0) lineIdx = 1;
    startSeg();
    if (cols.length) {
      const keepInk = curInk;
      if (S.penMode === 'mix' && !b.pen) curInk = PENS.secondary;
      narrow = true; writeRow(cols, true); narrow = false;
      curInk = keepInk;
      segRowBounds.push(lineIdx - 1);
      if (headerGap) { lineIdx++; if (lineIdx >= linesPerPage) { closeSeg(); newPage(); lineIdx = 1; startSeg(); } else if (pencil) segRowBounds.push(lineIdx - 1); }
    }
    rows.forEach((r, i) => {
      narrow = true; writeRow(r, false); narrow = false;
      if (rowLines && i < rows.length - 1) segRowBounds.push(lineIdx - 1);
    });
    // fix: header separator always, row separators only if rowLines
    closeSeg();
    lineIdx++; // breathing room after table
  }

  return { pages, fontSize, linesPerPage, missing: [...missing] };
}

function toRoman(n) {
  const m = [[10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  let s = '';
  for (const [v, r] of m) while (n >= v) { s += r; n -= v; }
  return s;
}

/* ---------------------------------------------------------------- Render */
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rgbOf = (hex) => { const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? [...h].map((c) => c + c).join('') : h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

export function renderPage(canvas, page, cfg, family) {
  const W = Math.round(PAGE_W * SCALE), H = Math.round(PAGE_H * SCALE);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const r = mulberry32(page.seed);
  const L = cfg.lighting;
  const P = cfg.paper;
  const photo = L.mode !== 'clean';

  // 1) paper: tone, mottled fibres, printed rules, specks
  const paperC = mk(W, H);
  const pc = paperC.getContext('2d');
  pc.fillStyle = photo ? P.tone : '#fdfcf8';
  pc.fillRect(0, 0, W, H);
  if (photo && P.texture > 0) paperTexture(pc, W, H, r, P.texture);
  pc.scale(SCALE, SCALE);
  drawPaper(pc, P, r, page.no, cfg, photo);

  // 2) ink layers: under (normal + corrected-away words) and over (rewritten on whitener)
  const under = page.ops.filter((o) => o.layer !== 'over' && o.t !== 'wo');
  const over = page.ops.filter((o) => o.layer === 'over');
  const whiteouts = page.ops.filter((o) => o.t === 'wo');
  const inkUnder = inkLayer(under, cfg, family, W, H, r, photo);
  const inkOver = over.length ? inkLayer(over, cfg, family, W, H, r, photo) : null;

  // 3) flat composite (page space)
  const flat = mk(W, H);
  const fc = flat.getContext('2d');
  fc.drawImage(paperC, 0, 0);
  if (photo && cfg.showThrough > 0) showThrough(fc, inkUnder, W, H, r, cfg.showThrough);
  fc.globalCompositeOperation = 'multiply';
  fc.drawImage(inkUnder, 0, 0);
  fc.globalCompositeOperation = 'source-over';
  for (const wo of whiteouts) drawWhiteout(fc, wo, photo);
  if (inkOver) { fc.globalCompositeOperation = 'multiply'; fc.drawImage(inkOver, 0, 0); fc.globalCompositeOperation = 'source-over'; }

  // 4) camera: page bend + perspective + tilt (rules and writing bend together)
  if (photo) warpPage(ctx, flat, W, H, r, L);
  else ctx.drawImage(flat, 0, 0);

  // 5) light lives in camera space, after the warp
  if (photo) applyLighting(ctx, W, H, L, r);
  return canvas;
}

function inkLayer(ops, cfg, family, W, H, r, photo) {
  const c = mk(W, H);
  const ic = c.getContext('2d');
  ic.scale(SCALE, SCALE);
  ic.fillStyle = cfg.ink; ic.strokeStyle = cfg.ink;
  ic.lineJoin = 'round'; ic.lineCap = 'round';
  rulePen = cfg.rulePen || null;
  const textOps = ops.filter((o) => o.t !== 'path');
  const lineOps = ops.filter((o) => o.t === 'path');
  drawOps(ic, textOps, family, cfg.ink);
  ic.setTransform(1, 0, 0, 1, 0, 0);
  // fine pen tip: erode the written strokes at pixel level (overlapping contours stay intact)
  const tip = cfg.hand ? 0 : (cfg.tip ?? 0);
  if (tip < -0.02) {
    const e = -tip * SCALE * 0.5;
    const copy = mk(W, H);
    copy.getContext('2d').drawImage(c, 0, 0);
    ic.globalCompositeOperation = 'destination-in';
    for (const [dx, dy] of [[e, 0], [-e, 0], [0, e], [0, -e]]) ic.drawImage(copy, dx, dy);
    ic.globalCompositeOperation = 'source-over';
  }
  ic.scale(SCALE, SCALE);
  drawOps(ic, lineOps, family, cfg.ink);
  ic.setTransform(1, 0, 0, 1, 0, 0);
  // ballpoint: patchy density along strokes (fine) + lighter passages (coarse)
  if (cfg.inkTexture > 0) {
    const tex = inkNoiseLayer(W, H);
    ic.globalCompositeOperation = 'destination-out';
    ic.globalAlpha = Math.min(1, cfg.inkTexture);
    ic.drawImage(tex, -Math.floor(r() * 256), -Math.floor(r() * 256));
    ic.globalCompositeOperation = 'source-over';
    ic.globalAlpha = 1;
  }
  if (photo && cfg.lighting.blur > 0) {
    const soft = mk(W, H);
    const sc = soft.getContext('2d');
    const d = 0.5 + cfg.lighting.blur * 0.9;
    sc.globalAlpha = Math.min(0.5, 0.18 + cfg.lighting.blur * 0.12);
    for (const [ox, oy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) sc.drawImage(c, ox, oy);
    sc.globalAlpha = 1;
    sc.drawImage(c, 0, 0);
    return soft;
  }
  return c;
}

// writing on the back of the sheet, seen faintly through the paper (mirrored, blurred)
function showThrough(fc, ink, W, H, r, amt) {
  const small = mk(Math.round(W / 7), Math.round(H / 7));
  const sc = small.getContext('2d');
  sc.translate(small.width, 0); sc.scale(-1, 1);
  sc.drawImage(ink, 0, (r() - 0.5) * H * 0.04 + H * 0.012, W / 7, H / 7);
  fc.save();
  fc.globalCompositeOperation = 'multiply';
  fc.globalAlpha = Math.min(0.35, 0.12 * amt);
  fc.drawImage(small, 0, 0, W, H);
  fc.restore();
}

let _whiteImg = null, _whiteRecs = null;
export function setWhiteAtlas(img, recs) { _whiteImg = img; _whiteRecs = recs && recs.length ? recs : null; }
function drawWhiteoutInk(c, o, photo) {
  // fluid laid over a selection: the wrong word's own ink, grown by R, closed and softened
  const r = mulberry32(o.seed);
  const { x0, x1, y0, y1 } = o.box, R = o.R, pad = R * 2 + 2;
  const bw = x1 - x0 + pad * 2, bh = y1 - y0 + pad * 2;
  const cw = Math.ceil(bw * SCALE), chh = Math.ceil(bh * SCALE);
  const ink = mk(cw, chh), ic = ink.getContext('2d');
  ic.scale(SCALE, SCALE); ic.translate(pad - x0, pad - y0);
  for (const g of o.ink) {
    const [sx, sy, sw, sh] = g.src, lp = g.src[5] || 0;
    ic.save(); ic.translate(g.x - lp * g.u, g.y); if (g.rot) ic.rotate(g.rot);
    ic.drawImage(_handImg, sx, sy, sw, sh, 0, g.top * g.u, sw * g.u, sh * g.u);
    ic.restore();
  }
  // grow: stamp the ink around two rings, then a horizontal bridge so letter gaps close
  const m = mk(cw, chh), mc = m.getContext('2d');
  for (const rr of [R, R * 0.55]) for (let i = 0; i < 14; i++) {
    const an = i / 14 * Math.PI * 2;
    mc.drawImage(ink, Math.cos(an) * rr * SCALE, Math.sin(an) * rr * SCALE * 0.9);
  }
  for (const dx of [-0.6, 0.6]) mc.drawImage(m, dx * R * SCALE, 0);
  // the body: a whole fluid patch whose shape fits the selection, stretched to cover it
  const patches = _whiteRecs ? _whiteRecs.filter((q) => q[4]) : [];
  if (_whiteImg && patches.length) {
    const tw = x1 - x0 + R * 1.6, th = y1 - y0 + R * 1.2, want = tw / th;
    const rec = patches.map((q) => [Math.abs(Math.log((q[2] / q[3]) / want)) + r() * 0.2, q]).sort((a, b) => a[0] - b[0])[0][1];
    const [sx, sy, sw, sh] = rec;
    let dw = tw * (1.04 + r() * 0.06), dh = th * (1.0 + r() * 0.1);
    const nat = sw / sh;
    if (dw / dh > nat * 1.5) dh = dw / (nat * 1.5);
    if (dw / dh < nat / 1.5) dw = dh * nat / 1.5;
    const cx = (x0 + x1) / 2 - x0 + pad, cy = (y0 + y1) / 2 - y0 + pad;
    mc.save(); mc.translate(cx * SCALE, cy * SCALE); if (r() < 0.5) mc.scale(-1, 1); if (r() < 0.3) mc.scale(1, -1);
    mc.drawImage(_whiteImg, sx, sy, sw, sh, -dw / 2 * SCALE, -dh / 2 * SCALE, dw * SCALE, dh * SCALE);
    mc.restore();
  }
  // one of the writer's real dabs at each end gives the patch an organic outline
  if (_whiteImg && _whiteRecs && !patches.length) for (const end of [0, 1]) {
    if (r() < 0.35) continue;
    const [sx, sy, sw, sh] = _whiteRecs[Math.floor(r() * _whiteRecs.length)];
    const dh = (y1 - y0) * (0.55 + r() * 0.3), dw = Math.min(dh * sw / sh, (x1 - x0) * 0.45);
    const cx = (end ? x1 - dw * 0.35 : x0 + dw * 0.35) - x0 + pad, cy = (y0 + y1) / 2 + tri(r) * (y1 - y0) * 0.12 - y0 + pad;
    mc.drawImage(_whiteImg, sx, sy, sw, sh, (cx - dw / 2) * SCALE, (cy - dh / 2) * SCALE, dw * SCALE, dh * SCALE);
  }
  // soften the rim, keep the core solid
  const s = mk(cw, chh), sc = s.getContext('2d');
  sc.filter = `blur(${(R * 0.35 * SCALE).toFixed(2)}px)`;
  sc.drawImage(m, 0, 0); sc.filter = 'none';
  sc.drawImage(m, 0, 0); sc.drawImage(s, 0, 0);
  sc.globalCompositeOperation = 'source-in';
  sc.fillStyle = `rgb(${247 + Math.round(r() * 6)},${245 + Math.round(r() * 6)},${238 + Math.round(r() * 8)})`;
  sc.fillRect(0, 0, cw, chh);
  sc.globalCompositeOperation = 'source-atop';
  sc.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const y = (pad + (y1 - y0) * r()) * SCALE;
    sc.strokeStyle = r() < 0.45 ? 'rgba(255,255,255,0.7)' : 'rgba(190,186,176,0.16)';
    sc.lineWidth = (0.4 + r() * 1.1) * SCALE;
    sc.beginPath(); sc.moveTo(0, y); sc.bezierCurveTo(cw * 0.3, y + tri(r) * 3 * SCALE, cw * 0.7, y + tri(r) * 3 * SCALE, cw, y + tri(r) * 2 * SCALE); sc.stroke();
  }
  c.save();
  if (photo) { c.shadowColor = 'rgba(40,30,20,0.22)'; c.shadowBlur = 1.1 * SCALE; c.shadowOffsetY = 0.4 * SCALE; }
  c.globalAlpha = 0.97 + r() * 0.03;
  c.drawImage(s, (x0 - pad) * SCALE, (y0 - pad) * SCALE);
  c.restore();
}
function drawWhiteout(c, o, photo) {
  if (o.ink && _handImg) return drawWhiteoutInk(c, o, photo);
  const r = mulberry32(o.seed);
  const x1 = o.x1, x2 = o.x2;
  const yT = o.y - o.h * (0.8 + r() * 0.2), yB = o.y + o.h * (0.18 + r() * 0.22);
  const bw = x2 - x1, bh = yB - yT;
  const pad = 6;
  const cw = Math.ceil((bw + pad * 2) * SCALE), chh = Math.ceil((bh + pad * 2) * SCALE);
  const m = mk(cw, chh), mc = m.getContext('2d');
  mc.scale(SCALE, SCALE); mc.translate(pad - x1, pad - yT);
  if (_whiteImg && _whiteRecs) {
    // the writer's own dabs: one stretched blob, or a few overlapping ones along a long word
    const n = Math.max(1, Math.ceil(bw / (bh * (1.6 + r() * 1.4))));
    const seg = bw / n;
    for (let i = 0; i < n; i++) {
      const want = (seg * 1.25) / bh;
      let best = null, bd = 1e9;
      for (let t = 0; t < 7; t++) {
        const rec = _whiteRecs[Math.floor(r() * _whiteRecs.length)];
        const d = Math.abs(Math.log((rec[2] / rec[3]) / want));
        if (d < bd) { bd = d; best = rec; }
      }
      const [sx, sy, sw, sh] = best;
      let dw = seg * (1.15 + r() * 0.3) + (i === 0 || i === n - 1 ? 1.5 : 0);
      let dh = bh * (0.95 + r() * 0.3);
      const nat = sw / sh;
      if (dw / dh > nat * 1.5) dh = dw / (nat * 1.5);
      if (dw / dh < nat / 1.5) dw = dh * nat / 1.5;
      const cx = x1 + seg * (i + 0.5) + tri(r) * seg * 0.08, cy = (yT + yB) / 2 + tri(r) * bh * 0.08;
      mc.save(); mc.translate(cx, cy); mc.rotate(tri(r) * 0.06);
      if (r() < 0.5) mc.scale(-1, 1);
      if (r() < 0.25) mc.scale(1, -1);
      mc.drawImage(_whiteImg, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
      // second pass: fluid laid twice is more opaque
      if (r() < 0.75) { mc.globalAlpha = 0.85; mc.drawImage(_whiteImg, sx, sy, sw, sh, -dw * 0.42, -dh * 0.4, dw * 0.84, dh * 0.8); }
      mc.restore();
    }
  } else {
    mc.beginPath(); mc.ellipse((x1 + x2) / 2, (yT + yB) / 2, bw / 2 + 1, bh / 2, 0, 0, Math.PI * 2); mc.fill();
  }
  // fluid is opaque where it pooled: densify the mask so the word underneath is hidden, edges stay soft
  // tint the mask to dried fluid, with brush streaks and pooled thicker spots
  mc.globalCompositeOperation = 'source-in';
  mc.fillStyle = `rgb(${247 + Math.round(r() * 6)},${245 + Math.round(r() * 6)},${238 + Math.round(r() * 8)})`;
  mc.fillRect(x1 - pad, yT - pad, bw + pad * 2, bh + pad * 2);
  mc.globalCompositeOperation = 'source-atop';
  mc.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const y = yT + bh * r();
    mc.strokeStyle = r() < 0.45 ? 'rgba(255,255,255,0.75)' : 'rgba(190,186,176,0.18)';
    mc.lineWidth = 0.4 + r() * 1.3;
    mc.beginPath(); mc.moveTo(x1 - 3, y); mc.bezierCurveTo(x1 + bw * 0.3, y + tri(r) * 3, x1 + bw * 0.7, y + tri(r) * 3, x2 + 3, y + tri(r) * 2); mc.stroke();
  }
  c.save();
  if (photo) { c.shadowColor = 'rgba(40,30,20,0.24)'; c.shadowBlur = 1.2 * SCALE; c.shadowOffsetY = 0.4 * SCALE; }
  // thin coats let a ghost of the word show through
  c.globalAlpha = 0.93 + r() * 0.07;
  c.drawImage(m, (x1 - pad) * SCALE, (yT - pad) * SCALE);
  c.restore();
}

// bend (page curl/bow) + keystone + tilt, by remapping strips of the finished page
function warpPage(ctx, src, W, H, r, L) {
  const curve = L.curve ?? 0.6, persp = L.perspective ?? 0.5;
  const bow = (r() < 0.35 ? -1 : 1) * curve * (2.5 + r() * 3.5) * SCALE;
  const curlSide = r() < 0.5 ? 0 : 1;
  const curl = curve * (2 + r() * 4) * SCALE;
  const key = persp * (0.012 + r() * 0.018) * (r() < 0.7 ? 1 : -1);
  const tilt = (r() - 0.5) * 2 * L.tilt * Math.PI / 180;
  // pass 1: columns shift vertically (rules bow)
  const mid = mk(W, H);
  const mc = mid.getContext('2d');
  mc.drawImage(src, 0, 0);
  const cols = 72, cw = W / cols;
  const tmp = mk(W, H);
  const tc = tmp.getContext('2d');
  tc.fillStyle = '#4a453e'; tc.fillRect(0, 0, W, H);
  for (let i = 0; i < cols; i++) {
    const xc = (i + 0.5) / cols;
    const e = curlSide ? xc : 1 - xc;
    const dy = bow * 4 * xc * (1 - xc) + curl * Math.pow(Math.max(0, e - 0.78) / 0.22, 2);
    const x = Math.floor(i * cw);
    tc.drawImage(mid, x, 0, Math.ceil(cw) + 1, H, x, dy, Math.ceil(cw) + 1, H);
  }
  // pass 2: rows scale horizontally (keystone), then tilt; overscale so paper fills the frame
  ctx.save();
  ctx.fillStyle = '#4a453e'; ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H / 2);
  ctx.rotate(tilt);
  const overs = 1 + Math.abs(key) * 0.7 + Math.abs(Math.sin(tilt)) * 1.25 + (Math.abs(bow) + curl) / H;
  ctx.scale(overs, overs);
  ctx.translate(-W / 2, -H / 2);
  const rows = 64, rh = H / rows;
  for (let j = 0; j < rows; j++) {
    const yc = (j + 0.5) / rows;
    const sx = 1 - key * (1 - yc) * 2 + key;
    const w = W * sx;
    const y = Math.floor(j * rh);
    ctx.drawImage(tmp, 0, y, W, Math.ceil(rh) + 1, (W - w) / 2, y, w, Math.ceil(rh) + 1);
  }
  ctx.restore();
}

let _handImg = null;
const _tints = new Map();
export function setHandAtlas(img) { _handImg = img; _tints.clear(); }
function tintedAtlas(ink) {
  if (!_handImg) return null;
  if (_tints.has(ink)) return _tints.get(ink);
  const c = mk(_handImg.width, _handImg.height);
  const x = c.getContext('2d');
  x.drawImage(_handImg, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = ink;
  x.fillRect(0, 0, c.width, c.height);
  _tints.set(ink, c);
  return c;
}
let rulePen = null;
export function setRulePen(c) { rulePen = c; }
export function drawOps(ic, ops, family, ink) {
  const baseInk = ink || (typeof ic.fillStyle === 'string' ? ic.fillStyle : '#1c1f3a');
  for (const op of ops) {
    const opInk = op.ink || baseInk;
    const rgb = rgbOf(opInk);
    ic.fillStyle = opInk; ic.strokeStyle = opInk;
    if (op.t === 'ln') {
      ic.save(); ic.translate(op.x, op.y);
      ic.globalAlpha = op.a; ic.lineWidth = op.w; ic.lineCap = 'round'; ic.lineJoin = 'round';
      ic.beginPath(); op.pts.forEach(([a, b], i) => (i ? ic.lineTo(a, b) : ic.moveTo(a, b))); ic.stroke();
      ic.restore();
      continue;
    }
    if (op.t === 'img') {
      const atlas = tintedAtlas(opInk);
      if (!atlas) continue;
      const [sx, sy, sw, sh] = op.src;
      const lp = op.src[5] || 0;
      ic.save();
      ic.translate(op.x - lp * op.u, op.y);
      if (op.rot) ic.rotate(op.rot);
      ic.globalAlpha = op.a;
      ic.drawImage(atlas, sx, sy, sw, sh, 0, op.top * op.u, sw * op.u * (op.sx || 1), sh * op.u);
      ic.restore();
      continue;
    }
    if (op.t === 'o') {
      ic.save();
      ic.translate(op.x, op.y);
      ic.rotate(op.rot);
      ic.transform(op.sx, 0, -Math.tan(op.skew), 1, 0, 0);
      const f = op.fs;
      ic.beginPath();
      let sx0 = null, sy0 = null;
      for (const [t, x1, y1, x2, y2, x, y] of op.cmds) {
        if (t === 'M') { ic.moveTo(x * f, y * f); if (sx0 == null) { sx0 = x * f; sy0 = y * f; } }
        else if (t === 'L') ic.lineTo(x * f, y * f);
        else if (t === 'Q') ic.quadraticCurveTo(x1 * f, y1 * f, x * f, y * f);
        else if (t === 'C') ic.bezierCurveTo(x1 * f, y1 * f, x2 * f, y2 * f, x * f, y * f);
        else if (t === 'Z') ic.closePath();
      }
      // pressure: one side of the letter carries more ink than the other
      const [ang, lo] = op.pg || [0, 0.8];
      const dx = Math.cos(ang) * f * 0.4, dy = Math.sin(ang) * f * 0.4;
      const gr = ic.createLinearGradient(f * 0.25 - dx, -f * 0.25 - dy, f * 0.25 + dx, -f * 0.25 + dy);
      gr.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${op.a})`);
      gr.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${op.a * lo})`);
      ic.fillStyle = gr;
      ic.fill('nonzero');
      // pen tip: erode the outline for a fine ballpoint, or stroke it for a broad pen
      const tip = op.tip ?? 0;
      if (tip > 0.02) { ic.strokeStyle = gr; ic.lineWidth = tip * f * 0.06; ic.stroke(); }
      if (op.blob && sx0 != null) {
        ic.globalAlpha = Math.min(1, op.a + 0.1);
        ic.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
        ic.beginPath(); ic.ellipse(sx0, sy0, f * op.blob, f * op.blob * 0.8, op.rot, 0, Math.PI * 2); ic.fill();
      }
      ic.restore();
      continue;
    }
    if (op.t === 'g') {
      ic.save();
      ic.globalAlpha = op.a;
      ic.translate(op.x, op.y);
      ic.rotate(op.rot);
      ic.transform(op.sx, 0, -Math.tan(op.skew), 1, 0, 0);
      ic.font = `${op.fs}px "${op.fam || family}"`;
      ic.fillText(op.ch, 0, 0);
      if (op.wt > 0.05) { ic.lineWidth = op.wt * 0.5; ic.strokeText(op.ch, 0, 0); }
      ic.restore();
    } else if (op.t === 's') {
      ic.save();
      ic.globalAlpha = op.a;
      ic.translate(op.x, op.y);
      ic.rotate(op.rot);
      ic.transform(op.sx, 0, -Math.tan(op.skew), 1, 0, 0);
      const lw = op.fs * 0.05 + op.wt * 0.5;
      ic.lineWidth = lw;
      for (const st of op.strokes) {
        ic.beginPath();
        if (st.length === 1) { ic.arc(st[0][0] * op.u, st[0][1] * op.u, lw * 0.95, 0, Math.PI * 2); ic.fill(); continue; }
        ic.moveTo(st[0][0] * op.u, st[0][1] * op.u);
        for (let i = 1; i < st.length; i++) ic.lineTo(st[i][0] * op.u, st[i][1] * op.u);
        ic.stroke();
      }
      ic.restore();
    } else if (op.t === 'path') {
      ic.save();
      ic.globalAlpha = op.a;
      ic.lineWidth = op.w * 0.55;
      if (op.dark && rulePen) ic.strokeStyle = rulePen;
      if (op.pencil) {
        // graphite ruled along a ruler: pressure swells and fades along the line, the lead skips on the
        // paper's tooth, the ends land and lift lightly, and parts are sometimes gone over twice
        const p = op.pts, rr = mulberry32(Math.round(p[0][0] * 7 + p[0][1] * 13 + p[p.length - 1][0] * 3));
        const seg = [], cum = [0];
        for (let i = 1; i < p.length; i++) { seg.push([p[i - 1], p[i]]); cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); }
        const L = cum[cum.length - 1] || 1;
        const at = (d) => {
          let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
          const t = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
          return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t];
        };
        const nx = -(p[p.length - 1][1] - p[0][1]) / L, ny = (p[p.length - 1][0] - p[0][0]) / L;   // unit normal
        // slow pressure: a few long waves; ends land and lift
        const waves = [0, 1, 2].map(() => [0.6 + rr() * 2.6, rr() * 6.28, 0.1 + rr() * 0.12]);
        const ramp0 = 6 + rr() * 22, ramp1 = 8 + rr() * 30;
        const press = (d) => {
          let v = 0.86;
          for (const [f, ph, amp] of waves) v += Math.sin(d / L * f * 6.28 + ph) * amp;
          v *= Math.min(1, 0.35 + 0.65 * d / ramp0) * Math.min(1, 0.3 + 0.7 * (L - d) / ramp1);
          return Math.max(0.25, Math.min(1.15, v));
        };
        // a few short skips where the lead barely touches
        const skips = []; for (let i = 0, n = Math.floor(rr() * 3.2 * L / 600); i < n; i++) { const c = rr() * L; skips.push([c, 3 + rr() * 14]); }
        const skip = (d) => { let m = 1; for (const [c, r] of skips) { const q = Math.abs(d - c) / r; if (q < 1) m = Math.min(m, 0.35 + 0.65 * q * q); } return m; };
        const pass = (d0, d1, off, aMul) => {
          const step = 2.2;
          let prev = at(d0);
          ic.lineCap = 'butt';
          for (let d = d0 + step; d <= d1 + 1e-6; d += step) {
            const q = at(Math.min(d, d1)), pr = press(d) * skip(d);
            const g = 0.72 + rr() * 0.28;                       // paper tooth
            const j = (rr() - 0.5) * 0.22;                      // edge wobble
            const ox = nx * (off + j), oy = ny * (off + j);
            ic.globalAlpha = op.a * aMul * pr * g * 0.38;
            ic.strokeStyle = '#4c4c53'; ic.lineWidth = op.w * (0.52 + pr * 0.22);
            ic.beginPath(); ic.moveTo(prev[0] + ox, prev[1] + oy); ic.lineTo(q[0] + ox, q[1] + oy); ic.stroke();
            ic.globalAlpha = op.a * aMul * Math.min(1, pr * g * 1.05);
            ic.strokeStyle = '#303036'; ic.lineWidth = op.w * (0.22 + pr * 0.2);
            ic.beginPath(); ic.moveTo(prev[0] + ox, prev[1] + oy); ic.lineTo(q[0] + ox, q[1] + oy); ic.stroke();
            prev = q;
          }
        };
        pass(0, L, 0, 1);
        if (rr() < 0.4) {   // gone over again for part of its length, a hair off the first pass
          const a0 = rr() * L * 0.6, a1 = Math.min(L, a0 + L * (0.2 + rr() * 0.5));
          pass(a0, a1, (rr() < 0.5 ? -1 : 1) * (0.35 + rr() * 0.5), 0.55);
        }
        ic.restore();
        continue;
      }
      ic.beginPath();
      const p = op.pts;
      ic.moveTo(p[0][0], p[0][1]);
      if (op.sharp || p.length < 3) for (let i = 1; i < p.length; i++) ic.lineTo(p[i][0], p[i][1]);
      else {
        for (let i = 1; i < p.length - 1; i++) {
          const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2;
          ic.quadraticCurveTo(p[i][0], p[i][1], mx, my);
        }
        ic.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
      }
      ic.stroke();
      ic.restore();
    }
  }
}

function drawPaper(pc, P, r, pageNo, cfg, photo) {
  const gap = P.lineGap;
  const style = P.style;
  const rw = P.ruleWidth ?? 1.1;
  // printed rule: ink strength and thickness drift along its length, never perfectly even
  const rule = (y, w = rw, color = P.ruleColor) => {
    const segs = 46, sw = PAGE_W / segs;
    const ph = r() * 6.28, ph2 = r() * 6.28, base = 0.82 + r() * 0.18;
    const yj = (r() - 0.5) * 0.25;
    pc.strokeStyle = color;
    pc.lineCap = 'butt';
    for (let i = 0; i < segs; i++) {
      const t = i / segs;
      const v = base * (0.86 + 0.14 * Math.sin(t * 7 + ph) + 0.06 * Math.sin(t * 23 + ph2) + (r() - 0.5) * 0.06);
      pc.globalAlpha = photo ? Math.max(0.25, Math.min(1, v)) : 0.75;
      pc.lineWidth = w * (0.88 + 0.12 * Math.sin(t * 5 + ph2) + (r() - 0.5) * 0.06);
      const y0 = y + yj + Math.sin(t * 3 + ph) * 0.12;
      pc.beginPath(); pc.moveTo(i * sw - 0.3, y0); pc.lineTo((i + 1) * sw + 0.3, y0); pc.stroke();
    }
    pc.globalAlpha = 1;
  };
  if (style !== 'plain') {
    if (style === 'grid') {
      pc.globalAlpha = 0.45;
      pc.strokeStyle = P.ruleColor; pc.lineWidth = rw * 0.5;
      for (let x = P.marginLeft % gap; x < PAGE_W; x += gap) { pc.beginPath(); pc.moveTo(x, 0); pc.lineTo(x, PAGE_H); pc.stroke(); }
      for (let y = P.ruleTop % gap; y < PAGE_H; y += gap) rule(y, rw * 0.55);
      pc.globalAlpha = 1;
    } else {
      const headerY = P.ruleTop - gap;
      if (P.header) { rule(headerY - 1.7, rw * 0.95); rule(headerY + 1.3, rw * 0.95); }
      for (let y = P.ruleTop; y < PAGE_H - 14; y += gap) rule(y);
      if (style === 'margin') {
        pc.strokeStyle = P.marginColor; pc.lineWidth = rw * 0.7; pc.globalAlpha = 0.8;
        pc.beginPath(); pc.moveTo(P.marginLeft - 6, 0); pc.lineTo(P.marginLeft - 6.4, PAGE_H); pc.stroke();
        pc.globalAlpha = 1;
      }
    }
  }
  if (P.header && style !== 'grid') {
    const y = P.ruleTop - gap - 5;
    pc.fillStyle = P.printColor;
    pc.globalAlpha = photo ? 0.85 : 1;
    pc.font = 'italic 13px "Times New Roman", Georgia, serif';
    pc.fillText('Date', PAGE_W - 168, y);
    pc.strokeStyle = P.printColor;
    pc.lineWidth = 0.6;
    pc.beginPath(); pc.moveTo(PAGE_W - 138, y + 1); pc.lineTo(PAGE_W - 42, y + 1); pc.stroke();
    pc.globalAlpha = 1;
  }
  if (photo) {
    // dust and paper inclusions
    const n = 8 + Math.floor(r() * 14);
    for (let i = 0; i < n; i++) {
      const dark = r() < 0.75;
      pc.fillStyle = dark ? `rgba(60,52,44,${0.15 + r() * 0.35})` : 'rgba(255,255,255,0.5)';
      pc.beginPath(); pc.ellipse(r() * PAGE_W, r() * PAGE_H, 0.15 + r() * 0.45, 0.12 + r() * 0.3, r() * 3, 0, Math.PI * 2); pc.fill();
    }
  }
}

// multi-octave mottle + fibres, cached once and sampled at a random offset per page
let _mottle = null;
function mottleCanvas() {
  if (_mottle) return _mottle;
  const n = 384;
  const r = mulberry32(98765);
  const oct = (size) => { const g = new Float32Array((size + 1) * (size + 1)); for (let i = 0; i < g.length; i++) g[i] = r(); return g; };
  const layers = [[6, 0.5], [14, 0.28], [34, 0.15], [90, 0.07]].map(([sz, w]) => ({ sz, w, g: oct(sz) }));
  const sample = (L, x, y) => {
    const fx = x * L.sz, fy = y * L.sz, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const s = (a, b) => L.g[(b % L.sz) * (L.sz + 1) + (a % L.sz)];
    const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty);
    return (s(ix, iy) * (1 - u) + s(ix + 1, iy) * u) * (1 - v) + (s(ix, iy + 1) * (1 - u) + s(ix + 1, iy + 1) * u) * v;
  };
  _mottle = mk(n, n);
  const c = _mottle.getContext('2d');
  const img = c.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0;
    for (const L of layers) v += sample(L, x / n, y / n) * L.w;
    const t = 255 - Math.max(0, v - 0.25) * 70; // 255 = untouched, lower = darker cloud
    const i = (y * n + x) * 4;
    img.data[i] = t; img.data[i + 1] = t - 1.5; img.data[i + 2] = t - 4; img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  // fibres
  for (let i = 0; i < 900; i++) {
    const x = r() * n, y = r() * n, a = r() * 6.28, l = 1.5 + r() * 5;
    c.strokeStyle = r() < 0.6 ? `rgba(120,110,95,${0.05 + r() * 0.08})` : `rgba(255,255,255,${0.1 + r() * 0.15})`;
    c.lineWidth = 0.4 + r() * 0.4;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a + 0.5) * l * 0.5, y + Math.sin(a + 0.5) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
  return _mottle;
}
function paperTexture(pc, W, H, r, amt) {
  const m = mottleCanvas();
  pc.save();
  pc.globalCompositeOperation = 'multiply';
  pc.globalAlpha = Math.min(1, 0.85 * amt);
  const pat = pc.createPattern(m, 'repeat');
  const sc = 2.2 + r() * 0.6;
  pat.setTransform(new DOMMatrix().translate(-r() * 800, -r() * 800).rotate(r() * 360).scale(sc));
  pc.fillStyle = pat;
  pc.fillRect(0, 0, W, H);
  // fine tooth: same texture much smaller
  const pat2 = pc.createPattern(m, 'repeat');
  pat2.setTransform(new DOMMatrix().translate(-r() * 300, -r() * 300).scale(0.55));
  pc.globalAlpha = Math.min(1, 0.45 * amt);
  pc.fillStyle = pat2;
  pc.fillRect(0, 0, W, H);
  pc.restore();
}

let _inkLayer = null;
function inkNoiseLayer(W, H) {
  if (_inkLayer && _inkLayer.width === W + 256 && _inkLayer.height === H + 256) return _inkLayer;
  const tile = inkNoise();
  _inkLayer = mk(W + 256, H + 256);
  const c = _inkLayer.getContext('2d');
  c.globalAlpha = 0.2; // fine: patchy density along the stroke
  for (let y = 0; y < _inkLayer.height; y += 128) for (let x = 0; x < _inkLayer.width; x += 128) c.drawImage(tile, x, y);
  c.globalAlpha = 0.1; // coarse: lighter passages where the ball ran dry
  const big = 128 * 8;
  for (let y = -64; y < _inkLayer.height; y += big) for (let x = -64; x < _inkLayer.width; x += big) c.drawImage(tile, x, y, big, big);
  return _inkLayer;
}
let _inkNoise = null;
function inkNoise() {
  if (_inkNoise) return _inkNoise;
  const n = 128;
  const r = mulberry32(4242);
  _inkNoise = mk(n, n);
  const c = _inkNoise.getContext('2d');
  const img = c.createImageData(n, n);
  // clumpy noise: a few blurred passes of white noise, thresholded softly
  let a = new Float32Array(n * n).map(() => r());
  for (let pass = 0; pass < 2; pass++) {
    const b = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let s = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += a[((y + dy + n) % n) * n + ((x + dx + n) % n)];
      b[y * n + x] = s / 9;
    }
    a = b;
  }
  for (let i = 0; i < n * n; i++) {
    const v = Math.max(0, Math.min(1, (a[i] - 0.47) * 6));
    img.data[i * 4 + 3] = v * 255;
  }
  c.putImageData(img, 0, 0);
  return _inkNoise;
}

function applyLighting(ctx, W, H, L, r) {
  const k = L.intensity;
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  // directional falloff
  const ang = ((L.angle ?? r() * 360) * Math.PI) / 180;
  const cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2;
  const gx = Math.cos(ang) * R, gy = Math.sin(ang) * R;
  const g = ctx.createLinearGradient(cx - gx, cy - gy, cx + gx, cy + gy);
  const dark = Math.round(255 * (1 - 0.5 * k));
  const mid = Math.round(255 * (1 - 0.14 * k));
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.55, `rgb(${mid},${mid},${mid - 2})`);
  g.addColorStop(1, `rgb(${dark},${dark - 3},${dark - 8})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // soft cast shadow (phone / hand) from a corner on the dark side
  if (L.shadow > 0) {
    const sx = cx + gx * (0.9 + r() * 0.3) + (r() - 0.5) * W * 0.4;
    const sy = cy + gy * (0.9 + r() * 0.3) + (r() - 0.5) * H * 0.2;
    const sr = Math.max(W, H) * (0.35 + r() * 0.2);
    ctx.save();
    ctx.translate(sx, sy); ctx.rotate(r() * Math.PI); ctx.scale(1, 0.55 + r() * 0.4); ctx.translate(-sx, -sy);
    const sg = ctx.createRadialGradient(sx, sy, sr * 0.1, sx, sy, sr);
    const sd = Math.round(255 * (1 - 0.42 * L.shadow));
    sg.addColorStop(0, `rgb(${sd},${sd - 2},${sd - 6})`);
    sg.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = sg;
    ctx.fillRect(-W, -H, W * 3, H * 3);
    ctx.restore();
  }
  // uneven, off-centre falloff (no symmetric vignette)
  for (let i = 0; i < 3; i++) {
    const bx = W * (r() * 1.4 - 0.2), by = H * (r() * 1.4 - 0.2), br = Math.max(W, H) * (0.4 + r() * 0.5);
    const g2 = ctx.createRadialGradient(bx, by, br * 0.2, bx, by, br);
    const d = Math.round(255 * (1 - (0.05 + r() * 0.1) * k));
    g2.addColorStop(0, `rgb(${d},${d},${d - 2})`);
    g2.addColorStop(1, '#ffffff');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);
  }
  // white-balance cast: warm on one side, cooler on the other
  const ca = r() * Math.PI * 2;
  const cg = ctx.createLinearGradient(cx - Math.cos(ca) * R, cy - Math.sin(ca) * R, cx + Math.cos(ca) * R, cy + Math.sin(ca) * R);
  const w = (L.warmth ?? 0.5);
  cg.addColorStop(0, `rgb(255,${Math.round(255 - 10 * w)},${Math.round(255 - 26 * w)})`);
  cg.addColorStop(1, `rgb(${Math.round(255 - 8 * w)},${Math.round(255 - 4 * w)},255)`);
  ctx.fillStyle = cg;
  ctx.fillRect(0, 0, W, H);
  // highlight bloom near the light
  ctx.globalCompositeOperation = 'screen';
  const hx = cx - gx * 0.7, hy = cy - gy * 0.7;
  const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, R * 0.9);
  hg.addColorStop(0, `rgba(255,252,245,${0.18 * k})`);
  hg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // sensor grain: cached full-page noise layer, shifted per page
  if (L.grain > 0) {
    const g = grainLayer(W, H);
    ctx.save();
    ctx.globalAlpha = Math.min(1, 0.55 * L.grain);
    const ox = -Math.floor(r() * 256), oy = -Math.floor(r() * 256);
    ctx.drawImage(g, ox, oy);
    ctx.restore();
  }
}

let _tile = null;
function noiseTile() {
  if (_tile) return _tile;
  const n = 256;
  _tile = document.createElement('canvas');
  _tile.width = n; _tile.height = n;
  const t = _tile.getContext('2d');
  const img = t.createImageData(n, n);
  const r = mulberry32(1234567);
  for (let i = 0; i < n * n; i++) {
    // signed noise as translucent dark/light specks (cheap source-over blend)
    const nse = r() + r() - 1;
    const v = nse > 0 ? 255 : 20;
    img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v - (nse > 0 ? 6 : 0); img.data[i * 4 + 3] = Math.min(255, Math.abs(nse) * 70);
  }
  t.putImageData(img, 0, 0);
  return _tile;
}

let _grain = null;
function grainLayer(W, H) {
  if (_grain && _grain.width === W + 256 && _grain.height === H + 256) return _grain;
  const tile = noiseTile();
  _grain = document.createElement('canvas');
  _grain.width = W + 256; _grain.height = H + 256;
  const g = _grain.getContext('2d');
  for (let y = 0; y < _grain.height; y += 256) for (let x = 0; x < _grain.width; x += 256) g.drawImage(tile, x, y);
  return _grain;
}
