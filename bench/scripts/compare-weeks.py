# usage: python3 -I bench/scripts/compare-weeks.py <previous week's dir> <this week's dir> [toolmenu cli]
# What changed on the hosted panel since the previous weekly run, as markdown on stdout:
# servers that went up, down or behind a login; menus that changed (tools added and
# removed by name; for the vendors, toolmenu review of last week's menu against this
# week's); findings that appeared or went away. Each week's dir holds http/ (build-http.py),
# when stdio servers were rechecked stdio/ (build-results.py), vendors/ (build-vendors.py: the
# servers vendors publish, at their latest release) and docker/ (Docker's MCP catalog).
import atexit, gzip, hashlib, json, os, re, runpy, shutil, subprocess, sys, tempfile, collections

PREV, CUR = sys.argv[1], sys.argv[2]
CLI = sys.argv[3] if len(sys.argv) > 3 else os.path.join(os.path.dirname(__file__), '..', '..', 'dist', 'cli.js')


def servers(d):
    path = os.path.join(d, 'http', 'servers.tsv')
    if not os.path.exists(path):
        return {}
    lines = open(path).read().splitlines()
    cols = lines[0].split('\t')
    return {r['url']: r for r in (dict(zip(cols, l.split('\t'))) for l in lines[1:])}


def findings(d):
    path = os.path.join(d, 'http', 'findings.jsonl')
    out = collections.defaultdict(set)
    if os.path.exists(path):
        for line in open(path):
            if not line.strip():
                continue
            f = json.loads(line)
            if f['severity'] != 'info' and f['kind'] not in ('run', 'registry'):
                out[f['url']].add((f['rule'], f['severity']))
    return out


def refiled(path, key):
    """Findings kept this week as the run's or the registry's (build-http.py,
    build-vendors.py), by server and (rule, severity): a finding that leaves the list
    because it's filed differently didn't go away, and isn't a fix."""
    out = collections.defaultdict(dict)
    if os.path.exists(path):
        for line in open(path):
            if not line.strip():
                continue
            f = json.loads(line)
            k = key(f)
            if f['severity'] == 'info' or f['kind'] not in ('run', 'registry') or k is None:
                continue
            why = next((w for w in ('transient', 'needs_access', 'needs_service') if f.get(w)), None)
            out[k][(f['rule'], f['severity'])] = "the registry's" if f['kind'] == 'registry' else "the run's" + (f' ({why})' if why else '')
    return out


def folder(url):
    return ''.join(c if c.isalnum() or c in '._-' else '_' for c in url.removeprefix('https://'))


UNPACKED = tempfile.mkdtemp(prefix='toolmenu-menus-')
atexit.register(shutil.rmtree, UNPACKED, ignore_errors=True)


def menu_file(d, url, digest=None):
    """A hosted server's menu as of week d: the newest copy kept in d or an earlier week
    (build-http.py keeps the vendors' as .json, the rest gzipped, the first time it sees a
    menu and when it changes). With digest, only a copy whose tools hash to it."""
    weeks = os.path.dirname(os.path.abspath(d))
    for w in sorted((x for x in os.listdir(weeks) if x <= os.path.basename(os.path.abspath(d))), reverse=True):
        path = os.path.join(weeks, w, 'http', 'menus', folder(url) + '.json')
        if os.path.exists(path + '.gz'):
            out = os.path.join(UNPACKED, w + '-' + folder(url) + '.json')
            with gzip.open(path + '.gz', 'rt') as src, open(out, 'w') as dst:
                dst.write(src.read())
            path = out
        elif not os.path.exists(path):
            continue
        try:
            tools = json.load(open(path)).get('tools', [])
        except ValueError:
            return None
        ok = digest is None or hashlib.sha256(json.dumps(tools, sort_keys=True).encode()).hexdigest()[:16] == digest
        return path if ok else None
    return None


a, b = servers(PREV), servers(CUR)
fa, fb = findings(PREV), findings(CUR)
lines = [f'## What changed: {os.path.basename(PREV.rstrip("/"))} → {os.path.basename(CUR.rstrip("/"))}', '']

# toolmenu itself: each week runs the newest one, and a new rule or a changed check moves
# the numbers as surely as a server does. Last week's commit is in its toolmenu-commit.txt;
# this week's isn't written yet when this runs, so it's the checkout's. TOOLMENU_REPO
# points the git calls at another repository (tests).
REPO = os.environ.get('TOOLMENU_REPO', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))


