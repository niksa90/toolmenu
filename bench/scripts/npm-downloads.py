# Last week's npm downloads for this week's stdio candidates, cached between runs.
#   python3 -I bench/scripts/npm-downloads.py <cache.tsv> <candidates.tsv> [budget-seconds]
# cache.tsv: package<TAB>downloads<TAB>date fetched. A package is fetched again after 28
# days. candidates.tsv: registry rows (id<TAB>pkg@ver<TAB>...), as stdio-delta.py
# `candidates` writes them. Unscoped packages go 128 to a request (npm's bulk endpoint);
# scoped ones one at a time. Four requests at once, backing off on 429; when the budget
# (default 2,700 s) runs out, the rest wait for next week and rank after the counted ones.
# NPM_DOWNLOADS_API overrides https://api.npmjs.org (tests use a local server).
import concurrent.futures, datetime, json, os, sys, time, urllib.error, urllib.parse, urllib.request

cache_path, candidates_path = sys.argv[1], sys.argv[2]
budget = float(sys.argv[3]) if len(sys.argv) > 3 else 2700
API = os.environ.get('NPM_DOWNLOADS_API', 'https://api.npmjs.org').rstrip('/')
today = datetime.date.today()
REFRESH_DAYS = 28

cache = {}
if os.path.exists(cache_path):
    for line in open(cache_path):
        p = line.rstrip('\n').split('\t')
        if len(p) == 3 and p[1].isdigit():
            cache[p[0]] = (int(p[1]), p[2])


def stale(pkg):
    if pkg not in cache:
        return True
    try:
        return (today - datetime.date.fromisoformat(cache[pkg][1])).days >= REFRESH_DAYS
    except ValueError:
        return True


wanted = []
for line in open(candidates_path):
    cols = line.rstrip('\n').split('\t')
    if len(cols) >= 2:
        spec = cols[1]
        pkg = spec[:spec.rfind('@')] if spec.rfind('@') > 0 else spec
        if stale(pkg) and pkg not in wanted:
            wanted.append(pkg)

start = time.monotonic()
out_of_time = lambda: time.monotonic() - start > budget


class OutOfTime(Exception):
    """The budget ran out: what's left waits for next week. Not a failed request."""


def get(path):
    """GET a downloads path; None when npm doesn't know the package. 429s back off and are
    retried; anything else (a stalled socket, a 5xx, seven 429s running) raises."""
    for attempt in range(7):
        if out_of_time():
            raise OutOfTime
        try:
            with urllib.request.urlopen(API + '/downloads/point/last-week/' + path, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as err:
            if err.code == 404:
                return None
            if err.code != 429:
                raise
            time.sleep(min(60, 2 ** attempt))
    raise RuntimeError('still rate-limited after 7 tries')


def fetch(batch):
    """Counts for a batch. A package npm doesn't know counts 0, so it isn't asked again for
    28 days (a registry entry for a package never published, or since removed)."""
    if len(batch) == 1:
        d = get(urllib.parse.quote(batch[0], safe='@/'))
        return {batch[0]: (d or {}).get('downloads', 0)}
    d = get(','.join(urllib.parse.quote(p, safe='') for p in batch)) or {}
    return {p: ((d.get(p) or {}).get('downloads', 0)) for p in batch}


scoped = [[p] for p in wanted if p.startswith('@')]
plain = [p for p in wanted if not p.startswith('@')]
batches = [plain[i:i + 128] for i in range(0, len(plain), 128)] + scoped
fetched = errors = 0
with concurrent.futures.ThreadPoolExecutor(4) as pool:
    for batch, future in [(b, pool.submit(fetch, b)) for b in batches]:
        try:
            for pkg, n in future.result().items():
                cache[pkg] = (n, today.isoformat())
                fetched += 1
        except OutOfTime:
            pass
        except Exception:
            errors += 1

with open(cache_path + '.tmp', 'w') as h:
    for pkg in sorted(cache):
        h.write(f'{pkg}\t{cache[pkg][0]}\t{cache[pkg][1]}\n')
os.replace(cache_path + '.tmp', cache_path)
left = sum(1 for p in wanted if stale(p))
print(f'npm downloads: {fetched} fetched, {errors} failed requests, {left} left for next week', file=sys.stderr)
