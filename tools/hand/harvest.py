"""Step 3: cut labelled words and their letters into an alpha atlas for the site.
Outputs public/hand/atlas.png + public/hand/hand.json (no source names, no private lines)."""
import json, os, collections
import cv2, numpy as np

H = os.path.dirname(os.path.abspath(__file__))
W = os.path.join(H, 'work')
OUT = os.path.join(H, '..', '..', 'public', 'hand')
os.makedirs(OUT, exist_ok=True)
P = 72  # atlas pixels per rule pitch

words = json.load(open(os.path.join(W, 'words.json')))
labels = {}
for line in open(os.path.join(H, 'labels.tsv'), encoding='utf8'):
    if line.strip():
        a, t = line.rstrip('\n').split('\t'); labels[int(a)] = t

pages = {}
def page(name):
    if name not in pages:
        pages.clear()
        ink = cv2.imread(os.path.join(W, f'{name}_ink2.png'), 0)
        lab = np.load(os.path.join(W, f'{name}_lab.npy'))
        white = cv2.dilate(cv2.imread(os.path.join(W, f'{name}_white.png'), 0), np.ones((15, 15), np.uint8))
        pages[name] = (ink, lab, white)
    return pages[name]

def cut(ink, lab, comps, box):
    x1, y1, x2, y2 = max(0, box[0]), max(0, box[1]), box[2], box[3]
    sub = lab[y1:y2, x1:x2]
    m = np.isin(sub, comps).astype(np.uint8)
    m = cv2.dilate(m, np.ones((3, 3), np.uint8))
    a = (ink[y1:y2, x1:x2].astype(np.float32) * m)
    a = np.clip((a - 30) * 1.25, 0, 255).astype(np.uint8)  # drop paper haze, keep stroke density
    return a