def git(*args):
    r = subprocess.run(['git', '-C', REPO, *args], capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else None


def commit_of(d):
    path = os.path.join(d, 'toolmenu-commit.txt')
    return open(path).read().strip() if os.path.exists(path) else (git('rev-parse', 'HEAD') or '').strip()


ENTRIES = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'changelog.py'))['entries']


def entries(sha):
    """The CHANGELOG's entries at a commit, as (lead, first sentence) pairs (changelog.py)."""
    return ENTRIES(git('show', f'{sha}:CHANGELOG.md') or '')


def version(sha):
    try:
        return json.loads(git('show', f'{sha}:package.json') or '{}').get('version')
    except ValueError:
        return None


was, now = commit_of(PREV), commit_of(CUR)
if was and now and was != now:
    v1, v2 = version(was), version(now)
    label = lambda v, sha: f'{v} ({sha[:7]})' if v else sha[:7]
    # Both commits must be here: against a missing one, every entry would look new.
    known = all(git('cat-file', '-e', f'{c}^{{commit}}') is not None for c in (was, now))
    # New by its lead, which stays put while the rest of an entry is edited; listed by its
    # first sentence.
    old = {lead for lead, _ in entries(was)} if known else set()
    new = list(dict.fromkeys(line for lead, line in entries(now) if lead not in old)) if known else []
    lines += ['### toolmenu changed', '', f'This week ran toolmenu {label(v2, now)}; last week {label(v1, was)}. '
              + ('Its history isn\'t in this checkout, so what changed can\'t be listed; numbers that moved may be toolmenu\'s.' if not known else
                 'New in its CHANGELOG since then, any of which can move the numbers below:' if new else
                 'Its CHANGELOG has no new entry; check the commits between them if numbers moved.'), '']
    lines += [f'- {e}' for e in new[:25]] + ([f'- … and {len(new) - 25} more'] if len(new) > 25 else []) + ([''] if new else [])
moved = [(u, a[u]['mode'], b[u]['mode']) for u in b if u in a and a[u]['mode'] != b[u]['mode']]
changed = [u for u in b if u in a and a[u]['menu_hash'] and b[u]['menu_hash'] and a[u]['menu_hash'] != b[u]['menu_hash']]
# The loose hash (build-http.py) leaves out numbers, dates and IDs in the text: a menu
# rebuilt with today's date changes its hash every week but not its loose hash.
has_loose = lambda u: a[u].get('menu_hash_loose') and b[u].get('menu_hash_loose')
text_only = {u for u in changed if has_loose(u) and a[u]['menu_hash_loose'] == b[u]['menu_hash_loose']}
beyond = f' ({len(changed) - len(text_only)} beyond numbers, dates and IDs)' if any(has_loose(u) for u in changed) else ''
lines.append(f'{len(b)} hosted servers this week, {len(a)} last week. {len(changed)} menus changed{beyond}, {len(moved)} servers changed how they answer.')
lines.append('')
if moved:
    lines += ['### Up, down or behind a login', '', '| Server | Last week | This week |', '|---|---|---|']
    lines += [f'| {b[u]["name"]} (`{u}`) | {m1} | {m2} |' for u, m1, m2 in sorted(moved)] + ['']
if changed:
    lines += ['### Menus that changed', '']
    for u in sorted(changed):
        before = set(filter(None, a[u]['tool_names'].split(','))), set(filter(None, b[u]['tool_names'].split(',')))
        added, removed = sorted(before[1] - before[0]), sorted(before[0] - before[1])
        what = []
        if added: what.append(f'added {", ".join(added[:8])}{" …" if len(added) > 8 else ""}')
        if removed: what.append(f'removed {", ".join(removed[:8])}{" …" if len(removed) > 8 else ""}')
        if not what: what.append('only numbers, dates or IDs in the text changed' if u in text_only else 'same tools, definitions changed')
        verdict = ''
        old, new = menu_file(PREV, u, a[u]['menu_hash']), menu_file(CUR, u, b[u]['menu_hash'])
        if old and new:
            r = subprocess.run(['node', CLI, 'review', '--json', old, new], capture_output=True, text=True)
            try:
                j = json.loads(r.stdout)
                verdict = f' · review: **{j["verdict"]}**, {j["summary"]}'
            except Exception:
                pass
        lines.append(f'- **{b[u]["name"]}** (`{u}`): {"; ".join(what)} ({a[u]["tools"]} → {b[u]["tools"]} tools, ~{a[u]["tokens"]} → ~{b[u]["tokens"]} tokens){verdict}')
    lines.append('')
