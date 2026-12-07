// Penned UI kit: every interactive piece is drawn by us — no native tooltips,
// colour pickers, selects or checkbox chrome.

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const chevron = '<svg viewBox="0 0 24 24" class="chev" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>';
const tick = '<svg viewBox="0 0 24 24" class="tick" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

/* ================================================================ tooltips */
// Any element with data-tip (or a title, which is converted) gets a styled bubble.
let tipEl, tipT, tipFor;
export function initTooltips() {
  tipEl = document.createElement('div');
  tipEl.className = 'tip';
  tipEl.setAttribute('role', 'tooltip');
  document.body.appendChild(tipEl);
  const show = (el) => {
    const text = el.dataset.tip;
    if (!text) return;
    tipFor = el;
    clearTimeout(tipT);
    tipT = setTimeout(() => {
      tipEl.textContent = text;
      tipEl.classList.remove('below');
      const r = el.getBoundingClientRect();
      tipEl.style.left = '0px'; tipEl.style.top = '0px';
      tipEl.classList.add('on');
      const tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
      let x = r.left + r.width / 2 - tw / 2;
      x = Math.max(8, Math.min(innerWidth - tw - 8, x));
      let y = r.top - th - 10;
      if (y < 8) { y = r.bottom + 10; tipEl.classList.add('below'); }
      tipEl.style.left = x + 'px';
      tipEl.style.top = y + 'px';
      tipEl.style.setProperty('--ax', (r.left + r.width / 2 - x) + 'px');
    }, 380);
  };
  const hide = () => { clearTimeout(tipT); tipEl.classList.remove('on'); tipFor = null; };
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest('[title],[data-tip]');
    if (!el) return;
    if (el.hasAttribute('title')) { el.dataset.tip = el.getAttribute('title'); el.removeAttribute('title'); }
    if (el !== tipFor) show(el);
  });
  document.addEventListener('pointerout', (e) => {
    if (tipFor && !tipFor.contains(e.relatedTarget)) hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest('[data-tip]');
    if (el && e.target.matches(':focus-visible')) show(el);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide, true);
  addEventListener('scroll', hide, true);
}

