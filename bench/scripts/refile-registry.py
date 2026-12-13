"""python3 -I bench/scripts/refile-registry.py <week's http dataset dir>

Applies build-http.py's rule for wrong registry URLs to a week's committed findings: a
finding stays kind "registry" only when the server lives below the listed URL (its
serves_at is under the URL). The others go back to the server's, as build-http.py now
files them. For weeks built before that rule (2026-12-06), from the recorded serves_at,
without the raw run. Rewrites findings.jsonl in place; running it twice changes nothing.
"""
import json, os, sys

here = os.path.dirname(os.path.abspath(__file__))
# The rule is build-http.py's own, read from it, so the two can't drift apart. The kinds
# are build-http.py's for auth findings, the only ones filed as the registry's.
src = open(os.path.join(here, 'build-http.py')).read()
scope = {}
exec(compile(src[src.index('def below('):src.index('def digest(')], 'build-http.py', 'exec'), {'urllib': __import__('urllib.parse')}, scope)
below = scope['below']
kinds = {'auth/discovery': 'spec', 'auth/resource-metadata': 'spec', 'auth/server-metadata': 'spec', 'auth/pkce': 'spec', 'auth/registration': 'heuristic'}

path = os.path.join(sys.argv[1], 'findings.jsonl')
rows = [json.loads(l) for l in open(path) if l.strip()]
moved = 0
for f in rows:
    if f.get('kind') == 'registry' and not below(f.get('url'), f.get('serves_at')):
        f['kind'] = kinds.get(f['rule'], 'other')
        f.pop('serves_at', None)
        moved += 1
with open(path + '.tmp', 'w') as h:
    for f in rows:
        h.write(json.dumps(f, ensure_ascii=False) + '\n')
os.replace(path + '.tmp', path)
print(f'{path}: {moved} findings back to the server\'s, {sum(f.get("kind") == "registry" for f in rows)} still the registry\'s')
