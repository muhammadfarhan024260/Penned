import { layout, renderPage, drawOps, clearMetricCache, setHandAtlas, setWhiteAtlas, PAGE_W } from './engine.js';
import { parseCompose, parseJSON, TEMPLATE, AI_PROMPT } from './parse.js';
import { analyzeImage } from './analyze.js';
import { initTooltips, dropdown, colorField, highlightEditor } from './ui.js';

/* ------------------------------------------------------------ catalogue */
const FONTS = [
  { id: 'mine', hand: true, family: 'HW Nanum Pen', ttf: 'fonts/ttf/nanum-pen-script-latin-400-normal.ttf', name: 'My handwriting', note: 'Cut from your own pages', badge: 'Yours' },
  { id: 'nanum', family: 'HW Nanum Pen', ttf: 'fonts/ttf/nanum-pen-script-latin-400-normal.ttf', name: 'Ballpoint Print', note: 'Nanum Pen Script', badge: 'Closest' },
  { id: 'architects', family: 'HW Architects Daughter', ttf: 'fonts/ttf/architects-daughter-latin-400-normal.ttf', name: 'Architect', note: 'Architects Daughter' },
  { id: 'gaegu-l', family: 'HW Gaegu Light', ttf: 'fonts/ttf/gaegu-latin-300-normal.ttf', name: 'Fine Liner', note: 'Gaegu Light' },
  { id: 'kalam-l', family: 'HW Kalam Light', ttf: 'fonts/ttf/kalam-latin-300-normal.ttf', name: 'Quick Notes', note: 'Kalam Light' },
  { id: 'patrick', family: 'HW Patrick Hand', ttf: 'fonts/ttf/patrick-hand-latin-400-normal.ttf', name: 'Neat Hand', note: 'Patrick Hand' },
  { id: 'shadows2', family: 'HW Shadows Two', ttf: 'fonts/ttf/shadows-into-light-two-latin-400-normal.ttf', name: 'Tall & Narrow', note: 'Shadows Into Light Two' },
  { id: 'indie', family: 'HW Indie Flower', ttf: 'fonts/ttf/indie-flower-latin-400-normal.ttf', name: 'Rounded', note: 'Indie Flower' },
  { id: 'caveat', family: 'HW Caveat', ttf: 'fonts/ttf/caveat-latin-400-normal.ttf', name: 'Slanted Script', note: 'Caveat' },
  { id: 'kalam', family: 'HW Kalam', ttf: 'fonts/ttf/kalam-latin-400-normal.ttf', name: 'Marker Notes', note: 'Kalam' },
  { id: 'gaegu', family: 'HW Gaegu', ttf: 'fonts/ttf/gaegu-latin-400-normal.ttf', name: 'Soft Print', note: 'Gaegu' },
  { id: 'coming', family: 'HW Coming Soon', ttf: 'fonts/ttf/coming-soon-latin-400-normal.ttf', name: 'Airy', note: 'Coming Soon' },
  { id: 'shadows', family: 'HW Shadows', ttf: 'fonts/ttf/shadows-into-light-latin-400-normal.ttf', name: 'Light Script', note: 'Shadows Into Light' },
  { id: 'gochi', family: 'HW Gochi Hand', ttf: 'fonts/ttf/gochi-hand-latin-400-normal.ttf', name: 'Felt Tip', note: 'Gochi Hand' },
  { id: 'jah', family: 'HW Just Another Hand', ttf: 'fonts/ttf/just-another-hand-latin-400-normal.ttf', name: 'Condensed', note: 'Just Another Hand' },
];

const INKS = [
  { name: 'Register blue', v: '#2b2a72' },
  { name: 'Navy-black ballpoint', v: '#1c1f3a' },
  { name: 'Blue ballpoint', v: '#233683' },
  { name: 'Royal blue gel', v: '#2440b0' },
  { name: 'Black gel', v: '#18181b' },
  { name: 'Graphite', v: '#4b4b52' },
  { name: 'Maroon', v: '#5e1a26' },
];

