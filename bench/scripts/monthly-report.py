"""python3 -I bench/scripts/monthly-report.py <YYYY-MM> <outdir> [--weeks DIR] [--notes notes.md] [--panel FILE]

The monthly "State of MCP" report, from the weekly bench datasets
(bench/results/weekly/<date>/, trend.tsv and each week's CHANGES.md):

  <outdir>/data.json                  every figure the report uses
  <outdir>/state-of-mcp-<YYYY-MM>.md  the report as Markdown (for AI readers)
  <outdir>/state-of-mcp-<YYYY-MM>.html the report as a page
  <outdir>/card.html                  the 1200x630 share card (render with monthly-card.mjs)

The window is the last week before the month (when there is one) and every week in it,
so menu changes are counted across each step from one week to the next. --notes is the
month's writing: a `title:` front-matter line, then `## opening`, `## change`,
`## breaking`, `## failures`, `## meaning` and `## next` (Markdown paragraphs and bullets),
each placed after the evidence it reads. The figures are computed; what they mean isn't.
A `summary:` line replaces the computed summary, and an optional `## toolmenu` part sorts
toolmenu's own changes into `### groups` (toolmenu_groups below).

The hosted figures are also split into vendor endpoints and the long tail. The vendors
are the first KEEP_MENUS rows of the panel, as build-http.py reads them (its default when
KEEP_MENUS isn't set): bench/corpus/http-panel.tsv as of the last run's commit, or --panel.
"""
import csv, html, itertools, json, os, re, runpy, statistics, subprocess, sys, datetime

args = sys.argv[1:]
if len(args) < 2:
    sys.exit(__doc__)
MONTH, OUT = args[0], args[1]
opt = dict(zip(args[2::2], args[3::2]))
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
WEEKS = opt.get('--weeks', os.path.join(REPO, 'bench', 'results', 'weekly'))
NOTES = opt.get('--notes')
PANEL_PATH = 'bench/corpus/http-panel.tsv'
PANEL = opt.get('--panel')
# git runs in this checkout; TOOLMENU_REPO points it at another repository (tests), as
# for compare-weeks.py.
GIT = os.environ.get('TOOLMENU_REPO', REPO)
# The CHANGELOG's entries as compare-weeks.py lists them: shared, so the two can't drift.
CHANGELOG_ENTRIES = runpy.run_path(os.path.join(HERE, 'changelog.py'))['entries']


def keep_default():
    """build-http.py's KEEP_MENUS default: the vendor rows it keeps menus for."""
    m = re.search(r"os\.environ\.get\('KEEP_MENUS', '(\d+)'\)", open(os.path.join(HERE, 'build-http.py')).read())
    if not m:
        sys.exit('build-http.py: no KEEP_MENUS default to read the vendor rows from; set KEEP_MENUS')
    return int(m.group(1))


# The panel lists the vendor endpoints first, then the registry's long tail; build-http.py
# keeps the menus of its first KEEP_MENUS rows as the vendors'. The same rows here.
VENDOR_ROWS = int(os.environ.get('KEEP_MENUS') or keep_default())
GROUPS = {'vendor_endpoints': 'Vendor endpoints', 'long_tail': 'Long tail'}
CLIENT_FAILS = {'spec/schema', 'menu/duplicate-name', 'session/result-type', 'session/output-schema'}
VS_CODE_MAX_TOOLS = 128  # src/clients.ts: "A chat request can have a maximum of 128 tools enabled at a time."

all_weeks = sorted(d for d in os.listdir(WEEKS) if re.fullmatch(r'\d{4}-\d{2}-\d{2}', d))
weeks = [w for w in all_weeks if w.startswith(MONTH)]
if not weeks:
    sys.exit(f'no weekly runs for {MONTH} in {WEEKS}')
before = [w for w in all_weeks if w < weeks[0]]
window = before[-1:] + weeks
month_name = datetime.date(int(MONTH[:4]), int(MONTH[5:]), 1).strftime('%B %Y')


def tsv(path):
    return list(csv.DictReader(open(path), delimiter='\t')) if os.path.exists(path) else []


def jsonl(path):
    return [json.loads(l) for l in open(path) if l.strip()] if os.path.exists(path) else []


def day(w):
    d = datetime.date.fromisoformat(w)
    return f'{d.day} {d.strftime("%b")}'


def git(*a):
    try:
        r = subprocess.run(['git', '-C', GIT, *a], capture_output=True, text=True)
    except OSError:  # no git here: nothing it would answer is known
        return None
    return r.stdout if r.returncode == 0 else None


def toolmenu_commit(w):
    p = os.path.join(WEEKS, w, 'toolmenu-commit.txt')
    return (open(p).read().strip() or None) if os.path.exists(p) else None


def toolmenu_version(w):
    sha = toolmenu_commit(w)
    try:
        return json.loads(git('show', f'{sha}:package.json')).get('version') if sha else None
    except Exception:
        return None


def changelog(sha):
    """The CHANGELOG's entries at a commit, as (lead, first sentence) pairs (changelog.py)."""
    return CHANGELOG_ENTRIES(git('show', f'{sha}:CHANGELOG.md') or '')


def panel_text():
    """The panel the month's last run used: the file at its recorded commit, so a later edit
    to the panel doesn't move an earlier month's split. --panel, or no such commit here: the
    file as it is."""
    if PANEL:
        if not os.path.exists(PANEL):
            sys.exit(f'{PANEL}: no such panel file (--panel)')
        return open(PANEL).read(), os.path.relpath(PANEL, REPO) if os.path.abspath(PANEL).startswith(REPO + os.sep) else PANEL
    sha = toolmenu_commit(weeks[-1])
    text = git('show', f'{sha}:{PANEL_PATH}') if sha else None
    if text:
        return text, f'{PANEL_PATH} at {sha[:7]}'
    return open(os.path.join(REPO, PANEL_PATH)).read(), PANEL_PATH


panel, panel_source = panel_text()
vendor_urls = {row[1] for row in (line.split('\t') for line in panel.splitlines()[:VENDOR_ROWS]) if len(row) > 1}
group = lambda url: 'vendor_endpoints' if url in vendor_urls else 'long_tail'


# --- hosted: the panel, week by week --------------------------------------------------
hosted = {w: tsv(os.path.join(WEEKS, w, 'http', 'servers.tsv')) for w in window}
lists = lambda r: r['menu_hash'] and int(r['tools'] or 0) > 0
exact = {w: {r['url']: r['menu_hash'] for r in hosted[w] if lists(r)} for w in window}
# The loose hash (build-http.py) leaves out numbers, dates and IDs in the text. When every
# week has it, a change is counted only when it goes beyond those: a menu rebuilt with
# today's date isn't a server changing its tools.
LOOSE = bool(window) and all(hosted[w] and 'menu_hash_loose' in hosted[w][0] for w in window)
hashes = {w: {r['url']: r['menu_hash_loose'] for r in hosted[w] if lists(r) and r['menu_hash_loose']} for w in window} if LOOSE else exact
steps = list(zip(window, window[1:]))
always = set.intersection(*(set(hashes[w]) for w in window)) if window else set()
changes = {u: sum(1 for a, b in steps if hashes[a][u] != hashes[b][u]) for u in always}
text_only = sum(1 for u in always for a, b in steps if exact[a].get(u) != exact[b].get(u) and hashes[a][u] == hashes[b][u]) if LOOSE else 0
churn = [sum(1 for c in changes.values() if c == k) for k in range(len(steps) + 1)]
changed = sum(churn[1:])
# What kind of change each step was, from the tool names: a tool gone, tools only added, or
# the same names with different definitions (descriptions, schemas).
names = {w: {r['url']: {t for t in r['tool_names'].split(',') if t} for r in hosted[w] if lists(r)} for w in window}
kinds = {'same tools, definitions changed': 0, 'tools added, none removed': 0, 'a tool removed': 0}
kinds_by = {g: dict.fromkeys(kinds, 0) for g in GROUPS}
removers, every_reshaped = set(), 0
for u in always:
    reshaped = False
    for a, b in steps:
        if hashes[a][u] == hashes[b][u]:
            continue
        old, new = names[a][u], names[b][u]
        if old - new:
            kind = 'a tool removed'; removers.add(u); reshaped = True
        elif new - old:
            kind = 'tools added, none removed'; reshaped = True
        else:
            kind = 'same tools, definitions changed'
        kinds[kind] += 1
        kinds_by[group(u)][kind] += 1
    every_reshaped += reshaped and changes[u] == len(steps)
