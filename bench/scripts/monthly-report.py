"""python3 -I bench/scripts/monthly-report.py <YYYY-MM> <outdir> [--weeks DIR] [--notes notes.md]

The monthly "State of MCP" report, from the weekly bench datasets
(bench/results/weekly/<date>/, trend.tsv and each week's CHANGES.md):

  <outdir>/data.json                  every figure the report uses
  <outdir>/state-of-mcp-<YYYY-MM>.md  the report as Markdown (for AI readers)
  <outdir>/state-of-mcp-<YYYY-MM>.html the report as a page
  <outdir>/card.html                  the 1200x630 share card (render with monthly-card.mjs)

The window is the last week before the month (when there is one) and every week in it,
so menu changes are counted across each step from one week to the next. --notes adds a
short hand-written "What stood out" section (Markdown bullets and paragraphs): the
figures are computed, the reading of them isn't.
"""
import csv, html, json, os, re, statistics, subprocess, sys, datetime

args = sys.argv[1:]
if len(args) < 2:
    sys.exit(__doc__)
MONTH, OUT = args[0], args[1]
opt = dict(zip(args[2::2], args[3::2]))
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
WEEKS = opt.get('--weeks', os.path.join(REPO, 'bench', 'results', 'weekly'))
NOTES = opt.get('--notes')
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
    return [json.loads(l) for l in open(path)] if os.path.exists(path) else []


def day(w):
    d = datetime.date.fromisoformat(w)
    return f'{d.day} {d.strftime("%b")}'


def toolmenu_version(w):
    p = os.path.join(WEEKS, w, 'toolmenu-commit.txt')
    if not os.path.exists(p):
        return None
    sha = open(p).read().strip()
    try:
        pkg = subprocess.run(['git', '-C', REPO, 'show', f'{sha}:package.json'], capture_output=True, text=True, check=True).stdout
        return json.loads(pkg)['version']
    except Exception:
        return None


# --- hosted: the panel, week by week --------------------------------------------------
hosted = {w: tsv(os.path.join(WEEKS, w, 'http', 'servers.tsv')) for w in window}
hashes = {w: {r['url']: r['menu_hash'] for r in hosted[w] if r['menu_hash']} for w in window}
steps = list(zip(window, window[1:]))
always = set.intersection(*(set(hashes[w]) for w in window)) if window else set()
changes = {u: sum(1 for a, b in steps if hashes[a][u] != hashes[b][u]) for u in always}
churn = [sum(1 for c in changes.values() if c == k) for k in range(len(steps) + 1)]
changed = sum(churn[1:])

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
by_pub = {}
for p in stdio_fail:
    by_pub[scope(p)] = by_pub.get(scope(p), 0) + 1
top_pub = max(by_pub.values()) if by_pub else 0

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

versions = [v for v in (toolmenu_version(w) for w in weeks) if v]
data = {
    'month': MONTH, 'month_name': month_name, 'weeks': weeks, 'window': window,
    'toolmenu': {'first': versions[0] if versions else None, 'last': versions[-1] if versions else None},
    'hosted': {
        'panel': len(cur), 'modes': modes, 'listing': len(listing),
        'menus_all_month': len(always), 'changed': changed, 'steps': len(steps), 'churn': churn,
        'tools_median': statistics.median(tools) if tools else 0, 'tools_p90': tools[int(.9 * len(tools))] if tools else 0,
        'tools_max': tools[-1] if tools else 0, 'tokens_median': statistics.median(tokens) if tokens else 0,
        'tokens_p90': tokens[int(.9 * len(tokens))] if tokens else 0, 'tokens_max': tokens[-1] if tokens else 0,
        'over_10k_tokens': sum(1 for t in tokens if t > 10000), 'over_vs_code': sum(1 for t in tools if t > VS_CODE_MAX_TOOLS),
        'token_buckets': token_buckets, 'protocols': sorted(protocols.items(), key=lambda p: -p[1]),
        'cuts': cuts, 'client_fail_causes': {k: len(v) for k, v in causes.items() if v},
    },
    'trend': series,
    'stdio': {'with_menu': len(stdio_menu), 'client_fail': len(stdio_fail), 'top_publisher': top_pub},
    'vendors': {'releases': releases, 'menus_changed': menus_changed, 'breaking': breaking},
}