const LIGHT = {
  clean: { mode: 'clean', tone: '#fdfcf8' },
  scan: { mode: 'scan', intensity: 0.22, shadow: 0, grain: 0.3, blur: 0.35, tilt: 0.12, contrast: 1, curve: 0.12, perspective: 0.1, warmth: 0.25, tone: '#f3f0e9' },
  photo: { mode: 'photo', intensity: 0.95, shadow: 0.65, grain: 0.55, blur: 0.6, tilt: 0.35, contrast: 0.6, curve: 0.6, perspective: 0.5, warmth: 0.5, tone: '#e6e1d6' },
};

const DEFAULTS = {
  fontId: 'mine', size: 1.0, widthScale: 1.1, slant: 1.5, tip: -0.45, penWeight: 0.15, tracking: 0.05, wordGap: 1.0,
  ink: '#2b2a72', ink2: '#26222b', penMode: 'mix', inkTexture: 0.6,
  humanize: 1, letterVar: 0.45, wander: 0.6, slope: 0.4, spacingVar: 0.5, marginVar: 0.5, pressure: 0.6, corrections: 0, calm: 1,
  wordMode: false, exportQuality: 'balanced', correctionStyle: 'mix', showThrough: 0.35, tableStyle: 'pencil', tableV: 1, rulePen: '#25252b',
  paper: {
    style: 'ruled', header: true, lineGap: 25.6, marginLeft: 30, marginRight: 20, marginBottom: 18, ruleTop: 78, lift: 0.1,
    tone: '#e6e1d6', ruleColor: 'rgba(70,64,56,0.62)', ruleWidth: 1.15, texture: 0.7,
    marginColor: 'rgba(176,64,74,0.55)', printColor: '#3a3a3a',
  },
  lighting: { mode: 'photo', angle: 140, intensity: 0.95, shadow: 0.65, grain: 0.55, blur: 0.6, tilt: 0.35, contrast: 0.6, curve: 0.6, perspective: 0.5, warmth: 0.5 },
};

const SAMPLE = `Date: 07/12/2026
# Bright Stationery Store
## Part 3 :- General Journal

| Date | Account Title & Descriptions | Dr (Rs.) | Cr (Rs.) |
| Jan 1 | Cash | 500,000 | |
| | Owner's Capital | | 500,000 |
| | (owner invested cash) | | |
| Jan 2 | Bank | 300,000 | |
| | Cash | | 300,000 |
| | (cash deposited into bank) | | |
| Jan 3 | Furniture | 60,000 | |
| | Cash | | 60,000 |
| | (furniture bought for cash) | | |

Total assets are Rs. 606,000 and the sum of liabilities and equity is the same, so the statement is balanced.`;

/* ------------------------------------------------------------ state */
const STORE = 'penned.v3';
const clone = (o) => JSON.parse(JSON.stringify(o));
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem(STORE) || 'null');
  if (!saved) { // v1 → keep the writing, not the old paper/ink settings
    const v1 = JSON.parse(localStorage.getItem('penned.v2') || localStorage.getItem('penned.v1') || '{}');
    const oldSample = (v1.compose || '').startsWith('Date: 07/12/2026' + String.fromCharCode(10) + '# Assignment # 02');
    saved = { compose: oldSample ? undefined : v1.compose, json: v1.json, source: v1.source, seed: v1.seed };
  }
} catch { saved = {}; }
const cfg = deepMerge(clone(DEFAULTS), saved.cfg || {});
if (saved.cfg && !saved.cfg.tableV) { cfg.tableStyle = 'pencil'; cfg.tableV = 1; }
if (saved.cfg && !saved.cfg.calm) { for (const k of ['humanize', 'letterVar', 'wander', 'slope', 'spacingVar', 'marginVar', 'pressure']) cfg[k] = DEFAULTS[k]; cfg.calm = 1; }
if (saved.cfg && !saved.cfg.penMode) { cfg.penMode = 'mix'; if (cfg.ink === '#1c1f3a') cfg.ink = DEFAULTS.ink; }
cfg.seed = saved.seed ?? ((Math.random() * 1e9) | 0);
let source = saved.source || 'compose';
let lastGoodJson = null;
const customFonts = []; // {id, family, name}

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const compose = $('#compose');
const jsonEl = $('#json');
compose.value = saved.compose ?? SAMPLE;
jsonEl.value = saved.json ?? JSON.stringify(TEMPLATE, null, 2);
initTooltips();
const composeHL = highlightEditor(compose, 'compose');
const jsonHL = highlightEditor(jsonEl, 'json');
// labels acting as buttons (file pickers) respond to keyboard too
document.querySelectorAll('label[role="button"]').forEach((l) => l.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); l.click(); }
}));
let inkPicker, tonePicker;