/* ================================================================ popover base */
const openPops = new Set();
function placePopover(pop, anchor, align = 'start') {
  const r = anchor.getBoundingClientRect();
  pop.style.minWidth = r.width + 'px';
  pop.classList.remove('up');
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let x = align === 'end' ? r.right - pw : r.left;
  x = Math.max(8, Math.min(innerWidth - pw - 8, x));
  let y = r.bottom + 8;
  if (y + ph > innerHeight - 8 && r.top - ph - 8 > 8) { y = r.top - ph - 8; pop.classList.add('up'); }
  pop.style.left = x + 'px';
  pop.style.top = y + 'px';
}
function closeAll(except) { for (const p of [...openPops]) if (p !== except) p.close(); }
document.addEventListener('pointerdown', (e) => {
  for (const p of [...openPops]) if (!p.el.contains(e.target) && !p.anchor.contains(e.target)) p.close();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') for (const p of [...openPops]) { p.close(); p.anchor.focus(); } });
addEventListener('resize', () => closeAll());

/* ================================================================ dropdown */
// options: [{ value, label, hint? }]
export function dropdown(host, { options, value, onChange, align = 'start', label, compact = false }) {
  host.classList.add('dd');
  if (compact) host.classList.add('compact');
  const id = 'dd' + Math.random().toString(36).slice(2, 8);
  host.innerHTML = `<button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}">
      ${label ? `<span class="dd-lab">${esc(label)}</span>` : ''}<span class="dd-val"></span>${chevron}</button>`;
  const btn = host.querySelector('.dd-btn');
  const menu = document.createElement('div');
  menu.className = 'pop dd-menu';
  menu.id = id;
  menu.setAttribute('role', 'listbox');
  menu.tabIndex = -1;
  document.body.appendChild(menu);
  let cur = value, active = -1;

  const render = () => {
    menu.innerHTML = options.map((o, i) => `<div class="dd-opt${o.value === cur ? ' sel' : ''}${i === active ? ' act' : ''}" role="option" aria-selected="${o.value === cur}" data-i="${i}">
        <span class="dd-text"><span class="dd-l">${esc(o.label)}</span>${o.hint ? `<span class="dd-h">${esc(o.hint)}</span>` : ''}</span>${tick}</div>`).join('');
    const o = options.find((x) => x.value === cur);
    host.querySelector('.dd-val').textContent = o ? o.short || o.label : '';
  };
  const api = {
    el: menu, anchor: host,
    open() {
      closeAll(api);
      active = Math.max(0, options.findIndex((o) => o.value === cur));
      render();
      menu.classList.add('on');
      openPops.add(api);
      btn.setAttribute('aria-expanded', 'true');
      host.classList.add('open');
      placePopover(menu, btn, align);
      menu.focus({ preventScroll: true });
    },
    close() {
      menu.classList.remove('on');
      openPops.delete(api);
      btn.setAttribute('aria-expanded', 'false');
      host.classList.remove('open');
    },
    set(v, fire = false) { cur = v; render(); if (fire) onChange?.(v); },
    get value() { return cur; },
  };
  const choose = (i) => { api.set(options[i].value, true); api.close(); btn.focus(); };
  btn.addEventListener('click', () => (menu.classList.contains('on') ? api.close() : api.open()));
  btn.addEventListener('keydown', (e) => { if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); api.open(); } });
  menu.addEventListener('click', (e) => { const o = e.target.closest('.dd-opt'); if (o) choose(+o.dataset.i); });
  menu.addEventListener('pointermove', (e) => { const o = e.target.closest('.dd-opt'); if (o && +o.dataset.i !== active) { active = +o.dataset.i; render(); } });
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { active = (active + 1) % options.length; render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { active = (active - 1 + options.length) % options.length; render(); e.preventDefault(); }
    else if (e.key === 'Home') { active = 0; render(); e.preventDefault(); }
    else if (e.key === 'End') { active = options.length - 1; render(); e.preventDefault(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
    else if (e.key === 'Tab') api.close();
  });
  render();
  return api;
}

/* ================================================================ colour picker */
const hex2rgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map((c) => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgb2hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx];
}
function hsv2rgb(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5) * 255, f(3) * 255, f(1) * 255];
}