# --- shared wording ----------------------------------------------------------------------
H = data['hosted']
fmt = lambda n: f'{n:,}'
pct = round(100 * H['changed'] / H['menus_all_month']) if H['menus_all_month'] else 0
title = f'State of MCP: {month_name}'
headline = f'{pct}% of hosted MCP servers changed their tool list in {month_name.split()[0]}'
fails = [p['value'] for p in series['hosted_client_fails'] if p['value'] is not None]
open_ = [p['value'] for p in series['hosted_open'] if p['value'] is not None]
n_breaking = len(breaking)
n_releases = releases['vendors'] + releases['docker']
summary = (f'{len(weeks)} weekly runs of toolmenu against {fmt(H["panel"])} hosted MCP servers, {fmt(data["stdio"]["with_menu"])} stdio '
           f'servers from npm and the servers vendors publish themselves. {pct}% of hosted menus changed at least once; '
           f'{fails[-1] if fails else 0} hosted servers send results the official SDK client rejects.')
fail_words = (f'held at {min(fails)} to {max(fails)}' if fails and max(fails) - min(fails) <= 3 else
              f'went from {fails[0]} to {fails[-1]}' if fails else 'were not measured')


def md_inline(t):
    t = html.escape(t, quote=False)
    t = re.sub(r'`([^`]+)`', r'<code>\1</code>', t)
    t = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', t)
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


notes = open(NOTES).read().strip() if NOTES else ''
caveats = [
    ('Which servers', f'The hosted panel is the same {fmt(H["panel"])} every week: vendor endpoints plus a fixed random sample of the MCP registry. Stdio servers are the registry\'s npm servers with a new release that week, up to 1,000. Neither is all of MCP.'),
    ('Servers behind a login', 'OAuth servers get their auth discovery checked, not their tools. Hosted servers only get read-only calls, a few per server.'),
    ('Real credentials', 'Stdio and vendor servers have their tools called in containers with no network and dummy credentials. Tools that need a real account answer with an error, and those errors aren\'t counted against the server.'),
    ('One fixed toolmenu', f'Each week ran the newest toolmenu ({data["toolmenu"]["first"]} to {data["toolmenu"]["last"]}), and rules change between releases. A finding that appears or goes away can be toolmenu\'s doing, not the server\'s.' if data['toolmenu']['first'] != data['toolmenu']['last'] else f'Every week ran toolmenu {data["toolmenu"]["first"]}.'),
    ('Temporary failures', 'A server restarting or timing out that week is in the data, but none is named here.'),
]

# --- Markdown ----------------------------------------------------------------------------
L = [f'---', f'title: "{title}"', f'date: {last}', f'summary: "{summary}"', '---', '', f'# {title}', '', f'**{headline}.**', '', summary, '']
L += ['## The month in numbers', '',
      f'- **{fmt(H["panel"])}** hosted servers checked every week. On {day(last)}, {fmt(modes["open"])} were open, {fmt(modes["oauth"])} asked for OAuth, {modes["auth"]} for another credential and {modes["unreachable"]} didn\'t answer.',
      f'- **{pct}%** of the hosted menus that were up in every run ({fmt(H["changed"])} of {fmt(H["menus_all_month"])}) changed at least once. {churn[-1]} changed every week.',
      f'- **{fails[-1] if fails else 0}** hosted servers send results the official MCP SDK client rejects. Week by week the count {fail_words}.',
      f'- **{n_breaking}** menu changes rated breaking by `toolmenu review`, across {releases["vendors"]} vendor releases and {releases["docker"]} new Docker catalog images.',
      f'- **{fmt(data["stdio"]["client_fail"])}** of {fmt(data["stdio"]["with_menu"])} stdio servers from npm failed in a client at some point in the month.', '']
if notes:
    L += ['## What stood out', '', notes, '']