function deepMerge(a, b) {
  for (const k of Object.keys(b)) {
    if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') deepMerge(a[k], b[k]);
    else a[k] = b[k];
  }
  return a;
}
const getPath = (o, p) => p.split('.').reduce((x, k) => x?.[k], o);
const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); ks.reduce((x, k) => x[k], o)[last] = v; };

let saveT;
function persist() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const { seed, ...rest } = cfg;
    localStorage.setItem(STORE, JSON.stringify({ cfg: rest, seed, source, compose: compose.value, json: jsonEl.value }));
  }, 300);
}

const allFonts = () => [...FONTS, ...customFonts];
const fontOf = () => allFonts().find((f) => f.id === cfg.fontId) || FONTS[0];

/* ------------------------------------------------------------ toast */
let toastT;
function toast(msg, action) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('has-action', !!action);
  if (action) {
    const b = document.createElement('button');
    b.className = 'toast-act'; b.textContent = action.label;
    b.addEventListener('click', () => { t.classList.remove('show'); action.run(); });
    t.appendChild(b);
  }
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), action ? 6000 : 2400);
}

/* ------------------------------------------------------------ tabs */
$$('.tabs button').forEach((b) => b.addEventListener('click', () => {
  $$('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  $$('.tab-body').forEach((x) => x.classList.toggle('on', x.dataset.body === b.dataset.tab));
  if (b.dataset.tab === 'match') drawCompare();
}));

function setSource(s) {
  source = s;
  $$('#sourceSeg button').forEach((b) => b.classList.toggle('on', b.dataset.src === s));
  persist();
  schedule();
}
$$('#sourceSeg button').forEach((b) => b.addEventListener('click', () => {
  setSource(b.dataset.src);
  if (b.dataset.src === 'json') $('.tabs [data-tab="json"]').click();
}));

/* ------------------------------------------------------------ controls */
function fmt(key, v) {
  if (key === 'slant' || key === 'lighting.angle') return `${(+v).toFixed(key === 'slant' ? 1 : 0)}°`;
  if (key === 'paper.lineGap' || key === 'paper.marginLeft') return `${(+v).toFixed(key === 'paper.lineGap' ? 1 : 0)} pt`;
  if (key === 'size') return `${Math.round(v * 100)}%`;
  if (key === 'tip') return v < -0.02 ? `Fine ${Math.round(-v * 100)}` : v > 0.02 ? `Bold ${Math.round(v * 100)}` : 'Natural';
  return (+v).toFixed(2);
}
function paintRange(el) {
  const p = ((el.value - el.min) / (el.max - el.min)) * 100;
  el.style.setProperty('--p', p + '%');
}
function syncControls() {
  $$('[data-key]').forEach((el) => {
    const v = getPath(cfg, el.dataset.key);
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = v;
    if (el.type === 'range') paintRange(el);
    const out = $(`output[data-for="${el.dataset.key}"]`);
    if (out) out.textContent = fmt(el.dataset.key, v);
  });
  $$('#paperStyle button').forEach((b) => b.classList.toggle('on', b.dataset.v === cfg.paper.style));
  $$('#lightMode button').forEach((b) => b.classList.toggle('on', b.dataset.v === cfg.lighting.mode));
  $('.light-ctls').classList.toggle('off', cfg.lighting.mode === 'clean');
  $$('.sw').forEach((s) => s.classList.toggle('on', s.dataset.v.toLowerCase() === cfg.ink.toLowerCase()));
  $$('.font-card').forEach((c) => c.classList.toggle('on', c.dataset.id === cfg.fontId));
  $$('.cmp').forEach((c) => c.classList.toggle('on', c.dataset.id === cfg.fontId));
  $$('#sourceSeg button').forEach((b) => b.classList.toggle('on', b.dataset.src === source));
  inkPicker?.set(cfg.ink);
  tonePicker?.set(cfg.paper.tone);
  $('#inkCustom')?.classList.toggle('on', !INKS.some((i) => i.v.toLowerCase() === cfg.ink.toLowerCase()));
}
$$('[data-key]').forEach((el) => {
  el.addEventListener('input', () => {
    const v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
    setPath(cfg, el.dataset.key, v);
    if (el.type === 'range') paintRange(el);
    const out = $(`output[data-for="${el.dataset.key}"]`);
    if (out) out.textContent = fmt(el.dataset.key, v);
    persist();
    schedule();
  });
});
$$('#paperStyle button').forEach((b) => b.addEventListener('click', () => { cfg.paper.style = b.dataset.v; syncControls(); persist(); schedule(); }));
$$('#lightMode button').forEach((b) => b.addEventListener('click', () => {
  const p = LIGHT[b.dataset.v];
  const { tone, ...light } = p;
  Object.assign(cfg.lighting, light);
  cfg.paper.tone = tone;
  syncControls(); persist(); schedule();
}));
$('#resetStyle').addEventListener('click', () => {
  const seed = cfg.seed, before = clone(cfg);
  const put = (v) => { Object.keys(cfg).forEach((k) => delete cfg[k]); Object.assign(cfg, v); syncControls(); persist(); schedule(); };
  put(Object.assign(clone(DEFAULTS), { seed }));
  toast('Style reset to defaults', { label: 'Undo', run: () => { put(before); toast('Style restored'); } });
});

function buildFontList() {
  const list = $('#fontList');
  list.innerHTML = '';
  for (const f of allFonts()) {
    const b = document.createElement('button');
    b.className = 'font-card';
    b.dataset.id = f.id;
    b.innerHTML = `${f.badge ? `<span class="badge">${f.badge}</span>` : ''}<span class="s" style="font-family:'${f.family}'">Hello, written</span><span class="n">${esc(f.name)} · ${esc(f.note)}</span>`;
    b.addEventListener('click', () => pickFont(f.id));
    list.appendChild(b);
  }
  syncControls();
}
function pickFont(id) {
  cfg.fontId = id;
  syncControls(); persist(); schedule();
}
function buildInks() {
  const box = $('#inkSwatches');
  box.innerHTML = '';
  for (const ink of INKS) {
    const s = document.createElement('button');
    s.className = 'sw';
    s.dataset.tip = ink.name;
    s.dataset.v = ink.v;
    s.style.background = ink.v;
    s.addEventListener('click', () => { cfg.ink = ink.v; syncControls(); persist(); schedule(); });
    box.appendChild(s);
  }
  const c = document.createElement('button');
  c.id = 'inkCustom';
  box.appendChild(c);
  inkPicker = colorField(c, {
    value: cfg.ink, title: 'Custom ink', presets: INKS,
    onChange: (v) => { cfg.ink = v; syncControls(); persist(); schedule(); },
  });
}
tonePicker = colorField($('#paperTone'), {
  value: cfg.paper.tone, title: 'Paper tone',
  presets: [{ name: 'Bright white', v: '#fdfcf8' }, { name: 'Scanned white', v: '#f3f0e9' }, { name: 'Register grey', v: '#e8e4d9' }, { name: 'Warm cream', v: '#efe6d2' }, { name: 'Shaded photo', v: '#d9d4c8' }, { name: 'Recycled', v: '#e2dccd' }],
  onChange: (v) => { cfg.paper.tone = v; persist(); schedule(); },
});
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* ------------------------------------------------------------ JSON tools */
function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('#dlTemplate').addEventListener('click', () => download('template.json', JSON.stringify(TEMPLATE, null, 2)));
$('#copyPrompt').addEventListener('click', async () => {
  const text = AI_PROMPT.replace('Schema:', 'Example of a valid document:\n' + JSON.stringify({ ...TEMPLATE, _instructions: undefined }, null, 2) + '\n\nSchema:');
  try { await navigator.clipboard.writeText(text); toast('AI prompt copied. Paste your text after it'); }
  catch { download('ai-prompt.txt', text, 'text/plain'); toast('Prompt downloaded as ai-prompt.txt'); }
});
$('#jsonFile').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  jsonEl.value = await f.text();
  jsonHL.refresh();
  e.target.value = '';
  applyJson();
});
function applyJson() {
  const msg = $('#jsonMsg');
  try {
    const { doc, warnings } = parseJSON(jsonEl.value);
    lastGoodJson = doc;
    msg.className = 'msg ok';
    msg.textContent = `${doc.blocks.length} blocks ready${warnings.length ? ' · ' + warnings.join(' ') : ''}`;
    setSource('json');
    persist();
    return true;
  } catch (e) {
    msg.className = 'msg err';
    msg.textContent = e.message;
    return false;
  }
}
$('#applyJson').addEventListener('click', applyJson);
let jsonT;
jsonEl.addEventListener('input', () => {
  persist();
  clearTimeout(jsonT);
  jsonT = setTimeout(() => { if (source === 'json') applyJson(); }, 700);
});
compose.addEventListener('input', () => { persist(); if (source !== 'compose') setSource('compose'); else schedule(); });

