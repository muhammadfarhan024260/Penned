"""Add reviewed rejects (char -> indices on the current review sheets) to reject_keys.json."""
import json, os, sys
H = os.path.dirname(os.path.abspath(__file__))
idx = json.load(open(os.path.join(H, 'work', 'review_index.json')))
add = json.loads(sys.argv[1])
p = os.path.join(H, 'reject_keys.json')
keys = set(json.load(open(p))) if os.path.exists(p) else set()
for ch, ids in add.items():
    for i in ids: keys.add(idx[ch][i])
json.dump(sorted(keys), open(p, 'w'))
print('rejected keys', len(keys))