new_f = {u: fb[u] - fa.get(u, set()) for u in fb if u in a}
gone_f = {u: fa[u] - fb.get(u, set()) for u in fa if u in b}
new_f = {u: v for u, v in new_f.items() if v}
gone_f = {u: v for u, v in gone_f.items() if v}
if new_f or gone_f:
    lines += ['### Findings (warn and error, run notes aside)', '']
    lines += [f'- new on {b[u]["name"]}: ' + ', '.join(f'`{r}` ({s})' for r, s in sorted(v)) for u, v in sorted(new_f.items())]
    moved = refiled(os.path.join(CUR, 'http', 'findings.jsonl'), lambda f: f.get('url'))
    for u, v in sorted(gone_f.items()):
        gone = sorted(x for x in v if x not in moved.get(u, {}))
        if gone:
            lines.append(f'- gone from {b[u]["name"]}: ' + ', '.join(f'`{r}` ({s})' for r, s in gone))
        for label in sorted({moved[u][x] for x in v if x in moved.get(u, {})}):
            lines.append(f'- now filed as {label} on {b[u]["name"]}: ' + ', '.join(f'`{r}` ({s})' for r, s in sorted(x for x in v if moved.get(u, {}).get(x) == label)))
    lines.append('')


def wrong_listings(d):
    """Hosted servers whose registry URL isn't where they serve (build-http.py: kind registry)."""
    path, out = os.path.join(d, 'http', 'findings.jsonl'), {}
    if os.path.exists(path):
        for line in open(path):
            if line.strip():
                f = json.loads(line)
                if f.get('kind') == 'registry':
                    out[f['url']] = (f['name'], f.get('serves_at', ''))
    return out


wl, wl_before = wrong_listings(CUR), wrong_listings(PREV)
if wl:
    fresh = {u: v for u, v in wl.items() if u not in wl_before}
    lines += ['### Registry entries with the wrong URL', '',
              f'{len(wl)} hosted servers are listed at a URL their own metadata doesn\'t name, and pass discovery at the one it does: '
              'the registry entry is what\'s wrong, so these aren\'t counted among the findings above. '
              + (f'New this week: {len(fresh)}.' if fresh else 'None new this week.'), '']
    lines += [f'- {n}: listed at `{u}`, serves at `{at}`' for u, (n, at) in sorted(fresh.items())] + ([''] if fresh else [])
# stdio: each package rechecked this week against its last check in an earlier week.
WEEKS = os.path.dirname(os.path.abspath(CUR))


def pkg_name(spec):
    i = spec.rfind('@')
    return spec[:i] if i > 0 else spec


def stdio_findings(d):
    path = os.path.join(d, 'stdio', 'findings.jsonl')
    out = collections.defaultdict(set)
    if os.path.exists(path):
        for line in open(path):
            if not line.strip():
                continue
            f = json.loads(line)
            if f['severity'] != 'info' and f['kind'] in ('spec', 'client'):
                out[f['pkg']].add((f['rule'], f['severity']))
    return out


def stdio_versions(d):
    path = os.path.join(d, 'stdio', 'servers.tsv')
    return {pkg_name(l.split('\t')[0]): l.split('\t')[0] for l in open(path).read().splitlines()[1:]} if os.path.exists(path) else {}


cur_versions = stdio_versions(CUR)
if cur_versions:
    cur_f = stdio_findings(CUR)
    earlier = sorted(d for d in (os.path.join(WEEKS, x) for x in os.listdir(WEEKS)) if os.path.isdir(d) and os.path.basename(d) < os.path.basename(CUR.rstrip('/')))
    fixed, broke, new_pkgs = [], [], []
    for name, spec in sorted(cur_versions.items()):
        prev = next((d for d in reversed(earlier) if name in stdio_versions(d)), None)
        if not prev:
            new_pkgs.append(spec)
            continue
        old_spec = stdio_versions(prev)[name]
        before, after = stdio_findings(prev).get(old_spec, set()), cur_f.get(spec, set())
        if before - after: fixed.append((old_spec, spec, sorted(before - after)))
        if after - before: broke.append((old_spec, spec, sorted(after - before)))
    lines += ['### stdio: new releases and new servers', '', f'{len(cur_versions)} rechecked: {len(cur_versions) - len(new_pkgs)} new releases of servers checked before, {len(new_pkgs)} servers new to the bench. Spec and client findings: {len(fixed)} releases fixed some, {len(broke)} brought new ones.', '']
    lines += [f'- fixed in `{b}` (was `{a_}`): ' + ', '.join(f'`{r}`' for r, _ in v) for a_, b, v in fixed[:30]]
    lines += [f'- new in `{b}` (was `{a_}`): ' + ', '.join(f'`{r}` ({sev})' for r, sev in v) for a_, b, v in broke[:30]]
    lines.append('')