function currentDoc() {
  if (source === 'json') {
    if (!lastGoodJson) { try { lastGoodJson = parseJSON(jsonEl.value).doc; } catch { /* shown on apply */ } }
    return lastGoodJson || { blocks: [] };
  }
  return parseCompose(compose.value);
}

/* ------------------------------------------------------------ rendering */
const measureCtx = document.createElement('canvas').getContext('2d');
let renderToken = 0, renderT;
let canvases = [];
let lastPageCount = 1;
function schedule(delay) {
  clearTimeout(renderT);
  renderT = setTimeout(render, delay ?? 260 + Math.min(900, lastPageCount * 60));
}

const outlineFonts = new Map();
async function loadOutline(f) {
  if (!f || !window.opentype) return null;
  if (outlineFonts.has(f.id)) return outlineFonts.get(f.id);
  const p = (async () => {
    try {
      const buf = f.data || await (await fetch(f.ttf)).arrayBuffer();
      return window.opentype.parse(buf);
    } catch { return null; }
  })();
  outlineFonts.set(f.id, p);
  return p;
}
let handP = null;
function loadHand() {
  if (!handP) handP = (async () => {
    try {
      const img_ = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
      const [meta, img, wimg] = await Promise.all([
        fetch('hand/hand.json').then((r) => r.json()), img_('hand/atlas.png'), img_('hand/white.png').catch(() => null),
      ]);
      setHandAtlas(img);
      if (wimg) setWhiteAtlas(wimg, meta.whiteouts);
      return meta;
    } catch (e) { console.error('hand atlas', e); return null; }
  })();
  return handP;
}
async function ensureFont(family) {
  try { await document.fonts.load(`40px "${family}"`, 'Abc123'); } catch { /* ignore */ }
  return document.fonts.check(`40px "${family}"`, 'Abc123');
}