// trigger: a <button> we turn into a colour chip + hex label
export function colorField(trigger, { value, onChange, presets = [], title = 'Colour' }) {
  trigger.classList.add('color-btn');
  trigger.type = 'button';
  trigger.innerHTML = '<span class="chip"></span><span class="hex"></span>' + chevron;
  let [h, s, v] = rgb2hsv(...hex2rgb(value));
  let cur = value;

  const pop = document.createElement('div');
  pop.className = 'pop cp';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', title);
  pop.innerHTML = `
    <div class="cp-head"><span>${esc(title)}</span></div>
    <div class="cp-sv" tabindex="0" aria-label="Saturation and brightness"><div class="cp-knob"></div></div>
    <div class="cp-hue" tabindex="0" aria-label="Hue"><div class="cp-hknob"></div></div>
    <div class="cp-row"><span class="cp-prev"></span><span class="cp-hash">#</span><input class="text-in cp-hex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Hex colour"/></div>
    ${presets.length ? `<div class="cp-presets">${presets.map((p) => `<button type="button" class="cp-pre" data-v="${p.v}" data-tip="${esc(p.name)}" style="--c:${p.v}"></button>`).join('')}</div>` : ''}`;
  document.body.appendChild(pop);
  const sv = pop.querySelector('.cp-sv'), knob = pop.querySelector('.cp-knob');
  const hue = pop.querySelector('.cp-hue'), hk = pop.querySelector('.cp-hknob');
  const hexIn = pop.querySelector('.cp-hex'), prev = pop.querySelector('.cp-prev');

  const paint = (fromHex = false) => {
    sv.style.setProperty('--h', `hsl(${h} 100% 50%)`);
    knob.style.left = s * 100 + '%';
    knob.style.top = (1 - v) * 100 + '%';
    hk.style.left = (h / 360) * 100 + '%';
    knob.style.background = cur;
    prev.style.background = cur;
    if (!fromHex) hexIn.value = cur.slice(1).toUpperCase();
    trigger.querySelector('.chip').style.background = cur;
    trigger.querySelector('.hex').textContent = cur.toUpperCase();
    pop.querySelectorAll('.cp-pre').forEach((b) => b.classList.toggle('on', b.dataset.v.toLowerCase() === cur.toLowerCase()));
  };
  const commit = (fromHex) => { cur = rgb2hex(...hsv2rgb(h, s, v)); paint(fromHex); onChange?.(cur); };
  const drag = (el, fn) => {
    const move = (e) => { const r = el.getBoundingClientRect(); fn(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))); };
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId); move(e); el.classList.add('drag');
      const mv = (ev) => move(ev);
      const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.classList.remove('drag'); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
    });
  };
  drag(sv, (x, y) => { s = x; v = 1 - y; commit(); });
  drag(hue, (x) => { h = x * 360; commit(); });
  sv.addEventListener('keydown', (e) => {
    const st = e.shiftKey ? 0.1 : 0.02;
    if (e.key === 'ArrowLeft') s = Math.max(0, s - st); else if (e.key === 'ArrowRight') s = Math.min(1, s + st);
    else if (e.key === 'ArrowUp') v = Math.min(1, v + st); else if (e.key === 'ArrowDown') v = Math.max(0, v - st); else return;
    e.preventDefault(); commit();
  });
  hue.addEventListener('keydown', (e) => {
    const st = e.shiftKey ? 20 : 4;
    if (e.key === 'ArrowLeft') h = (h - st + 360) % 360; else if (e.key === 'ArrowRight') h = (h + st) % 360; else return;
    e.preventDefault(); commit();
  });
  hexIn.addEventListener('input', () => {
    const t = hexIn.value.replace(/[^0-9a-f]/gi, '').slice(0, 6);
    if (t !== hexIn.value) hexIn.value = t;
    if (t.length === 6 || t.length === 3) { [h, s, v] = rgb2hsv(...hex2rgb(t)); cur = rgb2hex(...hex2rgb(t)); paint(true); onChange?.(cur); }
  });
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('.cp-pre');
    if (b) { [h, s, v] = rgb2hsv(...hex2rgb(b.dataset.v)); commit(); }
  });

  const api = {
    el: pop, anchor: trigger,
    open() { closeAll(api); pop.classList.add('on'); openPops.add(api); trigger.classList.add('open'); trigger.setAttribute('aria-expanded', 'true'); placePopover(pop, trigger); sv.focus({ preventScroll: true }); },
    close() { pop.classList.remove('on'); openPops.delete(api); trigger.classList.remove('open'); trigger.setAttribute('aria-expanded', 'false'); },
    set(val) { if (!val || val.toLowerCase() === cur.toLowerCase()) return; cur = val; [h, s, v] = rgb2hsv(...hex2rgb(val)); paint(); },
  };
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.addEventListener('click', () => (pop.classList.contains('on') ? api.close() : api.open()));
  paint();
  return api;
}

/* ================================================================ highlighted editors */
// Wraps a textarea with a mirrored <pre> that carries colour-only highlighting.
export function highlightEditor(ta, mode) {
  const wrap = document.createElement('div');
  wrap.className = 'ed ' + (ta.classList.contains('mono') ? 'mono' : '');
  ta.parentNode.insertBefore(wrap, ta);
  const pre = document.createElement('pre');
  pre.className = 'ed-hl';
  pre.setAttribute('aria-hidden', 'true');
  wrap.append(pre, ta);
  ta.classList.add('ed-ta');
  const run = () => {
    const src = ta.value;
    pre.innerHTML = (mode === 'json' ? hlJSON(src) : hlCompose(src)) + (src.endsWith('\n') || !src ? ' ' : '') + '\n';
    pre.scrollTop = ta.scrollTop;
  };
  ta.addEventListener('input', run);
  ta.addEventListener('scroll', () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; });
  ta.addEventListener('focus', () => wrap.classList.add('focus'));
  ta.addEventListener('blur', () => wrap.classList.remove('focus'));
  run();
  return { refresh: run };
}

