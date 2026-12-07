"""Remove samples by the numbers shown on the sprite-sheet page (1-based):
   drop.py '{"e":[19,21],"g":[1,3]}'   (prefix a key with 'word:' for whole words, e.g. {"word:Cash":[2]})"""
import json, os, sys
H = os.path.dirname(os.path.abspath(__file__))
_pv = os.path.join(H, 'work', 'sheet_index_preview.json')
idx = json.load(open(_pv if os.path.exists(_pv) else os.path.join(H, 'work', 'sheet_index.json'), encoding='utf8'))  # numbers as shown on the sprite sheet
p = os.path.join(H, 'reject_keys.json')
keys = set(json.load(open(p)))
for ch, nums in json.loads(sys.argv[1]).items():
    kind, name = ('words', ch[5:]) if ch.startswith('word:') else ('glyphs', ch)
    for n in nums: keys.add(idx[kind][name][n - 1])
json.dump(sorted(keys), open(p, 'w'))
print('rejected keys', len(keys))
