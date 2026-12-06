# usage: python3 -I bench/scripts/build-http.py <batch-http outdir> <dataset dir> [panel.tsv] [--prev <last week's dataset dir>]
# The results of bench/scripts/batch-http.sh as a dataset:
#   servers.tsv     one row per URL: name, auth (open / oauth / other), tools, tokens,
#                   menu hash, loose menu hash, calls and answers, findings by level,
#                   review verdict;
#   findings.jsonl  every finding, auth check's included, with a kind;
#   menus/          the menu files of the first <keep> rows of the panel (the vendors),
#                   for next week's review, and with --prev, gzipped, every other menu the
#                   first time it's seen and whenever it changes: the newest kept copy of a
#                   server's menu is its menu, so every change can be read and reviewed.
# The loose hash leaves out numbers, dates, times and IDs in descriptions, titles,
# defaults and examples: a menu whose text is rebuilt with today's date or a live count
# changes its menu_hash every week but not its loose hash. Names stay exact, so a tool or
# parameter renamed from v1 to v2 is still a change.
import gzip, hashlib, json, os, re, sys, urllib.parse, collections

args = [a for a in sys.argv[1:]]
PREV = None
if '--prev' in args:
    i = args.index('--prev'); PREV = args[i + 1]; del args[i:i + 2]
OUT, DATASET = args[0], args[1]
PANEL = args[2] if len(args) > 2 else None
KEEP = int(os.environ.get('KEEP_MENUS', '109'))
KIND = {'auth/discovery': 'spec', 'auth/resource-metadata': 'spec', 'auth/server-metadata': 'spec', 'auth/pkce': 'spec', 'auth/registration': 'heuristic'}
def kinds():
    # The kind map lives in build-results.py; read it without running that script.
    src = open(os.path.join(os.path.dirname(__file__), 'build-results.py')).read()
    start = src.index('KIND = {')
    end = src.index('}\n', start) + 1
    scope = {}
    exec(src[start:end], scope)
    return scope['KIND']


KIND.update(kinds())


def load(path):
    try:
        with open(path) as h:
            return json.load(h)
    except Exception:
        return None


LOOSE_KEYS = {'description', 'title', 'default', 'examples', 'example'}
VOLATILE = re.compile(
    r'\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?'  # dates and timestamps
    r'|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b'  # UUIDs
    r'|\b[0-9a-f]{12,}\b'  # long hex IDs
    r'|\d+(?:[.,]\d+)*', re.I)  # any other number


def loose(value, key=None):
    if isinstance(value, dict):
        return {k: loose(v, k) for k, v in value.items()}
    if isinstance(value, list):
        return [loose(v, key) for v in value]
    if isinstance(value, str) and key in LOOSE_KEYS:
        return VOLATILE.sub('#', value)
    if isinstance(value, (int, float)) and not isinstance(value, bool) and key in LOOSE_KEYS:
        return '#'
    return value


# Failed calls that say they were the run's, not the tool's. Hosted servers get 10 calls
# at most, so there's none left to try again; the finding is kept, as the run's ("run"),
# and marked, so it isn't read as a new fault of the server's.
#   transient: the server busy or restarting, a gateway error, a rate limit. A timeout
#     isn't here: a tool slower than the client's limit fails in a client too.
#   needs_access: the bench calls without credentials, so a tool that asks for a key, a
#     token, a paid plan or a payment (x402) answered as it should.
TRANSIENT = re.compile(r'server (?:is )?busy|\bbusy,? (?:please )?(?:retry|try)|warming up|try again (?:later|shortly|in\b)|please try again\.?\s*[”"]|'
                       r'retry (?:shortly|later|in\b)|temporar(?:il)?y[ _](?:unavailable|busy)|(?:http|status|error|code)[\s:]*(?:429|502|503|504)\b|'
                       r'rate.?limit|too many requests|bad gateway|service[ _]unavailable', re.I)
