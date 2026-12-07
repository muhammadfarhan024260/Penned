"""Step 1: clean each scanned page -> normalised gray, ink density map (rules removed), rule rows.
Usage: python preprocess.py <pages_dir>   (pages_dir holds p*.png extracted from the PDFs)"""
import sys, json, glob, os
import cv2, numpy as np

OUT = os.path.join(os.path.dirname(__file__), 'work')
os.makedirs(OUT, exist_ok=True)

def deskew_angle(dark):
    h, w = dark.shape
    lines = cv2.morphologyEx(dark, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (w // 10, 1)))
    best, ba = -1, 0
    for a in np.arange(-3, 3.01, 0.1):
        M = cv2.getRotationMatrix2D((w / 2, h / 2), a, 1)
        r = cv2.warpAffine(lines, M, (w, h))
        v = r.sum(1).astype(float).var()
        if v > best: best, ba = v, a
    return ba

def process(path):
    name = os.path.splitext(os.path.basename(path))[0]
    img = cv2.imread(path)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
    h, w = gray.shape
    # paper estimate: max filter removes ink, blur smooths lighting
    bg = cv2.dilate(gray, np.ones((25, 25), np.uint8))
    bg = cv2.GaussianBlur(bg, (0, 0), 25)
    norm = np.clip(gray / np.maximum(bg, 1) * 255, 0, 255)
    dark = np.clip(255 - norm, 0, 255).astype(np.uint8)
    _, bin_ = cv2.threshold(dark, 45, 255, cv2.THRESH_BINARY)
    ang = deskew_angle(bin_)
    M = cv2.getRotationMatrix2D((w / 2, h / 2), ang, 1)
    rot = lambda a, v=0: cv2.warpAffine(a, M, (w, h), borderValue=v)
    dark, img = rot(dark), rot(img, (255, 255, 255))
    _, bin_ = cv2.threshold(dark, 45, 255, cv2.THRESH_BINARY)
    # printed rules + hand-ruled table lines
    hl = cv2.morphologyEx(bin_, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (w // 12, 1)))
    vl = cv2.morphologyEx(bin_, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, h // 14)))
    lines = cv2.dilate(hl | vl, np.ones((3, 3), np.uint8))
    # rule rows: rows where long horizontal lines span most of the page
    prof = (hl > 0).sum(1)
    rows = []
    thr = w * 0.35
    y = 0
    while y < h:
        if prof[y] > thr:
            y2 = y
            while y2 + 1 < h and prof[y2 + 1] > thr * 0.5: y2 += 1
            rows.append((y + y2) / 2); y = y2 + 3
        else: y += 1
    d = np.diff(rows)
    pitch = float(np.median(d[(d > 30) & (d < 120)])) if len(d) else 0
    # ink density without lines; keep ink where strokes cross a line (thin restoration)
    ink = dark.copy()
    ink[lines > 0] = 0
    ink[ink < 40] = 0
    # whitener: very bright, low-texture blobs brighter than local paper
    g2 = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
    bgr = rot(bg.astype(np.float32), 0)
    white = ((g2 - bgr) > 22).astype(np.uint8) * 255
    white = cv2.morphologyEx(white, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    cv2.imwrite(os.path.join(OUT, f'{name}_ink.png'), ink)
    cv2.imwrite(os.path.join(OUT, f'{name}_rgb.png'), img)
    cv2.imwrite(os.path.join(OUT, f'{name}_white.png'), white)
    meta = dict(name=name, w=w, h=h, angle=ang, rules=rows, pitch=pitch)
    json.dump(meta, open(os.path.join(OUT, f'{name}_meta.json'), 'w'))
    print(name, f'angle {ang:+.1f}', 'rules', len(rows), 'pitch', round(pitch, 1))

for p in sorted(glob.glob(os.path.join(sys.argv[1], 'p*.png'))): process(p)