glyph_items, word_items, gaps = [], [], []
skipped = collections.Counter()
for w in words:
    t = labels.get(w['id'])
    if not t or t in ('?', '#'): continue
    ink, lab, white = page(w['page'])
    pitch, base = w['pitch'], w['base']
    comps = w['comps']
    # stats of the word's components
    st = []
    for c in comps:
        ys, xs = np.nonzero(lab[w['y1']:w['y2'], w['x1']:w['x2']] == c)
        if len(xs) == 0: continue
        st.append(dict(c=c, x1=int(xs.min()) + w['x1'], x2=int(xs.max()) + w['x1'] + 1, y1=int(ys.min()) + w['y1'], y2=int(ys.max()) + w['y1'] + 1, a=len(xs)))
    # drop leftover fragments of printed/hand-ruled lines (flat, wide, thin), unless the text has a dash
    if not any(c in t for c in '-=_'):
        st = [x for x in st if not ((x['y2'] - x['y1']) < pitch * 0.11 and (x['x2'] - x['x1']) > pitch * 0.12 and (x['x2'] - x['x1']) > (x['y2'] - x['y1']) * 3)]
        st = [x for x in st if not ((x['y2'] - x['y1']) < pitch * 0.2 and (x['x2'] - x['x1']) > (x['y2'] - x['y1']) * 4.5 and (x['x2'] - x['x1']) > pitch * 0.25)]
    # drop underline traces: specks wholly under the baseline, flat stubs poking out in front of the word
    if st and not any(c in t for c in ',;_.'):
        low = lambda x: x['y1'] > base - pitch * 0.25
        flat = lambda x: (x['y2'] - x['y1']) < pitch * 0.2 and (x['x2'] - x['x1']) > (x['y2'] - x['y1']) * 2.5
        st = [x for x in st if not (
            (x['y1'] > base + pitch * 0.02 and x['a'] < pitch * pitch * 0.05)
            or (low(x) and x['a'] < pitch * pitch * 0.014)
            or (low(x) and flat(x) and x['a'] < pitch * pitch * 0.03))]
        if len(st) > 1 and t[0] not in 'ij':
            L0 = min(x['x1'] for x in st)
            st = [x for x in st if not (x['x1'] == L0 and x['a'] < pitch * pitch * 0.012)]
    if len(st) > 1 and not any(c in t for c in '-=_') and t[0] not in 'TtFfJ7':
        others = lambda x: min(o['x1'] for o in st if o is not x)
        st = [x for x in st if not ((x['y2'] - x['y1']) < pitch * 0.2 and (x['x2'] - x['x1']) > (x['y2'] - x['y1']) * 2.5 and x['x1'] < others(x) - pitch * 0.03)]
    # drop table-column residue: a thin straight upright at either end of the word
    if st:
        L_, R_ = min(x['x1'] for x in st), max(x['x2'] for x in st)
        tall = set('lI1|!()[]bdhkftJLT')
        def colres(x, ch):
            hh, ww = x['y2'] - x['y1'], x['x2'] - x['x1']
            return (ww < pitch * 0.1 and hh > pitch * 0.72 and ch not in tall) or (ww < pitch * 0.08 and hh > pitch * 0.95)
        st = [x for x in st if not ((x['x1'] == L_ and len(st) > 1 and colres(x, t[0])) or (x['x2'] == R_ and len(st) > 1 and colres(x, t[-1])))]
    if not st: continue
    box = (max(0, min(s['x1'] for s in st) - 2), max(0, min(s['y1'] for s in st) - 2), max(s['x2'] for s in st) + 2, max(s['y2'] for s in st) + 2)
    if (white[box[1]:box[3], box[0]:box[2]] > 0).mean() > 0.03: skipped['whitener'] += 1; continue
    k = P / pitch
    def norm(a): return cv2.resize(a, (max(1, round(a.shape[1] * k)), max(1, round(a.shape[0] * k))), interpolation=cv2.INTER_AREA)
    # whole word (or phrase) sprite
    wimg = cut(ink, lab, [s['c'] for s in st], box)
    if not any(c in t for c in '-=_'):
        # trim an underline joined to the first/last letter: edge columns whose only ink is a thin low band
        on = wimg > 60
        def thinlow(col):
            ys = np.nonzero(on[:, col])[0]
            if len(ys) == 0: return True
            return (ys.max() - ys.min()) < pitch * 0.13 and ys.min() > (base - box[1]) - pitch * 0.3
        L1 = 0
        while L1 < wimg.shape[1] - 1 and thinlow(L1): L1 += 1
        R1 = wimg.shape[1]
        while R1 > L1 + 1 and thinlow(R1 - 1): R1 -= 1
        if L1 > pitch * 0.08: wimg[:, :L1 - 1] = 0
        if wimg.shape[1] - R1 > pitch * 0.08: wimg[:, R1 + 1:] = 0
        # trim a straight column line glued to a bracket or letter at either end
        tallset = set('lI1|!bdhkfJLT')
        def bar_cut(img, ch):
            if ch in tallset: return 0
            cnt = (img > 18).sum(0)
            nzc = np.nonzero(cnt)[0]
            if not len(nzc): return 0
            st0 = nzc[0]; blk = int(pitch * 0.1)
            if cnt[st0:st0 + blk].max() < pitch * 0.7: return 0
            for c_ in range(st0 + 1, min(len(cnt), st0 + blk + int(pitch * 0.12))):
                if cnt[c_] < pitch * 0.12 and (c_ - st0) >= 2 and cnt[st0:c_].max() >= pitch * 0.7 and (cnt[c_:c_ + 3] < pitch * 0.12).all():
                    return c_ + 1
            return 0
        lc = bar_cut(wimg, t[0])
        if lc: wimg[:, :lc] = 0
        rc = bar_cut(wimg[:, ::-1], t[-1])
        if rc: wimg[:, wimg.shape[1] - rc:] = 0
        nz = np.nonzero((wimg > 0).any(0))[0]
        if len(nz): wimg = wimg[:, nz.min():nz.max() + 1]; box = (box[0] + nz.min(), box[1], box[0] + nz.max() + 1, box[3])
    cutrow = int(base - box[1] + pitch * 0.06)
    if not any(c in t for c in 'gjpqyf(),;_Q') and 0 < cutrow < wimg.shape[0]:
        wimg[cutrow:] = 0          # nothing of a word without descenders hangs below the line: it is underline
    elif 0 < cutrow < wimg.shape[0]:
        below = (wimg[cutrow:] > 60)
        runs = below.any(0).sum()
        if below.sum(1).max(initial=0) > wimg.shape[1] * 0.4: wimg = wimg * 0; skipped['underlined'] += 1
    underlined = False
    if not any(c in t for c in 'gjpqyf(),;_Q') and wimg.any():
        on_ = wimg > 60
        cols = np.nonzero(on_.any(0))[0]
        bot = np.array([np.nonzero(on_[:, c_])[0].max() for c_ in cols])
        mb = np.median(bot)
        # an underline is a long, dead-flat bottom edge at or below the letters' baseline
        tol = max(1.0, pitch * 0.02); best = 0; q0 = 0
        for q in range(1, len(bot) + 1):
            if q == len(bot) or abs(bot[q] - bot[q0]) > tol or cols[q] - cols[q - 1] > 1:
                if q - q0 > best and bot[q0:q].mean() >= mb - tol: best = q - q0
                q0 = q
        if best > pitch * 0.4: underlined = True
    rowfill = ((wimg > 60).sum(1) / max(1, wimg.shape[1])).max()
    desc = any(c in t for c in 'gjpqy')
    clipped = desc and (box[3] - base) < pitch * 0.22   # descender lost to a removed rule
    if rowfill < 0.62 and not clipped and wimg.any() and not underlined:
        word_items.append(dict(text=t, img=norm(wimg), top=(box[1] - base) / pitch))
    else: skipped['ruled/clipped'] = skipped.get('ruled/clipped', 0) + 1
    # letters: merge components that overlap horizontally (dots, crossbars, accents)
    st.sort(key=lambda s: s['x1'])
    cl = []
    for s in st:
        if cl:
            c = cl[-1]
            ov = min(c['x2'], s['x2']) - max(c['x1'], s['x1'])
            narrow = min(c['x2'] - c['x1'], s['x2'] - s['x1'])
            if ov > narrow * 0.55:
                c['cs'].append(s['c']); c['x1'] = min(c['x1'], s['x1']); c['x2'] = max(c['x2'], s['x2']); c['y1'] = min(c['y1'], s['y1']); c['y2'] = max(c['y2'], s['y2']); c['a'] += s['a']
                continue
        cl.append(dict(s, cs=[s['c']]))
    chars = [ch for ch in t if not ch.isspace()]
    n, m_ = len(chars), len(cl)
    if m_ > n or n == 0: skipped['count'] += 1; continue
    # assign k_i letters to each cluster (DP on widths), then cut wide clusters at ink minima
    widths = [c['x2'] - c['x1'] for c in cl]
    avg = sum(widths) / n
    INF = 1e18
    dp = [[INF] * (n + 1) for _ in range(m_ + 1)]; ch_ = [[0] * (n + 1) for _ in range(m_ + 1)]
    dp[0][0] = 0
    for i in range(1, m_ + 1):
        for j in range(i, n - (m_ - i) + 1):
            for kk in range(1, j - (i - 1) + 1):
                if dp[i - 1][j - kk] == INF: continue
                v = dp[i - 1][j - kk] + (widths[i - 1] - kk * avg) ** 2
                if v < dp[i][j]: dp[i][j] = v; ch_[i][j] = kk
    ks = []; j = n
    for i in range(m_, 0, -1): ks.append(ch_[i][j]); j -= ch_[i][j]
    ks.reverse()
    if dp[m_][n] / max(1, n) > (avg * 0.6) ** 2: skipped['badfit'] += 1; continue
    ci = 0; pieces = []
    for c, kk in zip(cl, ks):
        if kk == 1:
            pieces.append((c['cs'], c['x1'], c['x2'], c['y1'], c['y2'], False, False, False)); continue
        sub = np.isin(lab[c['y1']:c['y2'], c['x1']:c['x2']], c['cs'])
        prof = sub.sum(0).astype(float)
        cuts = [0]; wdt = c['x2'] - c['x1']
        for q in range(1, kk):
            tx = wdt * q / kk; r = max(2, int(wdt / kk * 0.35))
            lo, hi = max(cuts[-1] + 2, int(tx - r)), min(wdt - 2, int(tx + r))
            if hi <= lo: cuts.append(int(tx)); continue
            cuts.append(lo + int(np.argmin(prof[lo:hi])))
        cuts.append(wdt)
        for q in range(kk):
            xa, xb = c['x1'] + cuts[q], c['x1'] + cuts[q + 1]
            cols = sub[:, cuts[q]:cuts[q + 1]]
            rows = np.nonzero(cols.any(1))[0]
            if len(rows) == 0: pieces.append(None); continue
            pieces.append((c['cs'], xa, xb, c['y1'] + rows.min(), c['y1'] + rows.max() + 1, True, q > 0, q < kk - 1))
    for i, (pc, ch) in enumerate(zip(pieces, chars)):
        if pc is None or ch in '.,:;' and pc[5]: continue
        cs, xa, xb, ya, yb, wascut, cl_, cr_ = pc
        R = max(3, int(pitch * 0.05))  # fade-out overlap where a joined stroke was split
        b = (max(0, xa - (R if cl_ else 2)), max(0, ya - 2), xb + (R if cr_ else 2), yb + 2)
        a_ = cut(ink, lab, cs, b).astype(np.float32)
        lp = xa - b[0] if cl_ else 0; rp = b[2] - xb if cr_ else 0
        if lp: a_[:, :lp] *= np.linspace(0, 1, lp, endpoint=False)[None, :]
        if rp: a_[:, a_.shape[1] - rp:] *= np.linspace(1, 0, rp)[None, :]
        k_ = P / pitch
        glyph_items.append(dict(ch=ch, img=norm(a_.astype(np.uint8)), top=(b[1] - base) / pitch, cut=wascut, lp=round(lp * k_), rp=round(rp * k_), first=(i == 0 and not wascut and (ch.isupper() or ch in '/%#?'))))
        if i + 1 < len(pieces) and pieces[i + 1] and ' ' not in t:
            gaps.append((pieces[i + 1][1] - xb) / pitch)