# The same servers, step by step, so the weekly bars add up to the total.
step_changes = [{'week': b, 'value': sum(1 for u in always if hashes[a][u] != hashes[b][u])} for a, b in steps]
churn_by = {g: [sum(1 for u, c in changes.items() if group(u) == g and c == k) for k in range(len(steps) + 1)] for g in GROUPS}

last = weeks[-1]
cur = hosted[last]
listing = [r for r in cur if int(r['tools'] or 0) > 0]
tools = sorted(int(r['tools']) for r in listing)
tokens = sorted(int(r['tokens']) for r in listing)
modes = {m: sum(1 for r in cur if r['mode'] == m) for m in ('open', 'oauth', 'auth', 'unreachable')}
protocols = {}
for r in listing:
    protocols[r['protocol'] or 'unknown'] = protocols.get(r['protocol'] or 'unknown', 0) + 1
BUCKETS = [(0, 1000, 'under 1k'), (1000, 5000, '1k to 5k'), (5000, 10000, '5k to 10k'), (10000, 50000, '10k to 50k'), (50000, 10**12, '50k or more')]
token_buckets = [{'label': lab, 'servers': sum(1 for t in tokens if lo <= t < hi)} for lo, hi, lab in BUCKETS]

# The biggest menu cuts of the month, without names (most hosted servers are one person's).
first_tools = {}
for w in window:
    for r in hosted[w]:
        if int(r['tools'] or 0) > 0:
            first_tools.setdefault(r['url'], int(r['tools']))
cuts = sorted(((first_tools[r['url']], int(r['tools'])) for r in listing if r['url'] in first_tools and first_tools[r['url']] >= 20 and int(r['tools']) <= first_tools[r['url']] / 4), key=lambda c: c[1] / c[0])[:2]

causes = {'missing 2026-07-28 fields': set(), 'breaks its own outputSchema': set(), 'list off the schema': set(), 'duplicate tool names': set()}
for f in jsonl(os.path.join(WEEKS, last, 'http', 'findings.jsonl')):
    if f['severity'] != 'error' or f['rule'] not in CLIENT_FAILS:
        continue
    d = ' '.join(f.get('detail') or [])
    if f['rule'] == 'session/result-type' or any(k in d for k in ('resultType', 'cacheScope', 'ttlMs')):
        causes['missing 2026-07-28 fields'].add(f['url'])
    elif f['rule'] == 'session/output-schema':
        causes['breaks its own outputSchema'].add(f['url'])
    elif f['rule'] == 'menu/duplicate-name':
        causes['duplicate tool names'].add(f['url'])
    else:
        causes['list off the schema'].add(f['url'])

failing = set().union(*causes.values())
# Each failing server once, under the causes it has together, so the rows add up.
groups = {}
for u in failing:
    has = [k for k in causes if u in causes[k]]
    key = has[0] if len(has) == 1 else ' + '.join({'missing 2026-07-28 fields': 'missing fields', 'breaks its own outputSchema': 'breaks its outputSchema'}.get(k, k) for k in has)
    groups[key] = groups.get(key, 0) + 1
client_fail_groups = sorted(groups.items(), key=lambda g: (-g[1], g[0]))

# --- the trend table ---------------------------------------------------------------------
trend = [r for r in tsv(os.path.join(WEEKS, 'trend.tsv')) if r['week'] <= last][-8:]
num = lambda v: int(v) if v not in (None, '') else None
series = {k: [{'week': r['week'], 'value': None if k == 'hosted_menus_changed' and r['week'] == all_weeks[0] else num(r.get(k))} for r in trend] for k in ('hosted_open', 'hosted_menus_changed', 'hosted_client_fails', 'stdio_client_fails')}

# --- stdio: every package checked this month ---------------------------------------------
stdio_menu, stdio_fail = set(), set()
for w in weeks:
    for r in tsv(os.path.join(WEEKS, w, 'stdio', 'servers.tsv')):
        if int(r['tools'] or 0) > 0:
            stdio_menu.add(r['pkg'])
    for f in jsonl(os.path.join(WEEKS, w, 'stdio', 'findings.jsonl')):
        if f['severity'] == 'error' and f['rule'] in CLIENT_FAILS:
            stdio_fail.add(f['pkg'])
scope = lambda p: p.split('/')[0] if p.startswith('@') else p.rsplit('@', 1)[0]
# A package can be checked in more than one release in a month: count packages, and keep
# the release count beside it.
package = lambda p: p.rsplit('@', 1)[0] if p.rfind('@') > 0 else p
by_pub, by_pub_releases = {}, {}
for p in stdio_fail:
    by_pub_releases[scope(p)] = by_pub_releases.get(scope(p), 0) + 1
for name in {package(p) for p in stdio_fail}:
    by_pub[scope(name)] = by_pub.get(scope(name), 0) + 1
top_pub = max(by_pub.values()) if by_pub else 0
# The publisher behind the most failures, week by week: a package is checked again only
# after a new release, so each week is a different set of packages.
# Ties go to the first by name: a set's order isn't the same from one run to the next.
top_scope = min(by_pub, key=lambda k: (-by_pub[k], k)) if by_pub else None
pub_weeks = []
for w in weeks:
    rows = [r for r in tsv(os.path.join(WEEKS, w, 'stdio', 'servers.tsv')) if top_scope and scope(r['pkg']) == top_scope]
    bad = {f['pkg'] for f in jsonl(os.path.join(WEEKS, w, 'stdio', 'findings.jsonl')) if f['severity'] == 'error' and f['rule'] in CLIENT_FAILS and top_scope and scope(f['pkg']) == top_scope}
    protos = {}
    for r in rows:
        protos[r['protocol'] or 'none'] = protos.get(r['protocol'] or 'none', 0) + 1
    pub_weeks.append({'week': w, 'checked': len(rows), 'failing': len(bad), 'protocol': max(protos, key=protos.get) if protos else None})

# --- vendors and Docker's catalog, from each week's CHANGES.md ---------------------------
def section(text, title):
    m = re.search(r'^### ' + re.escape(title) + r'\n(.*?)(?=^### |\Z)', text, re.M | re.S)
    return m.group(1) if m else ''