async function render() {
  const token = ++renderToken;
  const status = $('#status');
  status.textContent = 'Writing…';
  status.classList.add('busy');
  const font = fontOf();
  await ensureFont(font.family);
  const outline = await loadOutline(font);
  const hand = font.hand ? await loadHand() : null;
  if (token !== renderToken) return;
  const doc = currentDoc();
  const run = { ...cfg, outline, hand, font: { family: font.family }, fallbacks: FONTS.map((f) => f.family).filter((f) => f !== font.family) };
  let res;
  try { res = layout(doc, run, measureCtx); }
  catch (e) { console.error(e); status.textContent = 'Layout error: ' + e.message; status.classList.remove('busy'); return; }

  const host = $('#pages');
  const blank = !doc.blocks?.length;
  if (blank) {
    host.innerHTML = '<div class="empty"><b>Your pages appear here</b>Write something, or paste JSON from your AI.</div>';
    canvases = [];
    $('#pageCount').textContent = '0 pages';
    status.textContent = '';
    status.classList.remove('busy');
    return;
  }
  host.querySelector('.empty')?.remove();
  // reuse sheets
  while (host.children.length > res.pages.length) host.lastChild.remove();
  while (host.children.length < res.pages.length) {
    const sheet = document.createElement('div');
    sheet.className = 'sheet';
    sheet.innerHTML = '<canvas width="1488" height="2105"></canvas><span class="pn"></span>';
    host.appendChild(sheet);
  }
  applyZoom();
  // draw the pages in view first, then the rest
  const hr = host.getBoundingClientRect();
  const mid = hr.top + hr.height / 2;
  const dist = (i) => { const r = host.children[i].getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - mid); };
  const order = res.pages.map((_, i) => i).sort((a, b) => dist(a) - dist(b));
  for (const i of order) {
    if (token !== renderToken) return;
    const sheet = host.children[i];
    renderPage(sheet.querySelector('canvas'), res.pages[i], run, font.family);
    sheet.querySelector('.pn').textContent = `${i + 1} / ${res.pages.length}`;
    await new Promise((r) => requestAnimationFrame(r));
  }
  canvases = [...host.querySelectorAll('canvas')];
  lastPageCount = res.pages.length;
  applyZoom();
  $('#pageCount').textContent = `${res.pages.length} page${res.pages.length > 1 ? 's' : ''}`;
  status.textContent = res.missing?.length
    ? `${font.name} · not in your pages yet: ${res.missing.join(' ')} (closest font used) · seed ${cfg.seed}`
    : `${font.name} · seed ${cfg.seed}`;
  status.classList.remove('busy');
}