L += ['## Menus that don\'t sit still', '',
      f'An agent\'s client lists a server\'s tools and puts them in the prompt. When the menu changes, prompt caches miss and an agent may call a tool that\'s gone. Of the {fmt(H["menus_all_month"])} hosted servers that listed tools in every run, this many changed in how many of the {len(steps)} week-to-week steps:', '',
      '| Weeks with a change | Servers |', '|---|---|'] + [f'| {k} of {len(steps)} | {fmt(n)} |' for k, n in enumerate(churn)] + ['']
if cuts:
    L += ['The deepest cuts: ' + ' and '.join(f'one server went from {fmt(a)} tools to {fmt(b)}' for a, b in cuts) + '.', '']
L += ['## Menu size', '', f'Across the {fmt(H["listing"])} open servers on {day(last)}:', '', '| | Tools | Tokens (estimate) |', '|---|---|---|',
      f'| Median | {H["tools_median"]:g} | ~{fmt(int(H["tokens_median"]))} |', f'| 90th percentile | {H["tools_p90"]} | ~{fmt(H["tokens_p90"])} |', f'| Largest | {fmt(H["tools_max"])} | ~{fmt(H["tokens_max"])} |', '',
      f'{H["over_10k_tokens"]} servers spend more than 10,000 tokens on their menu before the conversation starts, and {H["over_vs_code"]} list more than {VS_CODE_MAX_TOOLS} tools, VS Code\'s limit for a chat request.', '',
      '## Protocol versions', '', '| Version | Servers |', '|---|---|'] + [f'| {v} | {fmt(n)} |' for v, n in H['protocols']] + ['']
L += ['## What breaks clients', '',
      'A server fails in a client when the official SDK client rejects what it sends: a tool list off the schema, two tools with one name, a call result without `resultType`, or a result that breaks the tool\'s own `outputSchema`.', '',
      f'Hosted servers failing in a client, week by week: {", ".join(str(p["value"]) for p in series["hosted_client_fails"])}. On {day(last)}, by cause:', '',
      '| Cause | Servers |', '|---|---|'] + [f'| {k} | {n} |' for k, n in H['client_fail_causes'].items()] + ['']
L += ['## Vendor releases', '',
      f'Each week toolmenu installs the servers vendors publish at their latest release, and `toolmenu review` says whether a client written against last week\'s menu still works. This month: {releases["vendors"]} vendor releases and {releases["docker"]} new Docker catalog images, {menus_changed["vendors"] + menus_changed["docker"]} menu changes, {n_breaking} rated breaking.', '']
if breaking:
    L += ['| Server | Release | Breaking changes |', '|---|---|---|'] + [f'| `{b["server"]}` | {b["release"]} | {b["changes"] or "?"}{" (removed `" + b["removed"] + "`)" if b["removed"] else ""} |' for b in breaking] + ['',
          '"Breaking" means a caller written against the old menu may now fail: a tool removed, a parameter newly required, a type narrowed. It doesn\'t mean the release is bad.', '']
L += ['## What this doesn\'t show', ''] + [f'- **{k}.** {v}' for k, v in caveats] + ['',
      '## The data', '', 'Every week\'s run, with menus, findings and a `CHANGES.md` against the week before, is on the [`bench/weekly` branch](https://github.com/niksa90/toolmenu/tree/bench/weekly/bench/results/weekly) of the toolmenu repository. To run the same checks on a server: `npx toolmenu snapshot <url>`, or `npx toolmenu snapshot -- <command>` for a local one.', '']
os.makedirs(OUT, exist_ok=True)
base = f'state-of-mcp-{MONTH}'
open(os.path.join(OUT, base + '.md'), 'w').write('\n'.join(L))
json.dump(data, open(os.path.join(OUT, 'data.json'), 'w'), indent=1)

# --- HTML --------------------------------------------------------------------------------
e = lambda s: html.escape(str(s))


def bars(rows, unit='servers', accent=()):
    top = max((n for _, n in rows), default=1) or 1
    return '<div class="bars">' + ''.join(
        f'<div class="bar{" hi" if i in accent else ""}" title="{e(lab)}: {fmt(n)} {unit}"><span class="bl">{lab}</span>'
        f'<span class="bt"><i style="width:{max(n / top * 100, .6):.1f}%"></i></span><span class="bv">{fmt(n)}</span></div>'
        for i, (lab, n) in enumerate(rows)) + '</div>'