def short(spec):
    spec = spec.split('@sha256:')[0]
    if spec.startswith(('docker.io/', 'ghcr.io/', 'mcr.microsoft.com/')):
        spec = spec.split('/', 1)[1]
    m = re.fullmatch(r'(@?[^@=]+)(?:@|==)(\d[^@]*)', spec)
    return (m.group(1), m.group(2)) if m else (spec, None)


releases = {'vendors': 0, 'docker': 0}
menus_changed = {'vendors': 0, 'docker': 0}
breaking = []
for w in weeks:
    p = os.path.join(WEEKS, w, 'CHANGES.md')
    text = open(p).read() if os.path.exists(p) else ''
    for key, title in (('vendors', "Vendors' own servers"), ('docker', "Docker's MCP catalog")):
        body = section(text, title)
        releases[key] += len(re.findall(r'^- new release:', body, re.M))
        for m in re.finditer(r'^- menu changed: `([^`]+)`: (.*?) · review: \*\*(\w+)\*\*(.*)$', body, re.M):
            menus_changed[key] += 1
            if m.group(3) != 'breaking':
                continue
            n = re.search(r'(\d+) breaking change', m.group(4))
            name, version = short(m.group(1))
            removed = re.search(r'removed ([^;(]+)', m.group(2))
            breaking.append({'server': name, 'release': version or f'image of {day(w)}', 'week': w,
                             'changes': int(n.group(1)) if n else None, 'catalog': key,
                             'removed': removed.group(1).strip() if removed and m.group(2).count(',') < 2 else None})
breaking.sort(key=lambda b: (-(b['changes'] or 0), b['server']))

# --- toolmenu itself, from each week's CHANGES.md ----------------------------------------
# Each week runs the newest toolmenu, and a new rule moves the numbers as surely as a server
# does. CHANGES.md opens with "### toolmenu changed" when it changed since the week before:
# the version step and the CHANGELOG entries new since then. A CHANGES.md written before
# compare-weeks.py listed them has no such section; for those weeks the same list comes
# from git, between the two weeks' toolmenu-commit.txt.
ran = {w: toolmenu_version(w) for w in window}
LABEL = re.compile(r'(\S+) \([0-9a-f]{7,}\)')
MORE = re.compile(r'- … and (\d+) more')
tm_steps = []
for a, b in steps:
    p = os.path.join(WEEKS, b, 'CHANGES.md')
    text = (section(open(p).read(), 'toolmenu changed') if os.path.exists(p) else '').strip().splitlines()
    m = re.match(r'This week ran toolmenu (.+?); last week (.+?)\. ', text[0]) if text else None
    ca, cb = toolmenu_commit(a), toolmenu_commit(b)
    if m:
        for w, lab in ((b, m.group(1)), (a, m.group(2))):
            v = LABEL.fullmatch(lab)
            ran[w] = ran[w] or (v.group(1) if v else None)
        # The entries are the bullets right after the sentence; the line after them is the
        # hosted count, under no heading of its own.
        bullets = list(itertools.takewhile(lambda l: l.startswith('- '), text[2:]))
        tm_steps.append({'week': b, 'entries': [l[2:] for l in bullets if not MORE.fullmatch(l)],
                         'more': sum(int(MORE.fullmatch(l).group(1)) for l in bullets if MORE.fullmatch(l)),
                         'listed': 'can\'t be listed' not in text[0], 'source': 'CHANGES.md'})
    elif ca and cb and ca != cb:
        # No section (a CHANGES.md from before it, or one this script can't read): the same
        # list from git, new by lead and listed by first sentence, as compare-weeks.py does.
        known = all(git('cat-file', '-e', f'{c}^{{commit}}') is not None for c in (ca, cb))
        old = {lead for lead, _ in changelog(ca)} if known else set()
        tm_steps.append({'week': b, 'entries': [line for lead, line in changelog(cb) if lead not in old] if known else [],
                         'more': 0, 'listed': known, 'source': 'git'})
    elif text or not (ca and cb):
        # A section this script can't read, or a run that didn't record its commit: what
        # changed isn't known.
        tm_steps.append({'week': b, 'entries': [], 'more': 0, 'listed': False, 'source': 'CHANGES.md' if text else None})
for s in tm_steps:
    prev = window[window.index(s['week']) - 1]
    s['from'], s['to'] = ran[prev], ran[s['week']]
tm_log = list(dict.fromkeys(x for s in tm_steps for x in s['entries']))
tm_more = sum(s['more'] for s in tm_steps)
tm_unlisted = [s['week'] for s in tm_steps if not s['listed']]
ran_known = [ran[w] for w in window if ran[w]]
one_version = len(ran_known) == len(window) and len(set(ran_known)) == 1 and not tm_log and not tm_more and not tm_unlisted

versions = [ran[w] for w in weeks if ran[w]]
data = {
    'month': MONTH, 'month_name': month_name, 'weeks': weeks, 'window': window,
    'toolmenu': {'first': versions[0] if versions else None, 'last': versions[-1] if versions else None,
                 'ran': [{'week': w, 'version': ran[w]} for w in window], 'one_version': one_version,
                 'steps': tm_steps, 'changelog': tm_log, 'changelog_not_listed': tm_more},
    'hosted': {
        'panel': len(cur), 'modes': modes, 'listing': len(listing),
        'menus_all_month': len(always), 'changed': changed, 'steps': len(steps), 'churn': churn,
        'basis': 'loose' if LOOSE else 'exact', 'text_only_changes': text_only,
        'change_kinds': kinds, 'removed_a_tool': len(removers), 'every_week_reshaped': every_reshaped,
        'tools_median': statistics.median(tools) if tools else 0, 'tools_p90': tools[int(.9 * len(tools))] if tools else 0,
        'tools_max': tools[-1] if tools else 0, 'tokens_median': statistics.median(tokens) if tokens else 0,
        'tokens_p90': tokens[int(.9 * len(tokens))] if tokens else 0, 'tokens_max': tokens[-1] if tokens else 0,
        'over_10k_tokens': sum(1 for t in tokens if t > 10000), 'over_vs_code': sum(1 for t in tools if t > VS_CODE_MAX_TOOLS),
        'token_buckets': token_buckets, 'protocols': sorted(protocols.items(), key=lambda p: -p[1]),
        'cuts': cuts, 'client_fail_causes': {k: len(v) for k, v in causes.items() if v},
        'client_fail_groups': client_fail_groups, 'step_changes': step_changes,
        # What a refreshed menu could expose to a model: the changes that removed no tool.
        # A measure of interface change, not of how well a model adapts.
        'refresh': {'changes': sum(kinds.values()), 'kept_every_tool': sum(kinds.values()) - kinds['a tool removed'], 'removed_a_tool': kinds['a tool removed']},
        'client_fails': len(failing),
        # Servers that answered the handshake without a login (a protocol was negotiated):
        # the ones a client call can fail on. One whose tool list is off the schema lists no
        # tools, so build-http.py doesn't count it open, but it answered.
        'answered': sum(1 for r in cur if r['protocol']),
        # The same figures for the vendor endpoints (the panel's first rows) and the long
        # tail (every other server); each pair adds up to the total above.
        'split_by': {'panel': panel_source, 'vendor_rows': VENDOR_ROWS},
        'split': {g: {'servers': sum(1 for r in cur if group(r['url']) == g), 'answered': sum(1 for r in cur if group(r['url']) == g and r['protocol']),
                      'menus_all_month': sum(churn_by[g]), 'changed': sum(churn_by[g][1:]),
                      'churn': churn_by[g], 'change_kinds': kinds_by[g], 'client_fails': sum(1 for u in failing if group(u) == g)} for g in GROUPS},
    },
    'trend': series,
    'stdio': {'with_menu': len({package(p) for p in stdio_menu}), 'with_menu_releases': len(stdio_menu),
              'client_fail': len({package(p) for p in stdio_fail}), 'client_fail_releases': len(stdio_fail),
              'top_publisher': top_pub, 'top_publisher_releases': by_pub_releases.get(top_scope, 0), 'top_publisher_weeks': pub_weeks},
    'vendors': {'releases': releases, 'menus_changed': menus_changed, 'breaking': breaking},
}