NEEDS_ACCESS = re.compile(r'requires? (?:an? )?(?:api key|key|token|capability token|bearer|auth\w*|login|subscription|paid|payment|pro\b|premium)|'
                          r'requires [\w-]+ (?:pro|premium|plus|plan|tier|subscription)\b|\$\d[\d.,]*\s*/\s*(?:month|mo|year|yr)\b|'
                          r'x-payment|x402version|payment.required|(?:http|status|error|code)[\s:]*402\b|upgrade to (?:a |the )?(?:paid|pro|premium|plus|plan)\b|'
                          r'paid (?:tier|plan|tool)|sign in (?:to|with|first)|signed-in|log in to', re.I)
REAL_FAULT = re.compile(r'output validation|invalid structured content|outputSchema', re.I)


def below(listed, named):
    """Whether named is under listed on the same origin: a longer path that starts with the
    listed one. A trailing slash or the query string doesn't make a difference."""
    if not listed or not named:
        return False
    a, b = urllib.parse.urlsplit(listed), urllib.parse.urlsplit(named)
    if (a.scheme, a.netloc.lower()) != (b.scheme, b.netloc.lower()):
        return False
    ap, bp = a.path.rstrip('/'), b.path.rstrip('/')
    return bp != ap and bp.startswith(ap + '/')


def digest(tools):
    return hashlib.sha256(json.dumps(tools, sort_keys=True).encode()).hexdigest()[:16]


def last_week():
    path = os.path.join(PREV, 'servers.tsv') if PREV else None
    if not path or not os.path.exists(path):
        return {}
    lines = open(path).read().splitlines()
    cols = lines[0].split('\t')
    return {r['url']: r.get('menu_hash', '') for r in (dict(zip(cols, l.split('\t'))) for l in lines[1:])}


def folder(url):
    return ''.join(c if c.isalnum() or c in '._-' else '_' for c in url.removeprefix('https://'))


order = [line.rstrip('\n').split('\t') for line in open(PANEL)] if PANEL else []
keep = {u for _, u in order[:KEEP]}
before = last_week()


def saved_earlier():
    """Hosted menus kept by earlier weeks (folder names), so every menu is kept once."""
    if not PREV:
        return set()
    weeks = os.path.dirname(os.path.dirname(os.path.abspath(PREV)))
    this = os.path.basename(os.path.dirname(os.path.abspath(DATASET)))
    names = set()
    for w in os.listdir(weeks):
        m = os.path.join(weeks, w, 'http', 'menus')
        if w < this and os.path.isdir(m):
            names.update(f.removesuffix('.gz').removesuffix('.json') for f in os.listdir(m))
    return names


