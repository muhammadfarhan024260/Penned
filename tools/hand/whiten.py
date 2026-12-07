"""Step 4: cut the writer's real correction-fluid dabs (soft alpha shapes) into public/hand/white.png."""
import json, glob, os
import cv2, numpy as np
H = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(H, 'work')
OUT = os.path.join(H, '..', '..', 'public', 'hand')
P = 72
items = []
for mp in sorted(glob.glob(os.path.join(W, 'p*_meta.json'))):
    m = json.load(open(mp)); name = m['name']; pitch = m['pitch']
    rgb = cv2.imread(os.path.join(W, f'{name}_rgb.png'))
    g = cv2.cvtColor(rgb, cv2.COLOR_BGR2GRAY).astype(np.float32)
    bg = cv2.GaussianBlur(cv2.medianBlur(g.astype(np.uint8), 101).astype(np.float32), (0, 0), 25)
    white = np.clip((g - bg - 8) / 22, 0, 1)
    ink = cv2.imread(os.path.join(W, f'{name}_ink.png'), 0) > 60
    # writing on top of a dab leaves holes: close them so the dab is whole
    halo = cv2.dilate(ink.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0   # sharpening glow around strokes
    core = ((white > 0.5) & ~halo).astype(np.uint8)
    core = cv2.morphologyEx(core, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    nc, lc, sc_, _ = cv2.connectedComponentsWithStats(core)
    small = np.isin(lc, [j for j in range(1, nc) if sc_[j, 4] < pitch * pitch * 0.03])
    core[small] = 0
    closed = cv2.morphologyEx(core | (ink & (cv2.dilate(core, np.ones((11, 11), np.uint8)) > 0)).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((13, 13), np.uint8))
    white = np.maximum(white, cv2.GaussianBlur(closed.astype(np.float32), (0, 0), 2) * 0.92)
    mask = cv2.morphologyEx(closed, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(cv2.dilate(mask, np.ones((5, 5), np.uint8)))
    h, w = g.shape
    for i in range(1, n):
        x, y, bw, bh, a = st[i]
        if a < pitch * pitch * 0.08 or bh < pitch * 0.28 or bh > pitch * 1.8 or bw > pitch * 7: continue
        if y < h * 0.04 or y + bh > h * 0.97 or x < 5 or x + bw > w - 5: continue   # page edges / glare
        crop = white[y:y + bh, x:x + bw] * cv2.GaussianBlur((lab[y:y + bh, x:x + bw] == i).astype(np.float32), (0, 0), 1.5)
        if crop.mean() < 0.25: continue
        k = P / pitch
        im = cv2.resize((crop * 255).astype(np.uint8), (max(1, int(bw * k)), max(1, int(bh * k))), interpolation=cv2.INTER_AREA)
        items.append(im)
gen_ = []   # generated correction-fluid patches (ingest_corr.py): whole patch shapes
_cj = os.path.join(W, 'gen', 'corr', 'corr.json')
if os.path.exists(_cj):
    for o in json.load(open(_cj)):
        if o['kind'] == 'whitener': gen_.append(cv2.imread(os.path.join(W, 'gen', 'corr', o['file']), cv2.IMREAD_GRAYSCALE))
items = [(im, 0) for im in items] + [(im, 1) for im in gen_]
items.sort(key=lambda a: -a[0].shape[0])
AW = 1024; x = y = rh = 0; pos = []
for im, _ in items:
    h_, w_ = im.shape
    if x + w_ + 2 > AW: x = 0; y += rh + 2; rh = 0
    pos.append((x, y)); x += w_ + 2; rh = max(rh, h_)
atlas = np.zeros((y + rh + 2, AW, 4), np.uint8)
recs = []
for (im, gflag), (px, py) in zip(items, pos):
    h_, w_ = im.shape; atlas[py:py + h_, px:px + w_, 3] = im; recs.append([px, py, w_, h_] + ([1] if gflag else []))
cv2.imwrite(os.path.join(OUT, 'white.png'), atlas)
meta = json.load(open(os.path.join(OUT, 'hand.json'))); meta['whiteouts'] = recs
json.dump(meta, open(os.path.join(OUT, 'hand.json'), 'w'), separators=(',', ':'))
print('whitener dabs', len(recs), 'atlas', atlas.shape[:2])
sheet = 255 - atlas[..., 3]
cv2.imwrite(os.path.join(W, 'white_review.png'), sheet)
