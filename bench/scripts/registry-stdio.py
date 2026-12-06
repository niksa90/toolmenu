# usage: python3 -I bench/scripts/registry-stdio.py <exclude-file> > list.tsv
# npm stdio servers from the MCP registry: latest version, no required arguments, none
# whose package@ appears in <exclude-file> (earlier corpora; /dev/null for none), in a
# seeded random order. Writes id<TAB>pkg@ver<TAB>repo<TAB>KEY=value pairs<TAB><TAB>registry name: each env var the
# registry marks required gets a dummy value that fits its name (batch-full.sh sets them),
# so servers that need a key start and say how they meet a key that opens nothing.
import json, os, sys, urllib.request, urllib.parse, re, random
# Exact package names from the exclude file: every pkg@version token in it. (A search for
# "name@" anywhere in the file also matched the tail of a scoped package: the vendors'
# @x/mcp-proxy@1.0 excluded the unrelated mcp-proxy.)
excluded = {tok[:tok.rfind('@')] for line in open(sys.argv[1]) for tok in re.split(r'\s+', line) if tok.rfind('@') > 0}
REGISTRY = os.environ.get('MCP_REGISTRY', 'https://registry.modelcontextprotocol.io').rstrip('/')


def dummy(name):
    """A dummy value that fits a setting's name, so a server that checks the format starts."""
    n = name.upper()
    if re.search(r'TRANSPORT', n): return 'stdio'
    if re.search(r'(^|_)PORT($|_)', n): return '9'
    if re.search(r'REGION', n): return 'us-east-1'
    if re.search(r'(^|_)(ALLOW|ENABLE|ENABLED|USE|READ_?ONLY|DEBUG|VERBOSE)($|_)', n): return 'true'
    if re.search(r'TIMEOUT|LIMIT|SIZE|COUNT|(^|_)MAX($|_)|SECONDS|(^|_)MS($|_)', n): return '30'
    if re.search(r'PATH|DIR|FOLDER|ROOT', n): return '/tmp'
    if re.search(r'URL|URI|ENDPOINT|HOST|(^|_)BASE($|_)|SERVER|ADDR', n): return 'http://localhost:9'
    return 'toolmenu'


SAFE = re.compile(r'^[A-Za-z0-9._:/=@+,-]+$')


def fixed_arguments(p):
    """The package's arguments as the registry gives them: a positional with a value becomes
    that value (snyk's `mcp`), a named one `name value` (`-t stdio`). Many CLIs serve MCP
    only behind such a subcommand, and started bare they print their help. None (skip the
    package) when a required argument has no value the bench could give, or a value isn't
    a plain word (batch-full.sh passes them unquoted). Runtime arguments go to npx itself:
    only a required one without a value stops the package, as before."""
    if any(a.get('isRequired') and a.get('value', a.get('default')) is None for a in p.get('runtimeArguments') or []):
        return None
    out = []
    for a in p.get('packageArguments') or []:
        v = a.get('value', a.get('default'))
        if v is None:
            if a.get('isRequired'):
                return None
            continue
        words = [a.get('name', '')] if a.get('type') == 'named' else []
        words.append(str(v))
        if not all(SAFE.match(w) for w in words):
            return None
        out += words
    return out


seen, rows, cursor = set(), [], None
while True:
    q = {'limit': '100', 'version': 'latest'}
    if cursor: q['cursor'] = cursor
    with urllib.request.urlopen(REGISTRY + '/v0/servers?' + urllib.parse.urlencode(q), timeout=60) as r:
        d = json.load(r)
    for item in d['servers']:
        s = item['server']
        for p in s.get('packages') or []:
            if p.get('registryType') != 'npm' or (p.get('transport') or {}).get('type') != 'stdio': continue
            args = fixed_arguments(p)
            if args is None: continue
            name, ver = p.get('identifier'), p.get('version')
            if not name or not ver or name in seen or name in excluded: continue
            seen.add(name)
            repo = (s.get('repository') or {}).get('url', '')
            env = ' '.join(f"{e['name']}={dummy(e['name'])}" for e in p.get('environmentVariables') or [] if e.get('isRequired') and e.get('name') and re.match(r'^[A-Za-z_][A-Za-z0-9_]*$', e['name']))
            # Column 6: the registry's own server name, so a publisher without a repository
            # or an npm scope can still be told apart (stdio-delta.py's per-publisher cap).
            rows.append((re.sub(r'[^A-Za-z0-9._-]', '_', name), f'{name}@{ver}', repo, env, ' '.join(args), s.get('name', '')))
    cursor = d.get('metadata', {}).get('nextCursor')
    if not cursor: break
print(len(rows), file=sys.stderr)
random.Random(20261109).shuffle(rows)
for r in rows: print('\t'.join(r).rstrip('\t'))
