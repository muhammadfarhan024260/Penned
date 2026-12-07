"""Cut single characters out of generated practice pages (source-samples/gemini/gen_page*.png).

Each page is ruled paper with one row per printed line: 8 separated characters, then a couple of words.
The characters are cut, scaled so they match the writer's own letter sizes, and written to
work/gen/ with gen.json. harvest.py only uses the ones listed in gen_accept.json (or all of them
when PENNED_GEN=all is set, for previews).
"""
import json, os, hashlib
import numpy as np, cv2

H = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(H, '..', '..', 'source-samples', 'gemini')
OUT = os.path.join(H, 'work', 'gen'); os.makedirs(OUT, exist_ok=True)
P = 72
LAYOUT = {
    'gen_page1.png': ['G' * 8, 'H' * 8, 'K' * 8, 'M' * 8, 'N' * 8, 'Q' * 8, 'U' * 8, 'W' * 8, 'X' * 8, 'Z' * 8, 'IIIILLLL', 'TTTTYYYY'],
    'gen_page2.png': ['q' * 8, 'j' * 8, 'z' * 8, 'w' * 8, 'g' * 8, '????!!!!', '////%%%%', '""""' + "''''", '=' * 8],
    'gen_page4.png': ['×' * 8, '×' * 8],
    'gen_page3.png': ['h' * 8, 'BBBBFFFF', 'OOOOYYYY', 'IIII????', '!!!!////', '%%%%' + '""""', '$$$$####', '****@@@@', '[[[[]]]]', '<<<<>>>>'],
}
meta = json.load(open(os.path.join(H, '..', '..', 'public', 'hand', 'hand.json')))
def med_h(chars):
    return float(np.median([r[3] for c in chars for r in meta['glyphs'].get(c, [])]))
USER_CAP = med_h('ABCDEFOPRS')      # writer's capital height (atlas px)
USER_XH = med_h('aceorsuvx')         # writer's x-height (atlas px)
USER_DIG = med_h('0123456789')       # writer's digit height (atlas px)

def ink_of(rgb):
    r, g, b = [rgb[..., i].astype(np.float32) for i in range(3)]
    blue = (b - r > 22) & (r < 205)
    v = np.clip((232 - r) * 1.5, 0, 255)
    v[~blue] = 0
    return v.astype(np.uint8)

def _strip_lines(rgb, x0, x1):
    lum = rgb[:, x0:x1].astype(np.float32).mean(2).mean(1)
    ys = np.nonzero(lum < np.median(lum) - 30)[0]
    lines, run = [], []
    for y in ys:
        if run and y - run[-1] > 3: lines.append(float(np.mean(run))); run = []
        run.append(y)
    if run: lines.append(float(np.mean(run)))
    return lines
def printed_lines(rgb):
    """printed rules as (x0, y0, x1, y1): found in the blank left and right edges (the photo may be tilted)"""
    W_ = rgb.shape[1]
    L_, R_ = _strip_lines(rgb, 4, 50), _strip_lines(rgb, W_ - 120, W_ - 6)
    out_ = []
    for yl in L_:
        yr = min(R_, key=lambda v: abs(v - yl)) if R_ else yl
        if abs(yr - yl) < 25: out_.append((27.0, yl, W_ - 63.0, yr))
    return out_
def line_y(ln, x):
    x0, y0, x1, y1 = ln
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0)