function hlInline(t) {
  // t is raw text: escape pieces while wrapping inline markup
  let out = '', i = 0;
  const re = /(\^\{[^}]*\}|\^[A-Za-z0-9.+\-*]+|_\{[^}]*\}|~~[^~]+~~|__[^_]+__|\*\*[^*]+\*\*)/g;
  let m;
  while ((m = re.exec(t))) {
    out += esc(t.slice(i, m.index));
    const s = m[0];
    const cls = s.startsWith('^') ? 't-sup' : s.startsWith('_{') ? 't-sub' : s.startsWith('~~') ? 't-strike' : s.startsWith('__') ? 't-u' : 't-b';
    out += `<span class="${cls}">${esc(s)}</span>`;
    i = m.index + s.length;
  }
  return out + esc(t.slice(i));
}
function hlCompose(src) {
  return src.split('\n').map((line, idx) => {
    let m;
    if (idx === 0 && (m = /^(\s*date\s*:)(.*)$/i.exec(line))) return `<span class="t-key">${esc(m[1])}</span><span class="t-meta">${esc(m[2])}</span>`;
    if (/^\s*(---|===)\s*$/.test(line)) return `<span class="t-rule">${esc(line)}</span>`;
    if ((m = /^(\s*##\s)(.*)$/.exec(line))) return `<span class="t-mark">${esc(m[1])}</span><span class="t-h2">${hlInline(m[2])}</span>`;
    if ((m = /^(\s*#\s)(.*)$/.exec(line))) return `<span class="t-mark">${esc(m[1])}</span><span class="t-h1">${hlInline(m[2])}</span>`;
    if ((m = /^(\s*@)(.*)$/.exec(line))) {
      const body = m[2].split('|').map((part) => {
        const k = part.indexOf(':');
        return k < 0 ? hlInline(part) : `<span class="t-key">${esc(part.slice(0, k + 1))}</span>${hlInline(part.slice(k + 1))}`;
      }).join('<span class="t-pipe">|</span>');
      return `<span class="t-mark">${esc(m[1])}</span>${body}`;
    }
    if ((m = /^(\s*\$[>^]?)(.*)$/.exec(line))) return `<span class="t-mark">${esc(m[1])}</span><span class="t-eq">${hlInline(m[2])}</span>`;
    if (/^\s*\|/.test(line)) return line.split('|').map((c) => (/^\s*:?-{2,}:?\s*$/.test(c) ? `<span class="t-rule">${esc(c)}</span>` : hlInline(c))).join('<span class="t-pipe">|</span>');
    if ((m = /^(\s*(?:[-*•]|\d+[.)])\s)(.*)$/.exec(line))) return `<span class="t-mark">${esc(m[1])}</span>${hlInline(m[2])}`;
    return hlInline(line);
  }).join('\n');
}
function hlJSON(src) {
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],])/g;
  let out = '', i = 0, m;
  while ((m = re.exec(src))) {
    out += esc(src.slice(i, m.index));
    if (m[1]) out += m[2] ? `<span class="j-key">${esc(m[1])}</span><span class="j-p">${esc(m[2])}</span>` : `<span class="j-str">${esc(m[1])}</span>`;
    else if (m[3]) out += `<span class="j-num">${m[3]}</span>`;
    else if (m[4]) out += `<span class="j-lit">${m[4]}</span>`;
    else out += `<span class="j-p">${esc(m[5])}</span>`;
    i = m.index + m[0].length;
  }
  return out + esc(src.slice(i));
}
