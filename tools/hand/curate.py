"""Hand curation from work/cand_*.png: curate.py '{"accept":{"I":[3,5]},"reject":{"a":[2]}}'"""
import json, os, sys
H = os.path.dirname(os.path.abspath(__file__))
idx = json.load(open(os.path.join(H, 'work', 'cand_index.json')))
cmd = json.loads(sys.argv[1])
for kind, fn in (('accept', 'accept_keys.json'), ('reject', 'reject_keys.json')):
    p = os.path.join(H, fn)
    keys = set(json.load(open(p))) if os.path.exists(p) else set()
    for ch, ids in cmd.get(kind, {}).items():
        for i in ids: keys.add(idx[ch][i])
    json.dump(sorted(keys), open(p, 'w'))
    print(kind, len(keys))