def columns(points, label):
    vals = [p['value'] for p in points if p['value'] is not None]
    top = max(vals, default=1) or 1
    cols = ''.join(
        f'<div class="col" title="{e(day(p["week"]))}: {"no data" if p["value"] is None else fmt(p["value"])}">'
        f'<b>{"–" if p["value"] is None else fmt(p["value"])}</b><span class="ct"><i style="height:{0 if p["value"] is None else max(p["value"] / top * 100, 1.5):.1f}%"></i></span>'
        f'<span class="cw">{e(day(p["week"]))}</span></div>' for p in points)
    return f'<figure class="mult"><figcaption>{label}</figcaption><div class="cols">{cols}</div></figure>'


shade = lambda k: 0 if k == 0 else 1 + round((k - 1) * 2 / max(len(steps) - 1, 1)) if len(steps) > 1 else 3
cells = ''.join(f'<i class="c{shade(k)}"></i>' * n for k, n in reversed(list(enumerate(churn))))
legend = ''.join(f'<span><i class="c{shade(k)}"></i>{"no change" if k == 0 else ("every week" if k == len(steps) else f"{k} of {len(steps)} weeks")} · {fmt(n)}</span>' for k, n in reversed(list(enumerate(churn))))
figures = [
    (fmt(churn[-1]), 'hosted servers changed their menu every week', f'{fmt(H["changed"])} of {fmt(H["menus_all_month"])} changed at least once'),
    (fmt(open_[-1]) if open_ else '–', 'hosted servers open to any client', f'{open_[-1] - open_[0]:+,} since {day(series["hosted_open"][0]["week"])}' if len(open_) > 1 else ''),
    (str(fails[-1]) if fails else '–', 'hosted servers the official SDK client rejects', f'{fails[-1] - fails[0]:+} since {day(series["hosted_client_fails"][0]["week"])}' if len(fails) > 1 else ''),
    (str(n_breaking), 'vendor menu changes rated breaking', f'across {n_releases} releases'),
]
fig_html = ''.join(f'<div class="fig1"><b>{e(a)}</b><span>{e(b)}</span><small>{e(c)}</small></div>' for a, b, c in figures)
mults = (columns(series['hosted_open'], 'Hosted servers open') + columns(series['hosted_menus_changed'], 'Hosted menus changed that week')
         + columns(series['hosted_client_fails'], 'Hosted servers failing in a client') + columns(series['stdio_client_fails'], 'Stdio servers failing in a client'))
vend_rows = ''.join(
    f'<tr><td><code>{e(b["server"])}</code>{"<span class=sub>Docker catalog</span>" if b["catalog"] == "docker" else ""}{"<span class=sub>removed <code>" + e(b["removed"]) + "</code></span>" if b["removed"] else ""}</td><td class="n">{e(b["release"])}</td>'
    f'<td class="vb"><span class="bt"><i style="width:{(b["changes"] or 0) / max(x["changes"] or 1 for x in breaking) * 100:.1f}%"></i></span><b>{b["changes"] or "?"}</b></td>'
    '</tr>' for b in breaking)