kept_before = saved_earlier()
os.makedirs(os.path.join(DATASET, 'menus'), exist_ok=True)
rows, findings = [], []
dirs = [os.path.join(OUT, folder(u)) for _, u in order] if order else [os.path.join(OUT, d) for d in sorted(os.listdir(OUT)) if os.path.isdir(os.path.join(OUT, d))]
for d in dirs:
    if not os.path.isdir(d):
        continue
    url = open(os.path.join(d, 'url.txt')).read().strip()
    name = open(os.path.join(d, 'name.txt')).read().strip() if os.path.exists(os.path.join(d, 'name.txt')) else url
    auth, snap, sess, rev = (load(os.path.join(d, f)) for f in ('auth.json', 'snapshot.json', 'session.json', 'review.json'))
    menu = load(os.path.join(d, 'menu.json'))
    status = (auth or {}).get('status')
    mode = 'open' if snap and snap.get('tools') else 'oauth' if status == 401 and (auth or {}).get('metadataUrl') else 'auth' if status == 401 else 'unreachable'
    fs = [(f, 'auth') for f in (auth or {}).get('findings', []) if status == 401]
    # The registry lists one URL and the server's metadata names another on the same host;
    # if discovery passes at that one, the registry entry is what's wrong (kind "registry").
    there = load(os.path.join(d, 'auth-resource.json'))
    # Only when discovery really ran there and holds up: a 401 with metadata that names
    # that URL, and no auth error. A 404 or 200 there means no discovery, so no verdict.
    bare = lambda u: (u or '').rstrip('/')
    # And only when the server lives below the listed URL (listed https://host, serves at
    # https://host/mcp). Metadata naming a parent (https://host/ for https://host/mcp) or a
    # sibling is the server's own loose metadata: an auth layer that answers 401 on every
    # path passes discovery at the root too, so that proves nothing about the listing.
    wrong_listing = (bool(there) and below(url, there.get('url')) and there.get('status') == 401 and bool(there.get('metadataUrl'))
                     and bare(there.get('resource')) == bare(there.get('url'))
                     and not any(f['severity'] == 'error' and f['rule'].startswith('auth/') for f in there.get('findings', [])))
    fs += [(f, 'snapshot') for f in (snap or {}).get('findings', [])] + [(f, 'session') for f in (sess or {}).get('findings', [])]
    for f, cmd in fs:
        said = f['message'] + ' ' + ' '.join(f.get('detail') or [])
        call = f['rule'] in ('session/step-failed', 'session/tool-error')
        why = None if not call or REAL_FAULT.search(said) else 'transient' if TRANSIENT.search(said) else 'needs_access' if NEEDS_ACCESS.search(said) else None
        listing = wrong_listing and f['rule'] == 'auth/resource-metadata'
        findings.append({'url': url, 'name': name, 'command': cmd, 'rule': f['rule'], 'kind': 'registry' if listing else 'run' if why else KIND.get(f['rule'], 'other'), 'severity': f['severity'],
                         **({why: True} if why else {}), **({'serves_at': there.get('url')} if listing else {}),
                         **({'tool': f['tool']} if f.get('tool') else {}), 'message': f['message'], **({'detail': f['detail'][:5]} if f.get('detail') else {})})
    tools = sorted(t['name'] for t in (menu or {}).get('tools', []))
    exact = digest((menu or {}).get('tools', [])) if menu else ''
    loose_hash = digest(loose((menu or {}).get('tools', []))) if menu else ''
    calls = [x for x in (sess or {}).get('steps', []) if x['label'].startswith('call ')]
    c = collections.Counter(f['severity'] for f, _ in fs)
    rows.append({'url': url, 'name': name, 'mode': mode, 'protocol': ((snap or {}).get('server') or {}).get('protocolVersion', ''), 'tools': len(tools),
                 'tokens': (snap or {}).get('totalTokens', 0), 'menu_hash': exact, 'menu_hash_loose': loose_hash, 'tool_names': ','.join(tools), 'calls': len(calls),
                 'answered': sum(x.get('outcome') == 'answered' for x in calls), 'error': c['error'], 'warn': c['warn'], 'info': c['info'],
                 'review': (rev or {}).get('verdict', '')})
    if menu and url in keep:
        with open(os.path.join(DATASET, 'menus', folder(url) + '.json'), 'w') as h:
            json.dump(menu, h, indent=1)
    elif menu and PREV and (before.get(url) != exact or folder(url) not in kept_before):
        # Kept the first time it's seen and whenever it changes, so the newest kept copy is
        # always the server's menu, and compare-weeks can review a change against it.
        # Compressed: a few long-tail menus run to megabytes (755 tools, ~5 MB as JSON).
        with gzip.open(os.path.join(DATASET, 'menus', folder(url) + '.json.gz'), 'wt') as h:
            json.dump(menu, h)

cols = ['url', 'name', 'mode', 'protocol', 'tools', 'tokens', 'menu_hash', 'menu_hash_loose', 'calls', 'answered', 'error', 'warn', 'info', 'review', 'tool_names']
with open(os.path.join(DATASET, 'servers.tsv'), 'w') as h:
    h.write('\t'.join(cols) + '\n')
    for r in rows:
        h.write('\t'.join(str(r[k]) for k in cols) + '\n')
with open(os.path.join(DATASET, 'findings.jsonl'), 'w') as h:
    for f in findings:
        h.write(json.dumps(f, ensure_ascii=False) + '\n')
modes = collections.Counter(r['mode'] for r in rows)
print(json.dumps({'servers': len(rows), 'modes': dict(modes), 'open_tools': sum(r['tools'] for r in rows), 'findings': len(findings)}))