# consistency filter: a letter is kept only if its nearest look-alikes carry the same label
from skimage.feature import hog
def feat(it):
    im = it['img']; h, w_ = im.shape; sz = max(h, w_)
    sq = np.zeros((sz, sz), np.uint8); sq[(sz - h) // 2:(sz - h) // 2 + h, (sz - w_) // 2:(sz - w_) // 2 + w_] = im
    f = hog(cv2.resize(sq, (32, 32), interpolation=cv2.INTER_AREA), orientations=9, pixels_per_cell=(8, 8), cells_per_block=(2, 2))
    return np.concatenate([f, [it['top'] * 4, h / P * 4, w_ / P * 3]])
FAM = {}
for grp in ['o0O', 'l1I|', 'sS', 'cC', 'vV', 'uU', 'xX', 'pP', 'wW', 'zZ', 'kK', 'yY']:
    for ch in grp: FAM[ch] = grp[0]
fam = lambda ch: FAM.get(ch, ch)
orig = list(glyph_items)
F = np.array([feat(g) for g in orig]); Fn = F / (np.linalg.norm(F, axis=1, keepdims=True) + 1e-9)
L = np.array([fam(g['ch']) for g in orig])
score = []
for i in range(len(orig)):
    d = 1 - Fn @ Fn[i]; d[i] = 9
    score.append(int((L[np.argsort(d)[:7]] == L[i]).sum()))
# width sanity: a cut piece much wider than its letter's typical width holds two letters
medw = {}
for ch in set(g['ch'] for g in orig):
    ws = [g['img'].shape[1] for g in orig if g['ch'] == ch and not g.get('cut')] or [g['img'].shape[1] for g in orig if g['ch'] == ch]
    medw[ch] = float(np.median(ws))
ok = lambda g: g['img'].shape[1] <= medw[g['ch']] * (1.22 if g.get('cut') else 1.4) and g['img'].shape[1] >= medw[g['ch']] * 0.55
glyph_items = [g for g, sc in zip(orig, score) if ok(g) and sc >= (5 if g.get('cut') else 4)]
have = collections.Counter(g['ch'] for g in glyph_items)
for ch in set(g['ch'] for g in orig):
    if have[ch] >= 6: continue
    cand = sorted([(sc + (2 if not g.get('cut') else 0), k) for k, (g, sc) in enumerate(zip(orig, score)) if g['ch'] == ch and ok(g) and (sc >= 2 or g.get('first'))], reverse=True)
    for _, k in cand[:6 - have[ch]]: glyph_items.append(orig[k])
print('letters kept', len(glyph_items), 'of', len(orig))
# keep the 30 most consistent samples per character, then apply manual rejects from review
sc_of = {id(g): sc + (4 if not g.get('cut') else 0) for g, sc in zip(orig, score)}
byc = collections.defaultdict(list)
for g_ in glyph_items: byc[g_['ch']].append(g_)
rej = {}
glyph_items = []
review = []
import hashlib
gkey = lambda g_: hashlib.md5(g_['img'].tobytes()).hexdigest()[:10]
rejk = set(json.load(open(os.path.join(H, 'reject_keys.json')))) if os.path.exists(os.path.join(H, 'reject_keys.json')) else set()
# a letter sliced out of joined writing can lose a stroke (n -> r, b -> t): use whole letters when there are enough
for ch in list(byc):
    byc[ch] = [g_ for g_ in byc[ch] if gkey(g_) not in rejk]
    whole = [g_ for g_ in byc[ch] if not g_.get('cut')]
    if len(whole) >= 3: byc[ch] = whole
for ch in sorted(byc):
    lst = sorted(byc[ch], key=lambda g_: -sc_of[id(g_)])[:30]
    lst = [g_ for g_ in sorted(byc[ch], key=lambda g_: -sc_of[id(g_)]) if gkey(g_) not in rejk][:30]
    review.append((ch, lst))
    glyph_items += lst
# review sheet: every kept sample, numbered
from PIL import Image, ImageDraw, ImageFont
fnt = ImageFont.truetype('arial.ttf', 14)
cw, chh = 56, 82
sheet = Image.new('L', (cw * 31, chh * len(review)), 255); d = ImageDraw.Draw(sheet)
for r, (ch, lst) in enumerate(review):
    d.text((4, r * chh + 30), repr(ch)[1:-1], fill=0, font=ImageFont.truetype('arial.ttf', 22))
    for i, g_ in enumerate(lst):
        im = Image.fromarray(255 - g_['img']); im.thumbnail((cw - 4, chh - 16))
        x0 = cw * (i + 1); sheet.paste(im, (x0 + 2, r * chh + 14))
        d.text((x0 + 2, r * chh), str(i), fill=120, font=fnt)
        if i in set(rej.get(ch, [])): d.line((x0, r * chh, x0 + cw, r * chh + chh), fill=0, width=2)
json.dump({ch: [gkey(g_) for g_ in lst] for ch, lst in review}, open(os.path.join(W, 'review_index.json'), 'w'))
for k_ in range(0, len(review), 14):
    sheet.crop((0, k_ * chh, sheet.width, min(sheet.height, (k_ + 14) * chh))).save(os.path.join(W, f'review_{k_ // 14}.png'))

# shelf-pack everything into one atlas
items = [('g', g) for g in glyph_items] + [('w', x) for x in word_items]
items.sort(key=lambda it: -it[1]['img'].shape[0])
AW = 2048; x = y = rowh = 0; placed = []
for kind, it in items:
    h, w_ = it['img'].shape
    if x + w_ + 2 > AW: x = 0; y += rowh + 2; rowh = 0
    placed.append((kind, it, x, y)); x += w_ + 2; rowh = max(rowh, h)
AH = y + rowh + 2
atlas = np.zeros((AH, AW), np.uint8)
glyphs, wordmap = collections.defaultdict(list), collections.defaultdict(list)
for kind, it, px, py in placed:
    h, w_ = it['img'].shape
    atlas[py:py + h, px:px + w_] = it['img']
    rec = [px, py, w_, h, round(it['top'], 4)] + ([it.get('lp', 0), it.get('rp', 0)] if kind == 'g' else [])
    (glyphs[it['ch']] if kind == 'g' else wordmap[it['text']]).append(rec)
rgba = np.zeros((AH, AW, 4), np.uint8); rgba[..., 3] = atlas
cv2.imwrite(os.path.join(OUT, 'atlas.png'), rgba, [cv2.IMWRITE_PNG_COMPRESSION, 9])
g = np.array(gaps) if gaps else np.array([0.05])
meta = dict(pitch=P, gap=dict(median=float(np.median(g)), p10=float(np.percentile(g, 10)), p90=float(np.percentile(g, 90))),
            glyphs=glyphs, words=wordmap)
json.dump(meta, open(os.path.join(OUT, 'hand.json'), 'w'), separators=(',', ':'))
print('atlas', AW, 'x', AH, 'glyphs', sum(len(v) for v in glyphs.values()), 'chars', len(glyphs), 'words', sum(len(v) for v in wordmap.values()), 'unique words', len(wordmap))
print('skipped', dict(skipped), 'gap', meta['gap'])
print('per char:', ' '.join(f'{k}:{len(v)}' for k, v in sorted(glyphs.items())))