# Vendors: the same servers every week, matched by id whatever the version.
def tsv(path):
    if not os.path.exists(path):
        return []
    lines = open(path).read().splitlines()
    cols = lines[0].split('\t')
    return [dict(zip(cols, l.split('\t'))) for l in lines[1:]]


def vendor_rows(d, kind='vendors'):
    return {r['id']: r for r in tsv(os.path.join(d, kind, 'servers.tsv'))}


def vendor_findings(d, rows, kind='vendors'):
    by_spec = {r['server']: i for i, r in rows.items()}
    out = collections.defaultdict(set)
    path = os.path.join(d, kind, 'findings.jsonl')
    if os.path.exists(path):
        for line in open(path):
            if not line.strip():
                continue
            f = json.loads(line)
            if f['severity'] != 'info' and f['kind'] != 'run' and f['server'] in by_spec:
                out[by_spec[f['server']]].add((f['rule'], f['severity']))
    return out


def menu_tools(path):
    try:
        return json.load(open(path))['tools']
    except Exception:
        return None


def version_key(spec):
    """pkg@1.2.3-beta.4 or pkg==1.2.3 to a sortable key; None when there's no version
    (an image digest). A pre-release sorts below its release."""
    m = re.search(r'(?:@|==)v?(\d+(?:\.\d+)*)(?:[-.]?((?:alpha|beta|rc|pre|a|b|dev)[\w.]*))?$', spec.split('@sha256:')[0])
    if not m:
        return None
    pre = m.group(2)
    return (tuple(int(x) for x in m.group(1).split('.')), 0 if pre else 1, tuple(int(x) for x in re.split(r'[.-]', pre or '') if x.isdigit()))


def went_down(old, new):
    a, b = version_key(old), version_key(new)
    return a is not None and b is not None and b < a


def own_servers(kind, title):
    """vendors/ or docker/: the same servers every week, matched by id whatever the version."""
    pa, pb = vendor_rows(PREV, kind), vendor_rows(CUR, kind)
    changed = []
    if not pb:
        return pb, changed
    fa_, fb_ = vendor_findings(PREV, pa, kind), vendor_findings(CUR, pb, kind)
    both = [i for i in pb if i in pa]
    bumped = [i for i in both if pa[i]['server'] != pb[i]['server']]
    started = [i for i in both if int(pa[i]['tools'] or 0) == 0 and int(pb[i]['tools'] or 0) > 0]
    stopped = [i for i in both if int(pa[i]['tools'] or 0) > 0 and int(pb[i]['tools'] or 0) == 0]
    for i in both:
        old, new = os.path.join(PREV, kind, 'menus', i + '.json'), os.path.join(CUR, kind, 'menus', i + '.json')
        if menu_tools(old) is not None and menu_tools(new) is not None and menu_tools(old) != menu_tools(new):
            changed.append((i, old, new))
    lines.extend([f'### {title}', '', f'{len(pb)} this week and {len(pa)} last week, {len(both)} in both: {len(bumped)} new releases, {len(changed)} menus changed, {len(started)} started that didn\'t, {len(stopped)} stopped.', ''])
    for i in sorted(bumped):
        down = went_down(pa[i]['server'], pb[i]['server'])
        lines.append(f'- new release: `{pa[i]["server"]}` → `{pb[i]["server"]}`'
                     + (' (the version went down: the latest release moved to another line, so a change below is between lines, not one release)' if down else ''))
    for i in sorted(started):
        lines.append(f'- now starts: `{pb[i]["server"]}` ({pb[i]["tools"]} tools)')
    for i in sorted(stopped):
        lines.append(f'- stopped starting: `{pb[i]["server"]}`: {pb[i]["why"] or pb[i]["status"]}')
    for i, old, new in sorted(changed):
        names = lambda p: {t['name'] for t in menu_tools(p)}
        added, removed = sorted(names(new) - names(old)), sorted(names(old) - names(new))
        what = '; '.join(filter(None, [added and f'added {", ".join(added[:8])}{" …" if len(added) > 8 else ""}', removed and f'removed {", ".join(removed[:8])}{" …" if len(removed) > 8 else ""}'])) or 'same tools, definitions changed'
        verdict = ''
        r = subprocess.run(['node', CLI, 'review', '--json', old, new], capture_output=True, text=True)
        try:
            j = json.loads(r.stdout)
            verdict = f' · review: **{j["verdict"]}**, {j["summary"]}'
        except Exception:
            pass
        lines.append(f'- menu changed: `{pb[i]["server"]}`: {what} ({pa[i]["tools"]} → {pb[i]["tools"]} tools){verdict}')
    ids = {r['server']: i for i, r in pb.items()}
    moved = refiled(os.path.join(CUR, kind, 'findings.jsonl'), lambda f: ids.get(f.get('server')))
    for i in sorted(both):
        new_v, gone_v = fb_.get(i, set()) - fa_.get(i, set()), fa_.get(i, set()) - fb_.get(i, set())
        fixed_v = sorted(x for x in gone_v if x not in moved.get(i, {}))
        if fixed_v: lines.append(f'- fixed in `{pb[i]["server"]}`: ' + ', '.join(f'`{r}`' for r, _ in fixed_v))
        for label in sorted({moved[i][x] for x in gone_v if x in moved.get(i, {})}):
            lines.append(f'- now filed as {label} in `{pb[i]["server"]}`: ' + ', '.join(f'`{r}`' for r, _ in sorted(x for x in gone_v if moved.get(i, {}).get(x) == label)))
        if new_v: lines.append(f'- new in `{pb[i]["server"]}`: ' + ', '.join(f'`{r}` ({sev})' for r, sev in sorted(new_v)))
    lines.append('')
    return pb, changed


