"""Step 2: repair strokes cut by rule removal, split each ruled band into words, write ID'd contact sheets.
Usage: python segment.py [holdout_page ...]"""
import sys, json, glob, os
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont

W = os.path.join(os.path.dirname(__file__), 'work')
HOLD = set(sys.argv[1:])
words = []
for mp in sorted(glob.glob(os.path.join(W, 'p*_meta.json'))):
    m = json.load(open(mp)); name = m['name']
    if name in HOLD: continue
    ink = cv2.imread(os.path.join(W, f'{name}_ink.png'), 0)
    rgb = cv2.imread(os.path.join(W, f'{name}_rgb.png'))
    dark = 255 - cv2.cvtColor(rgb, cv2.COLOR_BGR2GRAY)
    # repair: a stroke crossing a rule has ink just above and below it -> refill from the photo
    b = (ink > 0).astype(np.uint8)
    up = cv2.dilate(b, np.ones((9, 1), np.uint8), anchor=(0, 8))     # ink within 8px above
    dn = cv2.dilate(b, np.ones((9, 1), np.uint8), anchor=(0, 0))     # ink within 8px below
    gap = (up & dn) & (b == 0)
    ink = np.where(gap > 0, np.maximum(ink, (dark * 0.8).astype(np.uint8)), ink)
    cv2.imwrite(os.path.join(W, f'{name}_ink2.png'), ink)
    pitch = m['pitch']; rules = m['rules']
    bin_ = (ink > 60).astype(np.uint8)
    n, lab, st, cen = cv2.connectedComponentsWithStats(bin_, 8)
    def keep(i):
        x, y, w, h, a = st[i]
        if a <= 12: return False
        if w > pitch * 0.7 and h < pitch * 0.1: return False          # rule residue
        if h > pitch * 1.15 and w < pitch * 0.1: return False         # table line residue
        if a < (w * h) * 0.06 and max(w, h) > pitch * 0.9: return False  # sparse line junk
        return True
    comps = [i for i in range(1, n) if keep(i)]
    # band = rule index whose line the component sits on: first rule below the component's mass centre minus a little
    bands = {}
    for i in comps:
        cy = cen[i][1]
        k = next((j for j, r in enumerate(rules) if r > cy - pitch * 0.12), None)
        if k is None: continue
        bands.setdefault(k, []).append(i)
    for k, cs in bands.items():
        cs.sort(key=lambda i: st[i, 0])
        groups = []
        for i in cs:
            x, y, w, h, a = st[i]
            if groups and x <= groups[-1]['x2'] + pitch * 0.2:
                g = groups[-1]; g['x2'] = int(max(g['x2'], x + w)); g['y1'] = int(min(g['y1'], y)); g['y2'] = int(max(g['y2'], y + h)); g['c'].append(int(i))
            else:
                groups.append(dict(x1=int(x), x2=int(x + w), y1=int(y), y2=int(y + h), c=[int(i)]))
        for g in groups:
            area = sum(int(st[i, 4]) for i in g['c'])
            if area < pitch * pitch * 0.025 or g['y2'] - g['y1'] < pitch * 0.22: continue  # specks / dashes
            if g['y2'] - g['y1'] > pitch * 1.5: continue  # spans lines: table junk
            words.append(dict(page=name, band=k, base=rules[k], pitch=pitch, x1=g['x1'], x2=g['x2'], y1=g['y1'], y2=g['y2'], comps=g['c']))
    np.save(os.path.join(W, f'{name}_lab.npy'), lab.astype(np.int32))
for i, w in enumerate(words): w['id'] = i
json.dump(words, open(os.path.join(W, 'words.json'), 'w'))
print('words', len(words))

# contact sheets: 48 crops each, scaled to the same rule pitch
os.makedirs(os.path.join(W, 'sheets'), exist_ok=True)
font = ImageFont.truetype('arial.ttf', 22)
cache = {}
per = 48
for s in range(0, len(words), per):
    chunk = words[s:s + per]
    cells = []
    for w in chunk:
        if w['page'] not in cache: cache = {w['page']: Image.open(os.path.join(W, f"{w['page']}_ink2.png"))}
        sc = 70 / w['pitch']
        im = cache[w['page']].crop((w['x1'] - 4, w['y1'] - 4, w['x2'] + 4, w['y2'] + 4))
        im = im.resize((max(1, int(im.width * sc)), max(1, int(im.height * sc))))
        cells.append((w['id'], Image.eval(im, lambda v: 255 - v)))
    colw = 420; rowh = 120; cols = 4
    sheet = Image.new('L', (colw * cols, rowh * ((len(cells) + cols - 1) // cols)), 255)
    d = ImageDraw.Draw(sheet)
    for j, (wid, im) in enumerate(cells):
        x, y = (j % cols) * colw, (j // cols) * rowh
        im.thumbnail((colw - 70, rowh - 8))
        sheet.paste(im, (x + 64, y + 4))
        d.text((x + 4, y + 40), str(wid), fill=0, font=font)
        d.line((x, y + rowh - 1, x + colw, y + rowh - 1), fill=200)
    sheet.save(os.path.join(W, 'sheets', f'sheet_{s // per:03d}.png'))
print('sheets', (len(words) + per - 1) // per)