let zoom = saved.zoom || 'fit';
function applyZoom() {
  const host = $('#pages');
  const avail = host.clientWidth - 56;
  const w = zoom === 'fit' ? Math.min(avail, 820) : (PAGE_W * 96 / 72) * +zoom;
  host.querySelectorAll('canvas').forEach((c) => { c.style.width = w + 'px'; c.style.height = (w * 842 / 595) + 'px'; });
}
dropdown($('#correctionDd'), {
  value: cfg.correctionStyle || 'mix',
  options: [
    { value: 'mix', label: 'Both, at random', short: 'Both', hint: 'Scribbles and whitener, like a real notebook' },
    { value: 'scribble', label: 'Pen scribble', short: 'Scribble', hint: 'Mistakes scratched out with the pen' },
    { value: 'whitener', label: 'Whitener', hint: 'Correction fluid, rewritten on top' },
  ],
  onChange: (v) => { cfg.correctionStyle = v; persist(); schedule(); },
});
dropdown($('#penDd'), {
  value: cfg.penMode || 'mix',
  options: [
    { value: 'mix', label: 'Blue + black', hint: 'Headings, table headers and ruled lines in black; writing in blue' },
    { value: 'one', label: 'One pen', hint: 'Everything in the chosen ink' },
  ],
  onChange: (v) => { cfg.penMode = v; persist(); schedule(); },
});
dropdown($('#tableDd'), {
  value: cfg.tableStyle || 'pencil',
  options: [
    { value: 'pencil', label: 'Pencil grid', hint: 'Full grid ruled in dark pencil, like your register' },
    { value: 'ledger', label: 'Ledger', hint: 'Column lines only, rows on the printed rules' },
    { value: 'box', label: 'Boxed', hint: 'Top line, side borders and a line under the header' },
    { value: 'grid', label: 'Full grid', hint: 'A ruled line under every row' },
  ],
  onChange: (v) => { cfg.tableStyle = v; persist(); schedule(); },
});
dropdown($('#zoomDd'), {
  label: 'Zoom', value: zoom, align: 'end', compact: true,
  options: [
    { value: 'fit', label: 'Fit to width', short: 'Fit' },
    { value: '0.5', label: '50%' }, { value: '0.75', label: '75%' },
    { value: '1', label: '100%', hint: 'Actual A4 size' },
    { value: '1.25', label: '125%' }, { value: '1.5', label: '150%' },
  ],
  onChange: (v) => { zoom = v; applyZoom(); try { localStorage.setItem(STORE, JSON.stringify({ ...JSON.parse(localStorage.getItem(STORE) || '{}'), zoom })); } catch { /* ignore */ } },
});
const QUALITY = { compact: 0.7, balanced: 0.86, maximum: 0.96 };
dropdown($('#qualityDd'), {
  value: cfg.exportQuality || 'balanced', align: 'end', compact: true,
  options: [
    { value: 'compact', label: 'Compact', short: '', hint: 'Smallest file, for email & portals' },
    { value: 'balanced', label: 'Balanced', short: '', hint: 'Recommended · crisp and light' },
    { value: 'maximum', label: 'Maximum', short: '', hint: 'Largest file, print-ready detail' },
  ],
  onChange: (v) => { cfg.exportQuality = v; persist(); toast(`PDF quality: ${v[0].toUpperCase() + v.slice(1)}`); },
});
window.addEventListener('resize', () => { if (zoom === 'fit') applyZoom(); });