# --- the narrative -----------------------------------------------------------------------
# The figures are computed; what they mean isn't. A month's notes file (--notes) holds the
# writing: a `title:` line, then `## <part>` sections, one per part below. Missing parts are
# left out; an unknown one is an error, so a typo doesn't silently drop a paragraph.
PARTS = ('opening', 'change', 'breaking', 'failures', 'meaning', 'next', 'toolmenu')
story = {}
if NOTES:
    text = open(NOTES).read()
    m = re.match(r'^---\n(.*?)\n---\n', text, re.S)
    if m:
        story.update(re.findall(r'^(\w+): *"?(.*?)"?$', m.group(1), re.M))
        text = text[m.end():]
    for part, body in re.findall(r'^## +(\w+)\n(.*?)(?=^## |\Z)', text, re.M | re.S):
        if part not in PARTS:
            sys.exit(f'{NOTES}: unknown part "## {part}" (known: {", ".join(PARTS)})')
        story[part] = body.strip()

H = data['hosted']
fmt = lambda n: f'{n:,}'
pct = round(100 * H['changed'] / H['menus_all_month']) if H['menus_all_month'] else 0
# Prose speaks of this month only; the charts may show earlier weeks for context.
month_series = {k: [p for p in v if p['week'] in weeks] for k, v in series.items()}
fails = [p['value'] for p in month_series['hosted_client_fails'] if p['value'] is not None]
open_ = [p['value'] for p in month_series['hosted_open'] if p['value'] is not None]
n_breaking = len(breaking)
n_reviewed = menus_changed['vendors'] + menus_changed['docker']
bpct = round(100 * n_breaking / n_reviewed) if n_reviewed else 0
n_releases = releases['vendors'] + releases['docker']
n_changes = sum(kinds.values())
removed_steps = kinds['a tool removed']
fail_words = (f'held at {min(fails)} to {max(fails)}' if fails and max(fails) - min(fails) <= 3 else
              f'went from {fails[0]} to {fails[-1]}' if fails else 'were not measured')
cause_rows = sorted(H['client_fail_causes'].items(), key=lambda c: -c[1])
fields_n = H['client_fail_causes'].get('missing 2026-07-28 fields', 0)
and_list = lambda xs: ', '.join(xs[:-1]) + ' and ' + xs[-1] if len(xs) > 1 else ''.join(xs)
open_partial, open_empty = H['listing'] - H['menus_all_month'], modes['open'] - H['listing']
PANEL_LINE = (f'The {fmt(H["menus_all_month"])} are the panel servers that listed tools in all {len(window)} runs, out of {fmt(H["panel"])}. '
              f'On {day(last)}, {fmt(modes["oauth"] + modes["auth"])} of the others needed a login ({fmt(modes["oauth"])} OAuth, {modes["auth"]} another credential), '
              f'{fmt(modes["unreachable"])} gave no tool list, and {fmt(open_partial)} were open but missing a menu in at least one earlier run'
              + (f'; {open_empty} listed no tools.' if open_empty else '.'))
STEPS_LINE = f'{fmt(n_changes)} changes in all: {and_list([fmt(x["value"]) for x in H["step_changes"]])} in the {len(steps)} weeks after {day(window[0])}.'
pub = data['stdio']['top_publisher_weeks']
R = H['refresh']
REFRESH_HEAD = 'What a refreshed menu could change'
REFRESH_TEXT = (f'{fmt(R["kept_every_tool"])} of the {fmt(R["changes"])} menu changes ({100 * R["kept_every_tool"] / R["changes"]:.1f}%) kept the existing tools available. '
                'That doesn\'t make them harmless: a tool can stay on the menu while its definition changes in a breaking way, with a parameter newly required or a type narrowed. '
                'These changes are potentially manageable by a client that refreshes its menu and gives the model the updated definitions. '
                f'The remaining {fmt(R["removed_a_tool"])} removed a tool. This is a measure of what a refreshed menu could expose to a model, '
                'not of how successfully a model would adapt: this report measures interface change, and model adaptation would take a separate experiment.') if R['changes'] else 'No menu changed this month.'
REJECT_TEXT = (f'The {fails[-1] if fails else 0} hosted servers the official SDK client rejects are a separate category, a failure of protocol compliance. The client refuses their results before a model can respond, '
               'so model capability isn\'t the variable there' + (f'; {fields_n} of them are the 2026-07-28 failures.' if fields_n else '.'))
SD = data['stdio']
_rel = SD['top_publisher_releases']
packages = lambda n: f'{fmt(n)} package{"" if n == 1 else "s"}'
# One publisher's packages run by run are worth a table when they make a cluster, as when
# one gateway broke more than a hundred in November 2026. Otherwise a sentence says there
# was none.
CLUSTER = 10
show_pub = top_pub >= CLUSTER
if show_pub:
    PUB_NOTE = (f'Across the month, {packages(top_pub)} from this publisher failed in a client, out of {packages(SD["client_fail"])} on stdio that failed in all. '
                'The publisher isn\'t named: this report names only vendors\' own servers. '
                f'A package is checked again only after a new release, so each run is a different set of releases: the runs add up to {fmt(_rel)} failing release{"" if _rel == 1 else "s"}'
                + ('.' if _rel == top_pub else ', because one package failed in two.' if _rel - top_pub == 1 else ', because some packages failed in more than one.'))
elif SD['client_fail']:
    PUB_NOTE = (f'{packages(SD["client_fail"])} on stdio failed in a client this month, out of {fmt(SD["with_menu"])} that listed tools. '
                f'They come from {fmt(len(by_pub))} publisher{"" if len(by_pub) == 1 else "s"}'
                + (', one package each.' if top_pub == 1 and len(by_pub) > 1 else '.' if len(by_pub) == 1 else f', none with more than {fmt(top_pub)}.'))
else:
    PUB_NOTE = f'None of the {packages(SD["with_menu"])} on stdio that listed tools this month failed in a client.'
TERMS = 'Two kinds of breakage run through the rest of this report, and their numbers shouldn\'t be added together.'
KINDS_OF_BREAKAGE = [
    ('Backward compatibility', 'Does a client written against last week\'s menu still work with this week\'s?', 'toolmenu review judges it, for the vendors\' servers and Docker\'s catalog. This section.'),
    ('Protocol compliance', 'Does the official SDK client accept what the server sends at all?', 'Checked on every server that lists tools. The next section.'),
]
proto_rows = list(H['protocols'])
newest = max((v for v, _ in proto_rows if re.fullmatch(r'\d{4}-\d{2}-\d{2}', v)), default=None)
PROTO_NOTE = ('2026-07-28 adds required fields: `resultType` on every result, `ttlMs` and `cacheScope` on lists and resource reads '
              '([the spec\'s changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)).') if newest == '2026-07-28' else ''
