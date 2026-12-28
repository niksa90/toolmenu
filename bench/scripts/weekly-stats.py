# usage: python3 -I bench/scripts/weekly-stats.py [weeks dir] [--readme README.md]
# The weekly bench's headline numbers, from what the run already wrote: trend.tsv,
# each week's http/servers.tsv and each week's CHANGES.md (compare-weeks.py). Writes
# <weeks dir>/latest.json (this week) and <weeks dir>/history.json (the last 8 runs).
# Nothing here is measured again or typed in: a number that can't be read from the run's
# files is null, and says why in "gaps".
#
#   client_fails     hosted servers with an error a client fails on (compare-weeks.py's
#                    CLIENT_FAILS: the official SDK client rejects the list or a result,
#                    or two tools share a name), trend.tsv's hosted_client_fails
#   menus_changed    hosted servers whose menu differs from last week's beyond numbers,
#                    dates and IDs: menu_hash differs and menu_hash_loose differs too
#                    (menus_changed_any: menu_hash alone, trend.tsv's hosted_menus_changed)
#   breaking_releases  vendors' own servers with a new release this week whose menu
#                    toolmenu review calls breaking against last week's
#
# With --readme, also rewrites the README between the bench markers: the card's alt
# text, the "This week" lines and the trend chart, so the page says what the card shows.
import json, os, re, sys

argv, README = sys.argv[1:], None
if '--readme' in argv:
    i = argv.index('--readme')
    README = argv[i + 1]
    del argv[i:i + 2]
WEEKS = argv[0] if argv else 'bench/results/weekly'
KEEP = 8


def tsv(path):
    if not os.path.exists(path):
        return []
    lines = open(path).read().splitlines()
    cols = lines[0].split('\t')
    return [dict(zip(cols, l.split('\t'))) for l in lines[1:] if l]


def num(v):
    return int(v) if v not in (None, '') else None


def hosted(week):
    return {r['url']: r for r in tsv(os.path.join(WEEKS, week, 'http', 'servers.tsv'))}


def menus_changed(prev, cur):
    """compare-weeks.py's count, beyond numbers, dates and IDs; None when either week's
    servers.tsv has no loose hash (the runs before it was added)."""
    a, b = hosted(prev), hosted(cur)
    if not a or not b or 'menu_hash_loose' not in next(iter(a.values())) or 'menu_hash_loose' not in next(iter(b.values())):
        return None
    changed = [u for u in b if u in a and a[u]['menu_hash'] and b[u]['menu_hash'] and a[u]['menu_hash'] != b[u]['menu_hash']]
    text_only = [u for u in changed if a[u].get('menu_hash_loose') and b[u].get('menu_hash_loose') and a[u]['menu_hash_loose'] == b[u]['menu_hash_loose']]
    return len(changed) - len(text_only)


def section(changes, title):
    m = re.search(r'^### ' + re.escape(title) + r'\n(.*?)(?=^### |\Z)', changes, re.M | re.S)
    return m.group(1) if m else ''


def vendor_releases(changes):
    """Vendors' own servers: (spec, was, what changed, verdict) for each new release whose
    menu changed, from the run's CHANGES.md."""
    s = section(changes, "Vendors' own servers")
    was = {new: old for old, new in re.findall(r'^- new release: `([^`]+)` → `([^`]+)`', s, re.M)}
    out = []
    for spec, what, verdict in re.findall(r'^- menu changed: `([^`]+)`: (.*?) \(\d+ → \d+ tools\)(?: · review: \*\*(\w+)\*\*)?', s, re.M):
        if spec in was:
            out.append({'server': spec, 'was': was[spec], 'what': what, 'verdict': verdict or None})
    return out


def pkg(spec):
    m = re.match(r'^(@?[^@=]+)(?:@|==)(.+)$', spec)
    return (m.group(1), m.group(2)) if m else (spec, '')


def headline_line(r):
    name, version = pkg(r['server'])
    what = r['what']
    m = re.match(r'(added|removed) ([^;]+?)( …)?$', what)
    if m and ';' not in what:
        tools = [t.strip() for t in m.group(2).split(',')]
        n = f'{len(tools)}{"+" if m.group(3) else ""}'
        what = f'{m.group(1)} {n} tool{"s" if len(tools) > 1 or m.group(3) else ""}: ' + ', '.join(f'`{t}`' for t in tools[:3]) + (' …' if len(tools) > 3 or m.group(3) else '')
    elif what == 'same tools, definitions changed':
        what = 'kept its tools and changed their definitions'
    else:
        what = re.sub(r'(added|removed) ([^;]+)', lambda x: f'{x.group(1)} ' + ', '.join(f'`{t.strip()}`' for t in x.group(2).replace(' …', '').split(',')[:3]) + (' …' if x.group(2).count(',') > 2 or '…' in x.group(2) else ''), what)
    tail = {'breaking': 'toolmenu review: breaks callers.', 'safe': 'toolmenu review: safe.'}.get(r['verdict'], '')
    return f'**{name} {version}** {what}. {tail}'.strip()


trend = {r['week']: r for r in tsv(os.path.join(WEEKS, 'trend.tsv'))}
weeks = sorted(w for w in trend if os.path.isdir(os.path.join(WEEKS, w)))[-KEEP:]
all_weeks = sorted(w for w in trend if os.path.isdir(os.path.join(WEEKS, w)))
if not weeks:
    sys.exit(f'no weekly runs under {WEEKS}')

