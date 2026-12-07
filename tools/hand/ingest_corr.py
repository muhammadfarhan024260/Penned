"""Cut correction marks out of generated pages in source-samples/gemini/:
gen_scribble.png -> pen scratch-outs (blue ink), gen_whitener.png -> correction-fluid patches (soft masks).
Writes work/gen/corr/*.png and corr.json; harvest.py packs scribbles into the letter atlas,
whiten.py adds the patches to the whitener atlas.
"""
import json, os
import numpy as np, cv2
from ingest_gen import printed_lines, line_y, ink_of

H = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(H, '..', '..', 'source-samples', 'gemini')
OUT = os.path.join(H, 'work', 'gen', 'corr'); os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT): os.remove(os.path.join(OUT, f))
P = 72
out = []

def rows_of(mask, lines, pitch, min_area):
    n, lab, st, cen = cv2.connectedComponentsWithStats(mask.astype(np.uint8))
    byline = {}
    for j in range(1, n):
        if st[j, 4] < min_area: continue
        li = next((i for i, ln in enumerate(lines) if line_y(ln, cen[j][0]) >= cen[j][1] - 0.3 * pitch), None)
        if li is not None: byline.setdefault(li, []).append(j)
    return lab, st, byline

def groups_of(js, st, gapx):
    gs = []
    for j in sorted(js, key=lambda j: st[j, 0]):
        x0, x1 = st[j, 0], st[j, 0] + st[j, 2]
        if gs and x0 <= gs[-1]['x1'] + gapx: gs[-1]['js'].append(j); gs[-1]['x1'] = max(gs[-1]['x1'], x1)
        else: gs.append({'js': [j], 'x0': x0, 'x1': x1})
    return gs

def cut_scribbles(p, dense=0.0):
    """pen scratch-outs; with dense > 0 only marks that dense with ink (a page that also has plain words)"""
    if not os.path.exists(p): return
    rgb = cv2.cvtColor(cv2.imread(p), cv2.COLOR_BGR2RGB)
    lines = printed_lines(rgb); pitch = float(np.median(np.diff([l[1] for l in lines])))
    ink = ink_of(rgb); ink[ink <= 35] = 0
    grow = cv2.dilate((ink > 35).astype(np.uint8), np.ones((7, 7), np.uint8))
    lab, st, byline = rows_of(grow, lines, pitch, 40)
    k = P / pitch
    for li in sorted(byline):
        for g in groups_of(byline[li], st, 0.25 * pitch):
            y0 = min(st[j, 1] for j in g['js']); y1 = max(st[j, 1] + st[j, 3] for j in g['js'])
            x0, x1 = g['x0'], g['x1']
            m = np.isin(lab[y0:y1, x0:x1], g['js'])
            crop = np.where(m, ink[y0:y1, x0:x1], 0).astype(np.uint8)
            if crop.shape[1] < pitch * (1.5 if dense else 0.4): continue
            if dense and (crop > 35).mean() < dense: continue
            im = cv2.resize(crop, (max(1, round(crop.shape[1] * k)), max(1, round(crop.shape[0] * k))), interpolation=cv2.INTER_AREA)
            f = f'scr_{len(out):02d}.png'; cv2.imwrite(os.path.join(OUT, f), im)
            out.append(dict(kind='scribble', file=f, top=round(float((y0 - line_y(lines[li], (x0 + x1) / 2)) * k / P), 4)))
    print(os.path.basename(p), 'scribbles so far', sum(o['kind'] == 'scribble' for o in out))

def cut_whitener(p):
    """correction fluid: whiter and more neutral than the cream paper; ink written on top is filled in"""
    if not os.path.exists(p): return
    rgb = cv2.cvtColor(cv2.imread(p), cv2.COLOR_BGR2RGB).astype(np.int32)
    lines = printed_lines(rgb.astype(np.uint8)); pitch = float(np.median(np.diff([l[1] for l in lines])))
    r_, g_, b_ = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    fluid = ((b_ - r_) > -9) & (rgb.min(2) > 205)
    fluid = cv2.morphologyEx(fluid.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    fluid = cv2.morphologyEx(fluid, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(fluid)
    k = P / pitch; nw = sum(o['kind'] == 'whitener' for o in out)
    for j in range(1, n):
        x, y, bw, bh, a = st[j]
        if a < pitch * pitch * 0.15 or bh < pitch * 0.25: continue
        m = (lab[y:y + bh, x:x + bw] == j).astype(np.uint8)
        # fill holes (streaks) so the patch is solid; soft 1.5 px rim
        ff = np.pad(m, 1).copy(); cv2.floodFill(ff, None, (0, 0), 2); m = ((ff[1:-1, 1:-1] != 2)).astype(np.float32)
        m = cv2.GaussianBlur(m, (0, 0), 1.2)
        im = cv2.resize((m * 255).astype(np.uint8), (max(1, round(bw * k)), max(1, round(bh * k))), interpolation=cv2.INTER_AREA)
        f = f'wht_{nw:02d}.png'; cv2.imwrite(os.path.join(OUT, f), im); nw += 1
        out.append(dict(kind='whitener', file=f))
    print(os.path.basename(p), 'whitener patches so far', nw)

cut_scribbles(os.path.join(SRC, 'gen_scribble.png'))
cut_scribbles(os.path.join(SRC, 'gen_corrected.png'), dense=0.3)
cut_whitener(os.path.join(SRC, 'gen_whitener.png'))
cut_whitener(os.path.join(SRC, 'gen_corrected.png'))
json.dump(out, open(os.path.join(OUT, 'corr.json'), 'w'), indent=0)