title = story.get('title') or f'{pct}% of hosted MCP servers changed their tool list in {month_name.split()[0]}'
summary = story.get('summary') or (f'{len(weeks)} weekly runs against {fmt(H["panel"])} hosted MCP servers, {fmt(data["stdio"]["with_menu"])} stdio servers '
           f'and the servers vendors publish. {pct}% of the hosted panel changed its tool menu at least once; '
           f'{bpct}% of reviewed vendor menu changes ({n_breaking} of {n_reviewed}) would break a caller.')
one_in = lambda part, whole: f'about 1 in {round(whole / part)}' if part else 'none'

# Each question: a heading, the finding in a sentence, then the evidence. The essential
# caveats change how the numbers read; the procedural ones say how the runs work.
Q = {
    'change': ('How much do MCP tool menus change?',
               f'{pct}% of the panel changed its menu at least once over {len(weeks)} weekly runs. Most changes reworded what was there; {one_in(removed_steps, n_changes)} removed a tool.'
               + (f' Changes to numbers, dates or IDs alone aren\'t counted: {fmt(text_only)} more week-to-week changes were only that.' if LOOSE else '')),
    'breaking': ('How often do those changes break backward compatibility?',
                 f'{bpct}% of the vendor menu changes toolmenu reviewed would break a client written against the week before: {n_breaking} of {n_reviewed}.'),
    'failures': ('Where does protocol compliance fail, and why?',
                 f'{fails[-1] if fails else 0} hosted servers send results the official SDK client rejects, and the count {fail_words} all month. '
                 + (f'{fields_n} of them leave out fields that 2026-07-28 requires.' if fields_n else '')),
    'meaning': ('What this means for people building on MCP', ''),
}
# (heading, text, a list under it); the third, toolmenu's own changes, is added below.
essential = [
    ('A panel, not a census', f'The hosted panel is the same {fmt(H["panel"])} servers every week: vendor endpoints plus a fixed random sample of the MCP registry. The patterns describe that panel, which is a sample of MCP, not all of it.', []),
    ('What an anonymous client sees', f'Tool menus are measured on servers that answer without a login. The {fmt(modes["oauth"])} behind OAuth only have their auth discovery checked, so their menus aren\'t in these numbers.', []),
]
procedural = [
    'Hosted servers get read-only calls only, a few per server.',
    'Stdio and vendor servers have every tool called once, in containers with no network and dummy credentials. Tools that need a real account answer with an error, and those errors aren\'t counted against the server.',
    f'Stdio servers are the registry\'s npm servers with a new release that week, up to 1,000 a week: {fmt(data["stdio"]["with_menu"])} packages listed tools this month, in {fmt(data["stdio"]["with_menu_releases"])} releases.',
    '"Fails in a client" means the official MCP SDK client rejects what the server sends: a tool list off the schema, two tools with one name, a call result without resultType, or a result that breaks the tool\'s own outputSchema.',
    '"Breaking" is toolmenu review\'s verdict on a menu against the week before: a tool removed, a parameter newly required, a type narrowed. It doesn\'t make the release bad.',
    'Token counts are estimates. A server restarting or timing out that week is in the data, but none is named.',
]
# Vendor endpoints and the long tail, next to the totals. The headline figures stay the whole panel's.
S = H['split']
n_vendors = S['vendor_endpoints']['servers']
SPLIT_LINE = (f'Vendor endpoints are the panel\'s first {fmt(VENDOR_ROWS)} rows, the vendors\' own'
              + (f' ({fmt(n_vendors)} of them in the last run)' if n_vendors != VENDOR_ROWS else '')
              + f'; the long tail is the other {fmt(S["long_tail"]["servers"])} servers, a fixed random sample of the registry.')
share = lambda part, whole: f'{fmt(part)} ({round(100 * part / whole)}%)' if whole else fmt(part)
SPLIT_ROWS = ([('Listed tools in every run', *(S[g]['menus_all_month'] for g in GROUPS), H['menus_all_month']),
               ('Changed their menu at least once', *(share(S[g]['changed'], S[g]['menus_all_month']) for g in GROUPS), share(H['changed'], H['menus_all_month'])),
               ('Changed it every week', *(S[g]['churn'][-1] for g in GROUPS), churn[-1])]
              + [(f'Changes: {k}', *(S[g]['change_kinds'][k] for g in GROUPS), n) for k, n in kinds.items()])
SPLIT_ROWS = [tuple(c if isinstance(c, str) else fmt(c) for c in row) for row in SPLIT_ROWS]
# Out of the servers a client call could fail on: those that answered without a login.
FAIL_SPLIT = ('By part of the panel, out of the servers that answered without a login: '
              f'{fmt(S["vendor_endpoints"]["client_fails"])} of {fmt(S["vendor_endpoints"]["answered"])} vendor endpoints '
              f'and {fmt(S["long_tail"]["client_fails"])} of {fmt(S["long_tail"]["answered"])} in the long tail.')
# Answering isn't listing: a server whose tool list is off the schema is in the first count only.
no_list = H['answered'] - H['listing']
if no_list > 0:
    FAIL_SPLIT += f' That is {fmt(H["answered"])} servers, {fmt(no_list)} more than the {fmt(H["listing"])} open ones: {"it" if no_list == 1 else "they"} answered, but sent no tool list a client can read.'
# Which servers each figure is out of.
COUNTED = [
    (H['panel'], 'hosted servers on the panel, the same every week', 'up, down or behind a login'),
    (H['answered'], 'of them answered without a login in the last run', 'failures in a client'),
    (H['listing'], 'of them listed tools in the last run (the open servers)', 'menu sizes, protocol versions'),
    (H['menus_all_month'], f'of them listed tools in all {len(window)} runs', 'menu changes on the panel'),
    (n_reviewed, 'menu changes in vendors\' servers and Docker\'s catalog', 'breaking changes'),
    (SD['with_menu'], 'stdio packages that listed tools this month', 'stdio failures in a client'),
]

# toolmenu's own changes: which versions ran, and what was new in its CHANGELOG.
span = f'from {day(window[0])} to {day(last)}' if len(window) > 1 else f'of {day(last)}'
by_version = {}
for w in window:
    if ran[w]:
        by_version.setdefault(ran[w], []).append(day(w))
# A run with no version known either recorded no commit, or recorded one this checkout
# doesn't have (the weekly runs' commits are on the bench/weekly branch).
not_recorded = [day(w) for w in window if not ran[w] and not toolmenu_commit(w)]
not_here = [day(w) for w in window if not ran[w] and toolmenu_commit(w)]
unknown = []
if not_recorded:
    unknown.append(f'the {and_list(not_recorded)} ' + ("run didn't record which toolmenu it used" if len(not_recorded) == 1 else "runs didn't record which toolmenu they used"))
if not_here:
    unknown.append((f'the commit the {and_list(not_here)} run recorded isn\'t' if len(not_here) == 1 else f'the commits the {and_list(not_here)} runs recorded aren\'t')
                   + ' in this checkout (fetch the bench/weekly branch)')
