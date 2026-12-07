"""Step 3: cut labelled words and their letters into an alpha atlas for the site.
Outputs public/hand/atlas.png + public/hand/hand.json (no source names, no private lines)."""
import json, os, collections
import cv2, numpy as np

H = os.path.dirname(os.path.abspath(__file__))
W = os.path.join(H, 'work')
OUT = os.environ.get('PENNED_OUT') or os.path.join(H, '..', '..', 'public', 'hand')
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
# the writer's size drifts page to page: bring every page to their typical letter height
import collections as _c
_ph = _c.defaultdict(list)
for w in words: _ph[w['page']].append((w['y2'] - w['y1']) / w['pitch'])
_med = float(np.median([np.median(v) for v in _ph.values()]))
PF = {pg: float(np.clip(_med / np.median(v), 0.8, 1.25)) for pg, v in _ph.items()}
print('page size factors', {k: round(v, 2) for k, v in PF.items()})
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
    pf = PF.get(w['page'], 1.0)
    k = P / pitch * pf
    def norm(a): return cv2.resize(a, (max(1, round(a.shape[1] * k)), max(1, round(a.shape[0] * k))), interpolation=cv2.INTER_AREA)
    # whole word (or phrase) sprite
    wimg = cut(ink, lab, [s['c'] for s in st], box)
    # the writing's own baseline: bottom of the dense letter band (descenders are thin, so they drop out)
    rc_ = (wimg > 60).sum(1).astype(float)
    if rc_.max() > 0:
        dense = np.nonzero(rc_ >= rc_.max() * 0.35)[0]
        wb = box[1] + dense.max() + 1
        base = float(np.clip(wb, w['base'] - pitch * 0.45, w['base'] + pitch * 0.1))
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
    cutrow = int(base - box[1] + pitch * 0.14)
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
        _wi = norm(wimg); word_items.append(dict(text=t, img=_wi, top=(box[1] - base) / pitch * pf, key='w' + __import__('hashlib').md5(_wi.tobytes()).hexdigest()[:10]))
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
    # capitals that start a word and stand apart from the next letter: take them as they are
    if t[0] in 'IYLTGHNMW' and cl and (cl[0]['x2'] - cl[0]['x1']) < pitch * 0.5 and len(cl) > 1 and cl[1]['x1'] - cl[0]['x2'] > 1:
        c0 = cl[0]; b0 = (max(0, c0['x1'] - 2), max(0, c0['y1'] - 2), c0['x2'] + 2, c0['y2'] + 2)
        pf_ = PF.get(w['page'], 1.0)
        glyph_items.append(dict(ch=t[0], img=cv2.resize(cut(ink, lab, c0['cs'], b0), None, fx=P / pitch * pf_, fy=P / pitch * pf_, interpolation=cv2.INTER_AREA),
                                top=(b0[1] - base) / pitch * pf_, cut=False, lp=0, rp=0, first=True, cap=True))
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
        k_ = P / pitch * pf
        glyph_items.append(dict(ch=ch, img=norm(a_.astype(np.uint8)), top=(b[1] - base) / pitch * pf, cut=wascut, lp=round(lp * k_), rp=round(rp * k_), first=(i == 0 and not wascut and (ch.isupper() or ch in '/%#?'))))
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
import hashlib as _hl
_rawkey = lambda g_: _hl.md5(g_['img'].tobytes()).hexdigest()[:10]
acck = set(json.load(open(os.path.join(H, 'accept_keys.json')))) if os.path.exists(os.path.join(H, 'accept_keys.json')) else set()
_in = set(id(g_) for g_ in glyph_items)
glyph_items += [g_ for g_ in orig if _rawkey(g_) in acck and id(g_) not in _in]
for g_ in orig:
    if _rawkey(g_) in acck: g_['picked'] = True
