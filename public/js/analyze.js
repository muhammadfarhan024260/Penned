// Reads a photo/scan of real handwriting and estimates: ink colour, slant,
// stroke darkness, paper tone, and the lighting gradient (direction + strength).

export async function analyzeImage(file) {
  const img = await loadImage(file);
  const maxSide = 700;
  const s = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.round(img.width * s), h = Math.round(img.height * s);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];

  // local background (paper) via coarse grid of bright percentiles
  const G = 8;
  const gw = Math.ceil(w / G), gh = Math.ceil(h / G);
  const grid = [];
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
    const vals = [];
    for (let y = gy * gh; y < Math.min(h, (gy + 1) * gh); y += 2)
      for (let x = gx * gw; x < Math.min(w, (gx + 1) * gw); x += 2) vals.push(lum[y * w + x]);
    vals.sort((a, b) => a - b);
    const v = vals[Math.floor(vals.length * 0.7)] || 0;
    // pure-white areas (scanner footers, background) are not lit paper
    grid.push({ gx, gy, v, white: v > 238 });
  }
  const bgAt = (x, y) => {
    const gx = Math.min(G - 1, Math.floor(x / gw)), gy = Math.min(G - 1, Math.floor(y / gh));
    return grid[gy * G + gx].v;
  };

  // ink mask: clearly darker than the local paper
  const mask = new Uint8Array(w * h);
  const inkPx = [];
  const paperPx = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const bg = bgAt(x, y);
    if (lum[i] < bg * 0.62) { mask[i] = 1; inkPx.push(i); }
    else if (lum[i] > bg * 0.92 && (x + y) % 5 === 0) paperPx.push(i);
  }

  // ink colour: darkest 30% of ink pixels, then normalise to a pen-like value
  inkPx.sort((a, b) => lum[a] - lum[b]);
  // pen colour: the most saturated ink pixels (grey rules, logos and shadows drop out)
  const chroma = (i) => Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) - Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  const bySat = inkPx.slice(0, Math.floor(inkPx.length * 0.7)).sort((a, b) => chroma(b) - chroma(a));
  const core = bySat.slice(0, Math.max(1, Math.floor(bySat.length * 0.35)));
  const avg = (ids) => {
    let r = 0, g = 0, b = 0;
    for (const i of ids) { r += data[i * 4]; g += data[i * 4 + 1]; b += data[i * 4 + 2]; }
    const n = ids.length || 1;
    return [r / n, g / n, b / n];
  };
  const inkRaw = avg(core);
  const paperRaw = avg(paperPx);
  // remove paper/lighting cast: divide by paper colour (relative reflectance)
  const ink = inkRaw.map((v, j) => Math.max(0, Math.min(255, (v / Math.max(40, paperRaw[j])) * 235)));
  // deepen slightly — photos lift blacks
  // set to a fresh-pen darkness (luminance ~48) keeping the hue
  const lumI = 0.299 * ink[0] + 0.587 * ink[1] + 0.114 * ink[2];
  const inkHex = toHex(ink.map((v) => v * (48 / Math.max(1, lumI))));

  // slant via shear search maximising projection peakiness
  let best = 0, bestScore = -1;
  for (let deg = -25; deg <= 25; deg += 1) {
    const t = Math.tan((deg * Math.PI) / 180);
    const hist = new Float32Array(w + h);
    for (const i of inkPx) {
      const x = i % w, y = (i / w) | 0;
      const sx = Math.round(x + (y - h / 2) * t + h / 2);
      if (sx >= 0 && sx < hist.length) hist[sx]++;
    }
    let sc = 0;
    for (const v of hist) sc += v * v;
    if (sc > bestScore) { bestScore = sc; best = deg; }
  }

  // lighting: fit plane to paper brightness over grid → direction & strength
  const lit = grid.filter((g) => !g.white);
  const use = lit.length >= 12 ? lit : grid;
  const mean = use.reduce((a, g) => a + g.v, 0) / use.length;
  const mx = use.reduce((a, g) => a + g.gx, 0) / use.length, my = use.reduce((a, g) => a + g.gy, 0) / use.length;
  let sxx = 0, syy = 0, sxy = 0, sxv = 0, syv = 0;
  for (const g of use) { const dx = g.gx - mx, dy = g.gy - my, dv = g.v - mean; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; sxv += dx * dv; syv += dy * dv; }
  const det = sxx * syy - sxy * sxy || 1;
  const ax = (sxv * syy - syv * sxy) / det, ay = (syv * sxx - sxv * sxy) / det; // brightness slope per cell
  const span = Math.hypot(ax, ay) * G;
  const strength = Math.max(0, Math.min(1.5, (span / Math.max(60, mean)) * 2.4));
  // gradient angle points dark side (engine: 0 = light at left, dark at right)
  const angle = (Math.atan2(-ay, -ax) * 180) / Math.PI;
  const darkest = Math.min(...use.map((g) => g.v));
  const brightest = Math.max(...use.map((g) => g.v));

  const inkShare = inkPx.length / (w * h);

  return {
    ink: inkHex,
    inkRaw: toHex(inkRaw),
    paper: toHex(paperRaw.map((v) => Math.min(255, v * 1.07))), // real paper tone (lighting is re-applied on top, so lift a little)
    slant: best, // positive = right-leaning (matches engine skew)
    lighting: { angle: (angle + 360) % 360, intensity: +strength.toFixed(2), unevenness: Math.round(brightest - darkest) },
    inkShare,
    preview: c.toDataURL('image/jpeg', 0.8),
  };
}

function loadImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => { res(im); URL.revokeObjectURL(url); };
    im.onerror = rej;
    im.src = url;
  });
}
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