RAN = (f'The {len(window)} runs {span} used toolmenu ' + and_list([f'{v} ({and_list(ds)})' for v, ds in by_version.items()]) + ''.join(f'; {u}' for u in unknown)
       if by_version else '; '.join(unknown)[:1].upper() + '; '.join(unknown)[1:]) + '.'
changed_tm = len(by_version) > 1 or bool(tm_log) or bool(tm_more)
if one_version:
    TM = ('One version of toolmenu', f'Every run {span} used toolmenu {ran_known[0]}, and its CHANGELOG gained no entry. A month is a short window for trends.')
else:
    TM = ('toolmenu changed too' if changed_tm else 'Which toolmenu ran',
          RAN + ' A new rule or a changed check moves these numbers as surely as a server does'
          + ('; the failures discussed here were checked against the raw output.' if changed_tm else '.')
          + (f' Its changes before the {and_list([day(w) for w in tm_unlisted])} run{"s" if len(tm_unlisted) > 1 else ""} aren\'t listed.' if tm_unlisted else ''))
TM_LOG_HEAD = (f'New in toolmenu\'s CHANGELOG over these runs ({len(tm_log)}, each listed once'
               + (f', and {tm_more} more its CHANGES.md didn\'t list' if tm_more else '') + ')')


def toolmenu_groups(text):
    """The notes' `## toolmenu` part: a paragraph, then `### group` headings, each with a
    bullet per CHANGELOG entry, given by how the entry starts. Every entry goes in one group:
    one left out, one that matches nothing and one that matches two are errors."""
    intro, *parts = re.split(r'^### +', text, flags=re.M)
    left, out = list(tm_log), []
    for part in parts:
        head, _, body = part.partition('\n')
        found = []
        for start in re.findall(r'^- (.+)$', body, re.M):
            hit = [x for x in left if x.startswith(start)]
            if len(hit) != 1:
                sys.exit(f'{NOTES}: "- {start}" under "{head.strip()}" matches {len(hit)} ungrouped CHANGELOG entries, not 1')
            left.remove(hit[0])
            found.append(hit[0])
        out.append((head.strip(), found))
    if left:
        sys.exit(f'{NOTES}: CHANGELOG entries in no group: ' + '; '.join(x[:60] for x in left))
    return intro.strip(), out


TM_INTRO, TM_GROUPS = toolmenu_groups(story['toolmenu']) if story.get('toolmenu') else ('', [])
if TM_GROUPS:
    TM = (TM[0], TM[1] + ' What changed is listed below, by kind.')
essential.append((*TM, [] if TM_GROUPS else tm_log))
VS_CODE_LINE = (f'{H["over_vs_code"]} list more than {VS_CODE_MAX_TOOLS} tools on their own. VS Code allows {VS_CODE_MAX_TOOLS} in one chat request, '
                'counting the tools of every server the user has enabled.')
DATA_LINE = ('Every week\'s run, with menus, findings and a CHANGES.md against the week before, is on the '
             '[bench/weekly branch](https://github.com/niksa90/toolmenu/tree/bench/weekly/bench/results/weekly) of the toolmenu repository. '
             'To check a server yourself: `npx toolmenu snapshot <url>`, or `npx toolmenu snapshot -- <command>` for a local one.')

# --- Markdown ----------------------------------------------------------------------------
L = ['---', f'title: "{title}"', f'date: {last}', f'summary: "{summary}"', '---', '', f'# {title}', '', f'*State of MCP, {month_name}*', '']
L += [story.get('opening', summary), '',
      f'- **{pct}%** of the {fmt(H["menus_all_month"])} hosted servers that listed tools in every run changed their menu at least once; {churn[-1]} changed it every week.',
      f'- **{bpct}%** of reviewed vendor menu changes ({n_breaking} of {n_reviewed}) would break a caller written against the week before.',
      f'- **{fails[-1] if fails else 0}** hosted servers send results the official SDK client rejects.', '']
L += [f'## {Q["change"][0]}', '', f'**{Q["change"][1]}**', '',
      f'Of the {fmt(H["menus_all_month"])} hosted servers that listed tools in every run from {day(window[0])} to {day(last)}, by how many of the {len(steps)} week-to-week steps changed the menu:', '',
      '| Steps with a change | Servers |', '|---|---|'] + [f'| {k} of {len(steps)} | {fmt(n)} |' for k, n in enumerate(churn)] + ['', PANEL_LINE, '',
      f'The changes, by kind. {STEPS_LINE}', '', '| Kind | Changes |', '|---|---|'] + [f'| {k} | {fmt(n)} |' for k, n in kinds.items()] + ['']
if cuts:
    L += [f'The deepest cut: one server went from {fmt(cuts[0][0])} tools to {fmt(cuts[0][1])}' + (f', another from {fmt(cuts[1][0])} to {fmt(cuts[1][1])}' if len(cuts) > 1 else '') + '.', '']
L += [f'The same figures, by part of the panel. {SPLIT_LINE}', '',
      '| | ' + ' | '.join(GROUPS.values()) + ' | All |', '|---|---|---|---|'] + [f'| {" | ".join(row)} |' for row in SPLIT_ROWS] + ['']
L += [story['change'], ''] if story.get('change') else []
L += [f'## {Q["breaking"][0]}', '', f'**{Q["breaking"][1]}**', '', TERMS, '',
      '| | ' + ' | '.join(k for k, _, _ in KINDS_OF_BREAKAGE) + ' |', '|---|---|---|', '| The question | ' + ' | '.join(q for _, q, _ in KINDS_OF_BREAKAGE) + ' |',
      '| Who judges | ' + ' | '.join(w for _, _, w in KINDS_OF_BREAKAGE) + ' |', '',
      f'Each week toolmenu installs the servers vendors publish, and the images in Docker\'s MCP catalog, at their latest release. A menu change is counted whenever a server\'s menu differs from the week before, new release or not, and `toolmenu review` checks it: {n_reviewed} menu changes this month. The same weeks brought {releases["vendors"]} vendor releases and {releases["docker"]} new catalog images, many of which left the menu as it was.', '']
if breaking:
    L += [f'Each row is one breaking menu change. The last column counts the incompatibilities toolmenu review found in it: a removed tool, a newly required parameter or a narrowed type each count once ({sum(b["changes"] or 0 for b in breaking)} across the {n_breaking}).', '',
          '| Server | Release | Incompatibilities |', '|---|---|---|'] + [f'| `{b["server"]}` | {b["release"]} | {b["changes"] or "?"}{" (removed `" + b["removed"] + "`)" if b["removed"] else ""} |' for b in breaking] + ['']
L += [f'On the hosted panel, where there\'s no release to review, {fmt(H["removed_a_tool"])} servers removed at least one tool during the month.', '']
L += [story['breaking'], ''] if story.get('breaking') else []
L += [f'## {Q["failures"][0]}', '', f'**{Q["failures"][1]}**', '',
      f'Hosted servers failing in a client, week by week: {", ".join("–" if p["value"] is None else str(p["value"]) for p in series["hosted_client_fails"])}. Stdio servers, a different set of packages each week: {", ".join("–" if p["value"] is None else str(p["value"]) for p in series["stdio_client_fails"])}.', '',
      f'Why the {H["client_fails"]} hosted servers fail, in the last run. Each server is counted once, under every cause it has:', '',
      '| Cause | Hosted servers |', '|---|---|'] + [f'| {k} | {n} |' for k, n in H['client_fail_groups']] + ['', FAIL_SPLIT, '',
      PUB_NOTE, ''] + (['| Run | Its packages checked | Failing in a client | Protocol negotiated |', '|---|---|---|---|'] + [f'| {day(x["week"])} | {x["checked"]} | {x["failing"]} | {x["protocol"] or "–"} |' for x in pub] + [''] if show_pub else []) + [
      'The protocol version each open server negotiated:', '', '| Version | Servers |', '|---|---|'] + [f'| {v} | {fmt(n)} |' for v, n in proto_rows] + [''] + ([PROTO_NOTE, ''] if PROTO_NOTE else [])