# candidate sheets: every sample of every character, large, on its baseline; kept ones framed
from PIL import Image as _I, ImageDraw as _D, ImageFont as _F
_kept = set(id(g_) for g_ in glyph_items)
_byall = collections.defaultdict(list)
for g_, sc in zip(orig, score): _byall[g_['ch']].append((sc + (4 if not g_.get('cut') else 0), g_))
_idx = {}
_chars = sorted(_byall)
CW, CH, PER = 84, 132, 6
_f = _F.truetype('arial.ttf', 13); _fb = _F.truetype('arial.ttf', 26)
for sh in range(0, len(_chars), PER):
    grp = _chars[sh:sh + PER]
    rows_ = []
    for ch in grp:
        lst = [g_ for _, g_ in sorted(_byall[ch], key=lambda t_: -t_[0])][:48]
        _idx[ch] = [_rawkey(g_) for g_ in lst]
        rows_.append((ch, lst))
    nr = sum((len(l) + 15) // 16 for _, l in rows_)
    im = _I.new('L', (CW * 17, CH * nr), 255); d = _D.Draw(im)
    r = 0
    for ch, lst in rows_:
        for i, g_ in enumerate(lst):
            rr, cc = r + i // 16, 1 + i % 16
            x0, y0 = cc * CW, rr * CH
            base_y = y0 + 92
            d.line((x0 + 2, base_y, x0 + CW - 2, base_y), fill=200)
            g_im = _I.fromarray(255 - g_['img'])
            sc_ = min(1.0, (CW - 6) / g_im.width, (CH - 20) / g_im.height)
            if sc_ < 1: g_im = g_im.resize((max(1, int(g_im.width * sc_)), max(1, int(g_im.height * sc_))))
            ty = int(base_y + g_['top'] * 72 * sc_)
            im.paste(g_im, (x0 + 3, max(y0 + 14, min(ty, y0 + CH - g_im.height))))
            d.text((x0 + 2, y0), str(i) + ('c' if g_.get('cut') else ''), fill=90, font=_f)
            if id(g_) in _kept: d.rectangle((x0, y0, x0 + CW - 1, y0 + CH - 1), outline=0, width=2)
        d.text((8, r * CH + 40), ch, fill=0, font=_fb)
        r += (len(lst) + 15) // 16
    im.save(os.path.join(W, f'cand_{sh // PER:02d}.png'))
json.dump(_idx, open(os.path.join(W, 'cand_index.json'), 'w'))
print('letters kept', len(glyph_items), 'of', len(orig))
# keep the 30 most consistent samples per character, then apply manual rejects from review
sc_of = {id(g): sc + (4 if not g.get('cut') else 0) for g, sc in zip(orig, score)}
byc = collections.defaultdict(list)
for g_ in glyph_items: byc[g_['ch']].append(g_)
rej = {}
glyph_items = []
review = []
import hashlib
gkey = lambda g_: g_.get('key') or hashlib.md5(g_['img'].tobytes()).hexdigest()[:10]
rejk = set(json.load(open(os.path.join(H, 'reject_keys.json')))) if os.path.exists(os.path.join(H, 'reject_keys.json')) else set()
# a letter sliced out of joined writing can lose a stroke (n -> r, b -> t): use whole letters when there are enough
for ch in list(byc):
    for g_ in byc[ch]: g_['key'] = gkey(g_)
    byc[ch] = [g_ for g_ in byc[ch] if gkey(g_) not in rejk]
    whole = [g_ for g_ in byc[ch] if not g_.get('cut') or g_.get('picked')]
    if len(whole) >= 3: byc[ch] = whole
# generated practice samples (ingest_gen.py): only approved ones, or all of them for a preview build
_gj = os.path.join(W, 'gen', 'gen.json')
if os.path.exists(_gj):
    _acc = set(json.load(open(os.path.join(H, 'gen_accept.json')))) if os.path.exists(os.path.join(H, 'gen_accept.json')) else set()
    _all = os.environ.get('PENNED_GEN') == 'all'
    for o in json.load(open(_gj, encoding='utf8')):
        if not (_all or o['key'] in _acc) or o['key'] in rejk: continue
        gi = cv2.imread(os.path.join(W, 'gen', o['file']), cv2.IMREAD_GRAYSCALE)
        g_ = dict(ch=o['ch'], img=gi, top=o['top'], lp=0, rp=0, key=o['key'], gen=True)
        sc_of[id(g_)] = -1          # the writer's own samples rank first
        byc[o['ch']].append(g_)
# even out each letter: same height as its typical sample (keeps the bottom line), same ink darkness
def clean_ink(img):
    strong = (img > 90).astype(np.uint8)
    near = cv2.dilate(strong, np.ones((5, 5), np.uint8)) > 0
    out = img.copy(); out[~near] = 0; out[out < 28] = 0
    # drop tiny islands (specks, rule residue)
    n_, lab_, st_, _ = cv2.connectedComponentsWithStats((out > 0).astype(np.uint8))
    big = st_[1:, 4].max() if n_ > 1 else 0
    for j in range(1, n_):
        if st_[j, 4] < max(12, big * 0.03): out[lab_ == j] = 0
    return out
def even_ink(img):
    img = clean_ink(img)
    v = img[img > 30]
    if len(v) < 20: return img
    k_ = 235.0 / max(60.0, np.percentile(v, 90))
    return np.clip(img.astype(np.float32) * k_, 0, 255).astype(np.uint8)
# a letter keeps only its own strokes: stray dots/full stops that rode along are dropped
MULTI = set('ij:;=%?!".,&' + "'" + chr(247))
def own_strokes(img):
    n_, lab_, st_, _ = cv2.connectedComponentsWithStats((img > 40).astype(np.uint8))
    if n_ <= 2: return img
    big = st_[1:, 4].max()
    keep = np.zeros(n_, bool); keep[0] = True
    for j in range(1, n_): keep[j] = st_[j, 4] >= big * 0.22
    out = img.copy(); out[~keep[lab_]] = 0
    return out
for ch in list(byc):
    if ch not in MULTI:
        for g_ in byc[ch]: g_['img'] = own_strokes(g_['img'])
for ch in list(byc):
    hs = [g_['img'].shape[0] for g_ in byc[ch]]
    mh = float(np.median(hs)) if hs else 0
    for g_ in byc[ch]:
        g_['img'] = even_ink(g_['img'])
        h0 = g_['img'].shape[0]
        f = float(np.clip(mh / h0, 0.85, 1.18)) if h0 else 1
        if abs(f - 1) > 0.04:
            bottom = g_['top'] + h0 / P
            im = g_['img']
            g_['img'] = cv2.resize(im, (max(1, round(im.shape[1] * f)), max(1, round(h0 * f))), interpolation=cv2.INTER_AREA)
            g_['top'] = bottom - g_['img'].shape[0] / P
            g_['lp'] = round(g_.get('lp', 0) * f); g_['rp'] = round(g_.get('rp', 0) * f)
# letters of one height class share one size (a short c beside a tall s reads as letters drifting off the line)
for grp_ in ('acemnorsuvwxz', 'bdhlt'):
    meds_ = {c: float(np.median([g_['img'].shape[0] for g_ in byc[c]])) for c in grp_ if byc.get(c)}
    if len(meds_) < 3: continue
    tgt_ = float(np.median(list(meds_.values())))
    for c, mh_ in meds_.items():
        f = (tgt_ / mh_) ** 0.7
        if abs(f - 1) < 0.03: continue
        for g_ in byc[c]:
            im = g_['img']; bottom = g_['top'] + im.shape[0] / P
            g_['img'] = cv2.resize(im, (max(1, round(im.shape[1] * f)), max(1, round(im.shape[0] * f))), interpolation=cv2.INTER_AREA)
            g_['top'] = bottom - g_['img'].shape[0] / P
            g_['lp'] = round(g_.get('lp', 0) * f); g_['rp'] = round(g_.get('rp', 0) * f)
# every sample of a letter sits on the same line: its bottom goes to the letter's typical bottom
for ch in list(byc):
    bots = [g_['top'] + g_['img'].shape[0] / P for g_ in byc[ch]]
    if not bots: continue
    mb_ = float(np.median(bots))
    if ch.isalnum() and ch not in 'gjpqyJQ': mb_ = 0.02     # sits on the line
    if ch in ',;':   # a comma hangs from the line: short tick, mostly below it
        for g_ in byc[ch]:
            im = g_['img']; f = min(1.0, 0.2 * P / max(1, im.shape[0]))
            if f < 1: g_['img'] = cv2.resize(im, (max(1, round(im.shape[1] * f)), max(1, round(im.shape[0] * f))), interpolation=cv2.INTER_AREA)
        mb_ = 0.13 if ch == ',' else mb_
    for g_ in byc[ch]:
        g_['top'] = mb_ - g_['img'].shape[0] / P
# the multiplication sign: about 60% of a digit's height, centred on the digits' middle
if byc.get('×'):
    _dh = float(np.median([g_['img'].shape[0] for d_ in '0123456789' for g_ in byc.get(d_, [])])) / P
    for g_ in byc['×']:
        im = g_['img']; f = (_dh * 0.6 * P) / max(1, im.shape[0])
        g_['img'] = cv2.resize(im, (max(1, round(im.shape[1] * f)), max(1, round(im.shape[0] * f))), interpolation=cv2.INTER_AREA)
        g_['top'] = -0.02 - _dh / 2 - g_['img'].shape[0] / P / 2
word_items = [dict(x, img=even_ink(x['img'])) for x in word_items]
for ch in sorted(byc):
    lst = sorted(byc[ch], key=lambda g_: -sc_of[id(g_)])[:30]
    lst = [g_ for g_ in sorted(byc[ch], key=lambda g_: -sc_of[id(g_)]) if gkey(g_) not in rejk][:30]
    # a sample far shorter than its siblings is a cut-off piece (e.g. a p with no stem), not a whole letter
    if ch.isalnum() and len(lst) >= 4:
        mh_ = float(np.median([g_['img'].shape[0] for g_ in lst]))
        lst = [g_ for g_ in lst if g_['img'].shape[0] >= mh_ * 0.78]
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

word_items = [x for x in word_items if x.get('key') not in rejk]
import re as _re
word_items = [x for x in word_items if not _re.fullmatch(r"[\d.,%()+\-=/:]+", x['text'])]   # numbers are built from single digits
# whole-word samples are single clean words only: phrases (two words cut as one) and words carrying brackets or symbols are built letter by letter
word_items = [x for x in word_items if _re.fullmatch(r"[A-Za-z][A-Za-z'\-]*[.,:;]?", x['text'])]
# shelf-pack everything into one atlas
items = [('g', g) for g in glyph_items] + [('w', x) for x in word_items]
# pen scratch-outs (ingest_corr.py): drawn in the same ink as the writing, so they live in this atlas
_cj = os.path.join(W, 'gen', 'corr', 'corr.json')
if os.path.exists(_cj):
    for o in json.load(open(_cj)):
        if o['kind'] == 'scribble':
            items.append(('s', dict(img=cv2.imread(os.path.join(W, 'gen', 'corr', o['file']), cv2.IMREAD_GRAYSCALE), top=o['top'])))
items.sort(key=lambda it: -it[1]['img'].shape[0])
AW = 2048; x = y = rowh = 0; placed = []
for kind, it in items:
    h, w_ = it['img'].shape
    if x + w_ + 2 > AW: x = 0; y += rowh + 2; rowh = 0
    placed.append((kind, it, x, y)); x += w_ + 2; rowh = max(rowh, h)
AH = y + rowh + 2
atlas = np.zeros((AH, AW), np.uint8)
glyphs, wordmap = collections.defaultdict(list), collections.defaultdict(list)
scribbles = []
sheet_idx = {'glyphs': collections.defaultdict(list), 'words': collections.defaultdict(list)}
for kind, it, px, py in placed:
    if kind == 's':
        h, w_ = it['img'].shape; atlas[py:py + h, px:px + w_] = it['img']; scribbles.append([px, py, w_, h, round(it['top'], 4)]); continue
    sheet_idx['glyphs' if kind == 'g' else 'words'][it['ch'] if kind == 'g' else it['text']].append(it.get('key') or gkey(it))
    h, w_ = it['img'].shape
    atlas[py:py + h, px:px + w_] = it['img']
    rec = [px, py, w_, h, round(it['top'], 4)] + ([it.get('lp', 0), it.get('rp', 0)] + ([1] if it.get('gen') else []) if kind == 'g' else [])
    (glyphs[it['ch']] if kind == 'g' else wordmap[it['text']]).append(rec)
rgba = np.zeros((AH, AW, 4), np.uint8); rgba[..., 3] = atlas
cv2.imwrite(os.path.join(OUT, 'atlas.png'), rgba, [cv2.IMWRITE_PNG_COMPRESSION, 9])
g = np.array(gaps) if gaps else np.array([0.05])
meta = dict(pitch=P, gap=dict(median=float(np.median(g)), p10=float(np.percentile(g, 10)), p90=float(np.percentile(g, 90))),
            glyphs=glyphs, words=wordmap, scribbles=scribbles)
json.dump(meta, open(os.path.join(OUT, 'hand.json'), 'w'), separators=(',', ':'))
json.dump(sheet_idx, open(os.path.join(W, 'sheet_index.json'), 'w'))
print('atlas', AW, 'x', AH, 'glyphs', sum(len(v) for v in glyphs.values()), 'chars', len(glyphs), 'words', sum(len(v) for v in wordmap.values()), 'unique words', len(wordmap))
print('skipped', dict(skipped), 'gap', meta['gap'])
print('per char:', ' '.join(f'{k}:{len(v)}' for k, v in sorted(glyphs.items())))