$('#reshuffle').addEventListener('click', () => {
  cfg.seed = (Math.random() * 1e9) | 0;
  persist(); schedule(0);
  toast('Rewritten with a fresh hand');
});

/* ------------------------------------------------------------ export */
function docName() {
  const d = currentDoc();
  const h = d.blocks?.find((b) => b.type === 'heading')?.text || 'handwritten';
  return h.replace(/[^\w\s-]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'handwritten';
}
$('#export').addEventListener('click', async () => {
  if (!canvases.length) return toast('Nothing to export yet');
  clearTimeout(renderT);
  if ($('#status').classList.contains('busy')) await render();
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  canvases.forEach((c, i) => {
    if (i) pdf.addPage('a4', 'p');
    pdf.addImage(c.toDataURL('image/jpeg', QUALITY[cfg.exportQuality] || 0.86), 'JPEG', 0, 0, 595.28, 841.89, undefined, 'FAST');
  });
  pdf.setProperties({ title: docName(), creator: 'Penned' });
  pdf.save(docName() + '.pdf');
  toast(`PDF exported · ${canvases.length} page${canvases.length > 1 ? 's' : ''}`);
});
$('#png').addEventListener('click', () => {
  if (!canvases.length) return;
  const host = $('#pages');
  const mid = host.getBoundingClientRect().top + host.clientHeight / 2;
  let best = canvases[0], bd = Infinity;
  canvases.forEach((c) => { const r = c.getBoundingClientRect(); const d = Math.abs((r.top + r.bottom) / 2 - mid); if (d < bd) { bd = d; best = c; } });
  const i = canvases.indexOf(best) + 1;
  const a = document.createElement('a');
  a.href = best.toDataURL('image/png');
  a.download = `${docName()}-page-${i}.png`;
  a.click();
});

/* ------------------------------------------------------------ match tab */
let analysis = null;
async function handleSample(file) {
  if (!file || !file.type.startsWith('image/')) return toast('Please choose an image (JPG or PNG)');
  $('#status').textContent = 'Reading your sample…';
  try {
    analysis = await analyzeImage(file);
  } catch (e) { console.error(e); return toast('Could not read that image'); }
  $('#analysis').hidden = false;
  $('#samplePreview').src = analysis.preview;
  const L = analysis.lighting;
  const dir = ['right', 'lower right', 'bottom', 'lower left', 'left', 'upper left', 'top', 'upper right'][Math.round(L.angle / 45) % 8];
  $('#readings').innerHTML = `
    <div class="reading"><div class="k">Ink</div><div class="v"><span class="dot" style="background:${analysis.ink}"></span>${analysis.ink}</div></div>
    <div class="reading"><div class="k">Slant</div><div class="v">${analysis.slant > 0 ? '+' : ''}${analysis.slant}° ${analysis.slant > 1 ? 'right' : analysis.slant < -1 ? 'left' : 'upright'}</div></div>
    <div class="reading"><div class="k">Light</div><div class="v">${L.intensity < 0.12 ? 'Even' : `Darker to the ${dir}`}</div></div>
    <div class="reading"><div class="k">Paper</div><div class="v"><span class="dot" style="background:${analysis.paper}"></span>${analysis.paper}</div></div>`;
  $('#status').textContent = '';
  drawCompare();
}
$('#sampleFile').addEventListener('change', (e) => handleSample(e.target.files[0]));
const drop = $('#drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => handleSample(e.dataTransfer.files[0]));
$('#applyAnalysis').addEventListener('click', () => {
  if (!analysis) return;
  cfg.ink = analysis.ink;
  cfg.slant = Math.max(-12, Math.min(18, analysis.slant));
  if (analysis.lighting.intensity >= 0.12) {
    cfg.lighting.mode = 'photo';
    cfg.lighting.angle = Math.round(analysis.lighting.angle);
    cfg.lighting.intensity = Math.min(1.5, Math.max(0.2, analysis.lighting.intensity));
    cfg.paper.tone = mixHex(analysis.paper, '#ffffff', 0.12);
    cfg.lighting.shadow = Math.min(1, 0.3 + analysis.lighting.intensity * 0.4);
  }
  syncControls(); persist(); schedule(0); drawCompare();
  toast('Applied from your sample');
});
function mixHex(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

let cmpT;
$('#compareText').addEventListener('input', () => { clearTimeout(cmpT); cmpT = setTimeout(drawCompare, 250); });
async function drawCompare() {
  const box = $('#compare');
  if (!$('[data-body="match"]').classList.contains('on')) return;
  const text = $('#compareText').value || 'The quick brown fox';
  box.innerHTML = '';
  for (const f of allFonts()) {
    await ensureFont(f.family);
    const outline = await loadOutline(f);
    const hand = f.hand ? await loadHand() : null;
    const run = {
      ...cfg, outline, hand, font: { family: f.family }, fallbacks: FONTS.map((x) => x.family).filter((x) => x !== f.family),
      paper: { ...cfg.paper, ruleTop: 30, marginLeft: 10, marginRight: 10, header: false },
    };
    const res = layout({ blocks: [{ type: 'paragraph', text }] }, run, measureCtx);
    const ops = res.pages[0].ops.filter((o) => o.y < 40);
    const sc = 2;
    const c = document.createElement('canvas');
    c.width = 400 * sc; c.height = 40 * sc;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fbf9f4'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(sc, sc);
    ctx.strokeStyle = 'rgba(84,92,104,.35)'; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(400, 30); ctx.stroke();
    ctx.fillStyle = cfg.ink; ctx.strokeStyle = cfg.ink; ctx.lineCap = 'round';
    drawOps(ctx, ops, f.family, cfg.ink);
    const wrap = document.createElement('div');
    wrap.className = 'cmp';
    wrap.dataset.id = f.id;
    wrap.dataset.tip = `Use ${f.name}`;
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'button');
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wrap.click(); } });
    wrap.appendChild(c);
    wrap.insertAdjacentHTML('beforeend', `<span class="n">${esc(f.name)}</span>`);
    wrap.addEventListener('click', () => { pickFont(f.id); toast(`Handwriting: ${f.name}`); });
    box.appendChild(wrap);
  }
  syncControls();
}