L += [story['failures'], ''] if story.get('failures') else []
L += [f'## {Q["meaning"][0]}', '', f'### {REFRESH_HEAD}', '', REFRESH_TEXT, '', REJECT_TEXT, ''] + ([story['meaning'], ''] if story.get('meaning') else []) + [
      '### Menus are also large', '',
      f'Half the {fmt(H["listing"])} open servers spend under {fmt(int(H["tokens_median"]))} tokens on their tool definitions; {H["over_10k_tokens"]} spend over 10,000 before the conversation starts, and {VS_CODE_LINE} The largest lists {fmt(H["tools_max"])} tools.', '']
L += [story['next'], ''] if story.get('next') else []
L += ['## Read the numbers with this in mind', '']
for k, v, items in essential:
    L += [f'- **{k}.** {v}' + (f' {TM_LOG_HEAD}:' if items else '')] + [f'  - {x}' for x in items]
L += ['', '### What each figure is out of', '', '| Count | What it is | Used for |', '|---|---|---|'] + [f'| {fmt(n)} | {what} | {use} |' for n, what, use in COUNTED]
L += ['', '### How the runs work', ''] + [f'- {v}' for v in procedural] + ['']
if TM_GROUPS:
    L += [f'### {TM_LOG_HEAD}', ''] + ([TM_INTRO, ''] if TM_INTRO else [])
    for k, items in TM_GROUPS:
        L += [f'**{k}** ({len(items)})', ''] + [f'- {x}' for x in items] + ['']
L += ['## The data', '', DATA_LINE, '']
os.makedirs(OUT, exist_ok=True)
base = f'state-of-mcp-{MONTH}'
open(os.path.join(OUT, base + '.md'), 'w').write('\n'.join(L))
json.dump(data, open(os.path.join(OUT, 'data.json'), 'w'), indent=1)

# --- HTML --------------------------------------------------------------------------------
e = lambda s: html.escape(str(s))


def md_inline(t):
    t = html.escape(t, quote=False)
    t = re.sub(r'`([^`]+)`', r'<code>\1</code>', t)
    t = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', t)
    t = re.sub(r'(?<![*\w])\*([^*]+)\*(?![*\w])', r'<em>\1</em>', t)
    return re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', r'<a href="\2">\1</a>', t)


def md_blocks(text):
    out, items, para = [], [], []
    def flush():
        if para:
            out.append('<p>' + md_inline(' '.join(para)) + '</p>'); para.clear()
        if items:
            out.append('<ul>' + ''.join(f'<li>{md_inline(i)}</li>' for i in items) + '</ul>'); items.clear()
    for line in text.splitlines():
        if line.startswith('- '):
            if para: flush()
            items.append(line[2:])
        elif not line.strip():
            flush()
        elif items and line.startswith('  '):
            items[-1] += ' ' + line.strip()
        else:
            if items: flush()
            para.append(line.strip())
    flush()
    return '\n'.join(out)


def bars(rows, unit='servers', accent=()):
    top = max((n for _, n in rows), default=1) or 1
    return '<div class="bars">' + ''.join(
        f'<div class="bar{" hi" if i in accent else ""}"><span class="bl">{e(lab)}</span>'
        f'<span class="bt" title="{e(lab)}: {fmt(n)} {unit}"><i style="width:{max(n / top * 100, .6):.1f}%"></i></span><span class="bv">{fmt(n)}</span></div>'
        for i, (lab, n) in enumerate(rows)) + '</div>'


def columns(points, label):
    vals = [p['value'] for p in points if p['value'] is not None]
    top = max(vals, default=1) or 1
    cols = ''.join(
        f'<div class="col" title="{e(day(p["week"]))}: {"no data" if p["value"] is None else fmt(p["value"])}">'
        f'<b>{"–" if p["value"] is None else fmt(p["value"])}</b><span class="ct"><i style="height:{0 if p["value"] is None else max(p["value"] / top * 100, 1.5):.1f}%"></i></span>'
        f'<span class="cw">{e(day(p["week"])).replace(" ", "<br>")}</span></div>' for p in points)
    return f'<figure class="mult"><figcaption>{e(label)}</figcaption><div class="cols">{cols}</div></figure>'


take = lambda part: f'<div class="take">{md_blocks(story[part])}</div>' if story.get(part) else ''
shade = lambda k: 0 if k == 0 else 1 + round((k - 1) * 2 / max(len(steps) - 1, 1)) if len(steps) > 1 else 3
cells = ''.join(f'<i class="c{shade(k)}"></i>' * n for k, n in reversed(list(enumerate(churn))))
legend = ''.join(f'<span><i class="c{shade(k)}"></i>{"no change" if k == 0 else ("every week" if k == len(steps) else f"{k} of {len(steps)} weeks")} · {fmt(n)}</span>' for k, n in reversed(list(enumerate(churn))))
vend_rows = ''.join(
    f'<tr><td><code>{e(b["server"])}</code>{"<span class=sub>Docker catalog</span>" if b["catalog"] == "docker" else ""}{"<span class=sub>removed <code>" + e(b["removed"]) + "</code></span>" if b["removed"] else ""}</td><td class="n">{e(b["release"])}</td>'
    f'<td class="vb"><div><span class="bt"><i style="width:{(b["changes"] or 0) / max(x["changes"] or 1 for x in breaking) * 100:.1f}%"></i></span><b>{b["changes"] or "?"}</b></div></td></tr>' for b in breaking)