history = []
for w in weeks:
    t = trend[w]
    i = all_weeks.index(w)
    prev = all_weeks[i - 1] if i else None
    changes_path = os.path.join(WEEKS, w, 'CHANGES.md')
    changes = open(changes_path).read() if os.path.exists(changes_path) and prev else ''
    gaps = []
    mc = menus_changed(prev, w) if prev else None
    if prev is None:
        gaps.append('menus_changed: the first run, nothing to compare with')
    elif mc is None:
        gaps.append(f"menus_changed: {prev}'s servers.tsv has no menu_hash_loose")
    rel = vendor_releases(changes) if changes else None
    if rel is None:
        gaps.append('breaking_releases: no CHANGES.md against an earlier week')
    checked = {k: num(t.get(c)) for k, c in (('hosted', 'hosted'), ('stdio', 'stdio_rechecked'), ('vendors', 'vendors'), ('docker', 'docker'))}
    history.append({
        'week': w,
        'checked': checked,
        'checked_total': sum(v for v in checked.values() if v is not None),
        'client_fails': num(t.get('hosted_client_fails')),
        'menus_changed': mc,
        'menus_changed_any': num(t.get('hosted_menus_changed')) if prev else None,
        'breaking_releases': None if rel is None else sum(1 for r in rel if r['verdict'] == 'breaking'),
        'vendor_new_releases': len(re.findall(r'^- new release:', section(changes, "Vendors' own servers"), re.M)) if changes else None,
        'vendor_releases': rel,
        'toolmenu_commit': (open(os.path.join(WEEKS, w, 'toolmenu-commit.txt')).read().strip()[:7] if os.path.exists(os.path.join(WEEKS, w, 'toolmenu-commit.txt')) else None),
        'gaps': gaps,
    })

latest = dict(history[-1])
rel = latest.pop('vendor_releases') or []
ranked = sorted(rel, key=lambda r: (r['verdict'] != 'breaking', r['what'].startswith('same tools'), r['server']))
latest['this_week'] = [headline_line(r) for r in ranked[:3]]
latest['definitions'] = {
    'client_fails': 'Hosted servers (the same panel every week) with an error a client fails on: the official SDK client rejects the tool list or a result, or two tools share a name. trend.tsv, hosted_client_fails.',
    'menus_changed': "Hosted servers whose menu differs from the previous week's beyond numbers, dates and IDs (menu_hash and menu_hash_loose both differ).",
    'breaking_releases': "Vendors' own servers with a new release this week whose menu toolmenu review calls breaking against last week's (CHANGES.md).",
}
for h in history:
    h.pop('vendor_releases')

with open(os.path.join(WEEKS, 'latest.json'), 'w') as f:
    json.dump(latest, f, indent=2, ensure_ascii=False)
    f.write('\n')
with open(os.path.join(WEEKS, 'history.json'), 'w') as f:
    json.dump(history, f, indent=2, ensure_ascii=False)
    f.write('\n')


def words(n):
    return f'{n:,}' if n is not None else 'no figure'


if README:
    d = latest
    alt = (f"toolmenu's weekly bench, run on {d['week']}: {words(d['client_fails'])} of {words(d['checked']['hosted'])} hosted servers fail in an MCP client, "
           f"{words(d['menus_changed'])} hosted menus changed since the week before, and {words(d['breaking_releases'])} of {words(d['vendor_new_releases'])} new vendor releases broke callers. "
           f"{words(d['checked_total'])} servers checked in all.")
    lines = '\n'.join(f'> - {l}' for l in d['this_week']) or '> - No vendor release changed its menu this week.'
    block = f'> [!NOTE]\n> **This week** (run of {d["week"]}, from [CHANGES.md](https://github.com/niksa90/toolmenu/blob/bench/weekly/bench/results/weekly/{d["week"]}/CHANGES.md)):\n>\n{lines}'
    text = open(README).read()
    text, n_alt = re.subn(r'(<!-- bench:card -->.*?<img [^>]*?)alt="[^"]*"', lambda m: m.group(1) + f'alt="{alt}"', text, flags=re.S)
    text, n_week = re.subn(r'<!-- bench:this-week -->.*?<!-- /bench:this-week -->', lambda m: f'<!-- bench:this-week -->\n{block}\n<!-- /bench:this-week -->', text, flags=re.S)
    pts = [(h['week'], h['client_fails']) for h in history if h['client_fails'] is not None]
    top = max(v for _, v in pts)
    chart = '\n'.join([
        '```mermaid', 'xychart-beta',
        '    title "Hosted servers that fail in an MCP client, by weekly run"',
        '    x-axis [' + ', '.join(f'"{w[5:]}"' for w, _ in pts) + ']',
        f'    y-axis "servers" 0 --> {top + 4 - top % 4}',
        '    line [' + ', '.join(str(v) for _, v in pts) + ']', '```'])
    text, n_trend = re.subn(r'<!-- bench:trend -->.*?<!-- /bench:trend -->', lambda m: f'<!-- bench:trend -->\n{chart}\n<!-- /bench:trend -->', text, flags=re.S)
    if not n_alt or not n_week or not n_trend:
        sys.exit(f'{README}: the bench markers are missing (card: {n_alt}, this week: {n_week}, trend: {n_trend})')
    open(README, 'w').write(text)

print(json.dumps({k: latest[k] for k in ('week', 'checked_total', 'client_fails', 'menus_changed', 'breaking_releases', 'gaps')}))