/* ------------------------------------------------------------ custom fonts (IndexedDB) */
const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open('penned', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('fonts', { keyPath: 'id' });
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function idbAll() {
  const db = await idb();
  return new Promise((res) => { const q = db.transaction('fonts').objectStore('fonts').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); });
}
async function idbPut(rec) {
  const db = await idb();
  return new Promise((res, rej) => { const t = db.transaction('fonts', 'readwrite'); t.objectStore('fonts').put(rec); t.oncomplete = res; t.onerror = () => rej(t.error); });
}
async function registerCustom(rec) {
  const family = 'Custom ' + rec.id;
  const face = new FontFace(family, rec.data);
  await face.load();
  document.fonts.add(face);
  if (!customFonts.find((f) => f.id === rec.id)) customFonts.push({ id: rec.id, family, name: rec.name, note: 'Your font', badge: 'Yours', data: rec.data });
}
$('#fontFile').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const rec = { id: 'c' + Date.now().toString(36), name: f.name.replace(/\.[^.]+$/, '').slice(0, 24), data: await f.arrayBuffer() };
  try {
    await registerCustom(rec);
    await idbPut(rec);
    clearMetricCache();
    buildFontList();
    pickFont(rec.id);
    drawCompare();
    toast(`Loaded “${rec.name}”, saved in this browser`);
  } catch (err) { console.error(err); toast('That font file could not be loaded'); }
});

/* ------------------------------------------------------------ boot */
(async function boot() {
  try { for (const rec of await idbAll()) await registerCustom(rec).catch(() => {}); } catch { /* private mode */ }
  buildFontList();
  buildInks();
  syncControls();
  if (source === 'json') applyJson();
  await Promise.all(FONTS.map((f) => ensureFont(f.family)));
  render();
})();