vb, v_changed = own_servers('vendors', "Vendors' own servers")
db, d_changed = own_servers('docker', "Docker's MCP catalog")


# The running trend: one line per week, the same measures every week.
CLIENT_FAILS = {'spec/schema', 'menu/duplicate-name', 'session/result-type', 'session/output-schema'}


def breaking(findings_by_server, rules=None):
    return sum(1 for v in findings_by_server.values() if any((rules is None or r in rules) and sev == 'error' for r, sev in v))


trend = os.path.join(WEEKS, 'trend.tsv')
http_f = findings(CUR)
row = [os.path.basename(CUR.rstrip('/')), str(len(b)), str(sum(1 for r in b.values() if r['mode'] == 'open')), str(len(changed)),
       str(breaking(http_f, CLIENT_FAILS)), str(sum(1 for v in http_f.values() if v)),
       str(len(cur_versions)), str(breaking(stdio_findings(CUR), CLIENT_FAILS)) if cur_versions else '0',
       str(len(vb)), str(sum(1 for r in vb.values() if int(r['tools'] or 0) > 0)), str(len(v_changed)),
       str(len(db)), str(sum(1 for r in db.values() if int(r['tools'] or 0) > 0)), str(len(d_changed))]
header = 'week\thosted\thosted_open\thosted_menus_changed\thosted_client_fails\thosted_with_findings\tstdio_rechecked\tstdio_client_fails\tvendors\tvendors_listing\tvendors_menus_changed\tdocker\tdocker_listing\tdocker_menus_changed\n'
existing = open(trend).read().splitlines() if os.path.exists(trend) else []
kept = [l for l in existing[1:] if not l.startswith(row[0] + '\t')]
with open(trend, 'w') as h:
    h.write(header + ''.join(l + '\n' for l in sorted(kept + ['\t'.join(row)])))
lines += ['### Trend', '', '| Week | Hosted | Open | Menus changed | Hosted that fail in a client | stdio rechecked | stdio that fail in a client | Vendor servers listing tools | Vendor menus changed | Docker catalog listing tools | Docker menus changed |', '|---|---|---|---|---|---|---|---|---|---|---|']
for l in sorted(kept + ['\t'.join(row)])[-8:]:
    c = l.split('\t') + [''] * 6
    lines.append(f'| {c[0]} | {c[1]} | {c[2]} | {c[3]} | {c[4]} | {c[6]} | {c[7]} | {c[9]} | {c[10]} | {c[12]} | {c[13]} |')
lines.append('')
print('\n'.join(lines))