proto_rows = [(v, n) for v, n in H['protocols']]
newest = max((v for v, _ in proto_rows if re.fullmatch(r'\d{4}-\d{2}-\d{2}', v)), default=None)
proto_hi = next((i for i, (v, _) in enumerate(proto_rows) if v == newest), None)
tok_rows = [(b['label'], b['servers']) for b in token_buckets]
cause_rows = sorted(H['client_fail_causes'].items(), key=lambda c: -c[1])
leader = proto_rows[0][0] if proto_rows else '–'
newest_n = dict(proto_rows).get(newest, 0)
sub = {
    'TITLE': e(title), 'HEADLINE': e(headline), 'SUMMARY': e(summary), 'DATE': e(day(last) + ' ' + last[:4]), 'MONTH': e(month_name),
    'BASE': base, 'FIGURES': fig_html, 'CELLS': cells, 'LEGEND': legend, 'STEPS': str(len(steps)),
    'GRID_NOTE': e(f'Each square is one of the {fmt(H["menus_all_month"])} hosted servers that listed tools in every run from {day(window[0])} to {day(last)}, shaded by how many of the {len(steps)} week-to-week steps changed its menu.'),
    'NOTES': ('<section class="band notes"><div class="wrap"><h2>What stood out</h2>' + md_blocks(notes) + '</div></section>') if notes else '',
    'MULTS': mults,
    'TREND_HEAD': e(f'Hosted failures {fail_words}; {open_[0] - open_[-1]} fewer hosted servers were open than on {day(series["hosted_open"][0]["week"])}' if len(open_) > 1 and open_[0] > open_[-1] else f'Hosted failures {fail_words}'),
    'SIZE_HEAD': e(f'Half the open servers spend under {fmt(int(H["tokens_median"]))} tokens on their menu; {H["over_10k_tokens"]} spend over 10,000'),
    'SIZE_BARS': bars(tok_rows, accent=(3, 4)), 'SIZE_NOTE': e(f'{H["over_vs_code"]} servers list more than {VS_CODE_MAX_TOOLS} tools, VS Code\'s limit for a chat request. The largest lists {fmt(H["tools_max"])} tools, about {fmt(H["tokens_max"])} tokens.'),
    'PROTO_HEAD': e(f'{leader} is the most common version; {fmt(newest_n)} servers speak {newest}' if newest and newest != leader else f'{leader} is the most common version'),
    'PROTO_BARS': bars(proto_rows, accent=() if proto_hi is None else (proto_hi,)),
    'PROTO_NOTE': e(f'{newest} adds required fields to results: resultType on every result, ttlMs and cacheScope on lists.') if newest == '2026-07-28' else '',
    'FAIL_HEAD': e(f'{fails[-1] if fails else 0} hosted servers send results the official SDK client rejects'),
    'FAIL_BARS': bars(cause_rows, accent=(0,)), 'FAIL_TEXT': e(f'Week by week the count {fail_words}. Counted when the official SDK client rejects what a server sends: a tool list off the schema, two tools with one name, a call result without resultType, or a result that breaks the tool\'s own outputSchema.'),
    'VEND_HEAD': e(f'{n_breaking} vendor menu changes would break a caller written against the week before'),
    'VEND_TEXT': e(f'{releases["vendors"]} vendor releases and {releases["docker"]} new Docker catalog images this month, {menus_changed["vendors"] + menus_changed["docker"]} menu changes. toolmenu review rated these breaking: a tool removed, a parameter newly required, a type narrowed. That doesn\'t make the release bad; it means a client pinned to the old menu should look before it upgrades.'),
    'VEND_ROWS': vend_rows,
    'CAVEATS': ''.join(f'<div><h3>{e(k)}</h3><p>{e(v)}</p></div>' for k, v in caveats),
}
page = open(os.path.join(HERE, 'monthly-report.html')).read()
card = open(os.path.join(HERE, 'monthly-card.html')).read()
card_sub = {'MONTH': e(month_name), 'PANEL': fmt(H['panel']), 'STDIO': fmt(data['stdio']['with_menu']), 'WEEKS': str(len(weeks)),
            'CELLS': cells, 'PCT': f'{pct}%', 'CHANGED': fmt(H['changed']), 'ALL': fmt(H['menus_all_month']),
            'FAILS': str(fails[-1] if fails else 0), 'OVER': str(H['over_vs_code']), 'BREAKING': str(n_breaking)}
for k, v in sub.items():
    page = page.replace('{{' + k + '}}', v)
for k, v in card_sub.items():
    card = card.replace('{{' + k + '}}', v)
assert '{{' not in page and '{{' not in card, re.findall(r'\{\{\w+\}\}', page + card)
open(os.path.join(OUT, base + '.html'), 'w').write(page)
open(os.path.join(OUT, 'card.html'), 'w').write(card)
print(f'{OUT}: {base}.md, {base}.html, card.html, data.json ({len(weeks)} weeks, {fmt(H["panel"])} hosted, {n_breaking} breaking)')