verdicts = [('safe for a pinned caller', n_reviewed - n_breaking), ('breaking', n_breaking)]
sub = {
    'TITLE': e(title), 'SUMMARY': e(summary), 'MONTH': e(month_name), 'BASE': base,
    'OPENING': md_blocks(story['opening']) if story.get('opening') else f'<p>{e(summary)}</p>',
    'PCT': f'{pct}%', 'PCT_NOTE': e(f'of the {fmt(H["menus_all_month"])} hosted servers up in every run changed their tool menu at least once'),
    'FIGURES': ''.join(f'<div class="fig1"><b>{e(a)}</b><span>{e(b)}</span><small>{e(c)}</small></div>' for a, b, c in [
        (fmt(churn[-1]), 'changed their menu every week', f'{H["every_week_reshaped"]} of them added or removed tools'),
        (f'{bpct}%', 'of reviewed vendor menu changes were breaking', f'{n_breaking} of {n_reviewed} menu changes'),
        (str(fails[-1] if fails else 0), 'hosted servers the official SDK client rejects', f'{fields_n} leave out 2026-07-28 fields' if fields_n else '')]),
    'CELLS': cells, 'LEGEND': legend,
    'GRID_NOTE': e(f'One square per hosted server that listed tools in every run from {day(window[0])} to {day(last)}, shaded by how many of the {len(steps)} week-to-week steps changed its menu. ' + PANEL_LINE),
    'Q1': e(Q['change'][0]), 'Q1_FIND': e(Q['change'][1]),
    'KINDS': bars(list(kinds.items()), unit='changes', accent=(2,)),
    'KINDS_NOTE': e(f'{STEPS_LINE} Of the {churn[-1]} servers that changed every week, {every_reshaped} added or removed tools at least once.'),
    'CHURN_MULT': columns(H['step_changes'], f'Menu changes among the {fmt(H["menus_all_month"])}, each week'),
    'SPLIT_HEAD': ''.join(f'<th>{e(g)}</th>' for g in GROUPS.values()),
    'SPLIT_ROWS': ''.join(f'<tr><td>{e(row[0])}</td>' + ''.join(f'<td class="n r">{e(c)}</td>' for c in row[1:-1]) + f'<td class="n r"><b>{e(row[-1])}</b></td></tr>' for row in SPLIT_ROWS),
    'SPLIT_NOTE': e(SPLIT_LINE + ' The headline figures are the whole panel\'s.'),
    'TAKE_CHANGE': take('change'),
    'Q2': e(Q['breaking'][0]), 'Q2_FIND': e(Q['breaking'][1]), 'TERMS': e(TERMS),
    'KINDS_OF_BREAKAGE': ''.join(f'<div><h3>{e(k)}</h3><p>{e(q)}</p><small>{e(w)}</small></div>' for k, q, w in KINDS_OF_BREAKAGE),
    'VERDICTS': bars(verdicts, unit='menu changes', accent=(1,)),
    'VERDICT_NOTE': e(f'A menu change is counted whenever a vendor server\'s menu differs from the week before, new release or not: {n_reviewed} this month, each checked by toolmenu review. The same weeks brought {releases["vendors"]} vendor releases and {releases["docker"]} new Docker catalog images. On the hosted panel, where there\'s no release to review, {fmt(H["removed_a_tool"])} servers removed at least one tool.'),
    'VEND_ROWS': vend_rows, 'TAKE_BREAKING': take('breaking'),
    'Q3': e(Q['failures'][0]), 'Q3_FIND': e(Q['failures'][1]),
    'CAUSES': bars(H['client_fail_groups'], accent=tuple(i for i, (k, _) in enumerate(H['client_fail_groups']) if k.startswith('missing'))),
    'FAIL_SPLIT': e(FAIL_SPLIT),
    'FAIL_MULTS': columns(series['hosted_client_fails'], 'Hosted servers failing in a client') + columns(series['stdio_client_fails'], 'Stdio servers failing in a client (a different set each week)'),
    'PUB': ('<p class="lbl" style="margin-top:28px">The publisher with the most failing stdio packages, run by run</p>'
            '<div class="scroll"><table class="pub"><thead><tr><th>Run</th><th>Checked</th><th>Failing</th><th>Protocol</th></tr></thead><tbody>'
            + ''.join(f'<tr><td class="n">{e(day(x["week"]))}</td><td class="n">{x["checked"]}</td><td class="n"><b>{x["failing"]}</b></td><td class="n">{e(x["protocol"] or "–")}</td></tr>' for x in pub)
            + '</tbody></table></div>' if show_pub else '') + f'<p class="fnote">{e(PUB_NOTE)}</p>',
    'BREAK_SUM': e(f'Each row is one breaking menu change; the last column counts the incompatibilities toolmenu review found in it ({sum(b["changes"] or 0 for b in breaking)} across the {n_breaking}).'),
    'PROTO': bars(proto_rows, accent=tuple(i for i, (v, _) in enumerate(proto_rows) if v == newest)),
    'PROTO_NOTE': 'The newest version is in red. ' + md_inline(PROTO_NOTE),
    'TAKE_FAILURES': take('failures'),
    'Q4': e(Q['meaning'][0]), 'TAKE_MEANING': take('meaning'),
    'REFRESH_HEAD': e(REFRESH_HEAD), 'REFRESH_TEXT': e(REFRESH_TEXT), 'REJECT_TEXT': e(REJECT_TEXT),
    'REFRESH_KEPT': fmt(H['refresh']['kept_every_tool']), 'REFRESH_REMOVED': fmt(H['refresh']['removed_a_tool']), 'REJECTED': str(fails[-1] if fails else 0),
    'REFRESH_PCT': f'{100 * H["refresh"]["kept_every_tool"] / H["refresh"]["changes"]:.1f}%' if H['refresh']['changes'] else '–',
    'REFRESH_ALL': fmt(H['refresh']['changes']),
    'SIZE': bars([(b['label'], b['servers']) for b in token_buckets], accent=(3, 4)),
    'SIZE_NOTE': e(f'Open hosted servers by the tokens their tool definitions take (estimate). {VS_CODE_LINE[0].upper() + VS_CODE_LINE[1:]} The largest lists {fmt(H["tools_max"])}.'),
    'NEXT': f'<div class="take next">{md_blocks(story["next"])}</div>' if story.get('next') else '',
    'ESSENTIAL': ''.join(f'<div><h3>{e(k)}</h3><p>{e(v)}</p></div>' for k, v, _ in essential)
                 + ''.join(f'<div class="log"><h3>{e(TM_LOG_HEAD)}</h3><ul>{"".join(f"<li>{md_inline(x)}</li>" for x in items)}</ul></div>' for _, _, items in essential if items),
    'COUNTED': ''.join(f'<tr><td class="n r"><b>{fmt(n)}</b></td><td>{e(what)}</td><td>{e(use)}</td></tr>' for n, what, use in COUNTED),
    'TM_GROUPS': (f'<details class="tm"><summary>{e(TM_LOG_HEAD)}</summary>' + (f'<p>{md_inline(TM_INTRO)}</p>' if TM_INTRO else '')
                  + ''.join(f'<h3>{e(k)} ({len(items)})</h3><ul>{"".join(f"<li>{md_inline(x)}</li>" for x in items)}</ul>' for k, items in TM_GROUPS) + '</details>') if TM_GROUPS else '',
    'PROCEDURAL': ''.join(f'<li>{md_inline(v)}</li>' for v in procedural),
    'DATA_LINE': md_inline(DATA_LINE),
}
page = open(os.path.join(HERE, 'monthly-report.html')).read()
card = open(os.path.join(HERE, 'monthly-card.html')).read()
card_sub = {'MONTH': e(month_name), 'WEEKS': str(len(weeks)), 'CELLS': cells, 'PCT': f'{pct}%', 'CHANGED': fmt(H['changed']),
            'ALL': fmt(H['menus_all_month']), 'FAILS': str(fails[-1] if fails else 0), 'EVERY': fmt(churn[-1]),
            'BREAKING': str(n_breaking), 'REVIEWED': str(n_reviewed), 'BPCT': f'{bpct}%'}
for k, v in sub.items():
    page = page.replace('{{' + k + '}}', v)
for k, v in card_sub.items():
    card = card.replace('{{' + k + '}}', v)
assert '{{' not in page and '{{' not in card, re.findall(r'\{\{\w+\}\}', page + card)
open(os.path.join(OUT, base + '.html'), 'w').write(page)
open(os.path.join(OUT, 'card.html'), 'w').write(card)
print(f'{OUT}: {base}.md, {base}.html, card.html, data.json ({len(weeks)} weeks, {fmt(H["panel"])} hosted, {n_breaking} breaking)')