def main():
    out, sheet = [], []
    for fn, rows in LAYOUT.items():
        p = os.path.join(SRC, fn)
        if not os.path.exists(p): print('missing', fn); continue
        rgb = cv2.cvtColor(cv2.imread(p, cv2.IMREAD_COLOR), cv2.COLOR_BGR2RGB)
        ink = ink_of(rgb)
        lines = printed_lines(rgb)
        pitch = float(np.median(np.diff([l[1] for l in lines])))
        # faint strokes can break a letter apart: group by a slightly thickened mask, cut the real ink inside it
        n, lab, st, cen = cv2.connectedComponentsWithStats(cv2.dilate((ink > 35).astype(np.uint8), np.ones((5, 5), np.uint8)))
        ink[ink <= 35] = 0
        comps = [j for j in range(1, n) if st[j, 4] >= 6]
        # each component belongs to the printed line it sits on (first line at or below its centre)
        byline = {}
        for j in comps:
            cy = cen[j][1]
            li = next((i for i, ln in enumerate(lines) if line_y(ln, cen[j][0]) >= cy - 0.22 * pitch), None)
            if li is not None: byline.setdefault(li, []).append(j)
        used = sorted(li for li in byline if len(byline[li]) >= 6)
        if len(used) < len(rows): print(fn, 'rows found', len(used), 'expected', len(rows))
        clusters_all = []
        for li in used[:len(rows)]:
            cs = sorted(byline[li], key=lambda j: st[j, 0])
            groups = []
            for j in cs:
                x0, x1 = st[j, 0], st[j, 0] + st[j, 2]
                if groups and x0 <= groups[-1]['x1'] + 0.1 * pitch:
                    groups[-1]['js'].append(j); groups[-1]['x1'] = max(groups[-1]['x1'], x1)
                else:
                    groups.append({'js': [j], 'x0': x0, 'x1': x1})
            clusters_all.append((li, groups[:8], groups[8:]))
        caps = [g_ for (li, gs, _), lbl in zip(clusters_all, rows) for g_, c in zip(gs, lbl) if c.isalpha() and c.isupper() and c != 'Q']
        xs_ = [g_ for (li, gs, _), lbl in zip(clusters_all, rows) for g_, c in zip(gs, lbl) if c in 'zw']
        def gh(g_):
            ys0 = min(st[j, 1] for j in g_['js']); ys1 = max(st[j, 1] + st[j, 3] for j in g_['js']); return ys1 - ys0 - 4   # dilation added 2 px each side
        if caps: k = USER_CAP / float(np.median([gh(g_) for g_ in caps]))
        elif xs_: k = USER_XH / float(np.median([gh(g_) for g_ in xs_]))
        else:
            # symbols only: match the digits written beside them to the writer's digits
            rest = [gh(g_) for (li, gs, more) in clusters_all for g_ in more]
            sym = float(np.median([gh(g_) for (li, gs, _) in clusters_all for g_ in gs]))
            dig = [h_ for h_ in rest if h_ > sym * 1.25]
            k = USER_DIG / float(np.median(dig)) if dig else P / pitch
        print(fn, 'pitch', round(pitch, 1), 'scale', round(k, 3))
        for (li, gs, _), lbl in zip(clusters_all, rows):
            for i, (g_, ch) in enumerate(zip(gs, lbl)):
                x0, x1 = g_['x0'], g_['x1']
                y0 = min(st[j, 1] for j in g_['js']); y1 = max(st[j, 1] + st[j, 3] for j in g_['js'])
                m = np.isin(lab[y0:y1, x0:x1], g_['js'])
                crop = np.where(m, ink[y0:y1, x0:x1], 0).astype(np.uint8)
                crop = np.pad(crop, 2)
                img = cv2.resize(crop, (max(1, round(crop.shape[1] * k)), max(1, round(crop.shape[0] * k))), interpolation=cv2.INTER_AREA)
                top = (y0 - 2 - line_y(lines[li], (x0 + x1) / 2)) * k / P
                key = 'gen' + hashlib.md5(img.tobytes()).hexdigest()[:9]
                f = f'{key}.png'
                cv2.imwrite(os.path.join(OUT, f), img)
                out.append(dict(ch=ch, key=key, file=f, top=round(float(top), 4), page=fn, n=i + 1))
    json.dump(out, open(os.path.join(OUT, 'gen.json'), 'w'), indent=0)
    from collections import Counter
    print('cut', len(out), dict(Counter(o['ch'] for o in out)))


if __name__ == '__main__':
    main()