#!/usr/bin/env python3
"""Summarise a batch-era.sh run: one row per server, and the phase 1 findings.

usage: era-summary.py <run-dir> <out-dir>
<run-dir> holds http/ and stdio/ from batch-era.sh. Writes servers.tsv (transport, id,
version, the negotiated protocol, server.eras, the reach line, each phase 1 rule's count)
and findings.jsonl (every finding of those rules, message and fix in full).
"""
import json, os, sys

RULES = ['spec/era-coverage', 'menu/era-variance', 'spec/version-error', 'spec/unknown-method', 'spec/discover-silent']
run, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
rows, found = [], []
for transport in ('http', 'stdio'):
    base = os.path.join(run, transport)
    if not os.path.isdir(base):
        continue
    for d in sorted(os.listdir(base)):
        p = os.path.join(base, d)
        if not os.path.isdir(p):
            continue
        ident = open(os.path.join(p, 'url.txt')).read().strip() if transport == 'http' else d
        try:
            snap = json.load(open(os.path.join(p, 'snapshot.json')))
        except Exception:
            rows.append([transport, ident, '', '', '', 'no menu', *['' for _ in RULES]])
            continue
        s = snap.get('server', {})
        mine = [f for f in snap.get('findings', []) if f['rule'] in RULES]
        for f in mine:
            found.append({'transport': transport, 'server': ident, 'name': s.get('name'), 'version': s.get('version'), **{k: f.get(k) for k in ('rule', 'severity', 'tool', 'message', 'detail', 'fix')}})
        rows.append([transport, ident, s.get('version') or '', s.get('protocolVersion') or '', ','.join(s.get('eras') or []), snap.get('reach', ''), *[str(sum(f['rule'] == r for f in mine)) for r in RULES]])
with open(os.path.join(out, 'servers.tsv'), 'w') as f:
    f.write('\t'.join(['transport', 'server', 'version', 'protocol', 'eras', 'reach', *RULES]) + '\n')
    for r in rows:
        f.write('\t'.join(c.replace('\t', ' ') for c in r) + '\n')
with open(os.path.join(out, 'findings.jsonl'), 'w') as f:
    for x in found:
        f.write(json.dumps(x, ensure_ascii=False) + '\n')
print(f'{len(rows)} servers, {len(found)} findings')
for r in RULES:
    print(r, sum(x['rule'] == r for x in found))
