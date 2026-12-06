# The stdio servers to recheck this week: registry packages whose latest version isn't
# the one last checked, and packages not checked before, at most <max>.
#   python3 -I bench/scripts/stdio-delta.py candidates <versions.tsv> <registry.tsv> > candidates.tsv
#   python3 -I bench/scripts/stdio-delta.py pick <versions.tsv> <registry.tsv> <max>
#       [--downloads npm-downloads.tsv] [--per-publisher N] [--log picked.tsv] > try.tsv
#   python3 -I bench/scripts/stdio-delta.py record <versions.tsv> <try.tsv> <date>
# pick ranks the candidates by last week's npm downloads (npm-downloads.py's cache; packages
# not counted yet come after, in the registry list's seeded order) and takes at most N from
# one publisher: the GitHub owner of the repository, else the npm scope, else the
# namespace of the registry name (column 6, from registry-stdio.py), else the package.
# A few accounts publish thousands of generated packages; the cap keeps them from filling
# the week. --log writes what was picked: package, publisher, downloads, rank.
# versions.tsv: package<TAB>version<TAB>date checked<TAB>arguments. Every package tried is
# recorded, started or not: the same version with the same arguments won't start next week
# either.
import re, sys

mode, versions = sys.argv[1], sys.argv[2]


def split(spec):
    i = spec.rfind('@')
    return (spec[:i], spec[i + 1:]) if i > 0 else (spec, '')


# versions.tsv: package, version, date checked, and the arguments it was started with
# (older rows have none). A package is a candidate again when either changes: a CLI that
# printed its help when started bare is tried again once the registry's arguments are used.
known = {}
try:
    for line in open(versions):
        p = line.rstrip('\n').split('\t') + ['', '']
        if p[0] and p[1]:
            known[p[0]] = (p[1], p[2], p[3])
except FileNotFoundError:
    pass

def publisher(cols):
    """Who published a candidate: the GitHub owner of its repository, else its npm scope,
    else the namespace of its registry name (io.github.<owner>/…, or com.example/…), else
    the package itself."""
    m = re.match(r'https?://github\.com/([^/]+)/', cols[2] if len(cols) > 2 else '')
    if m:
        return m.group(1).lower()
    pkg = split(cols[1])[0]
    if pkg.startswith('@'):
        return pkg.split('/')[0]
    name = cols[5] if len(cols) > 5 else ''
    if '/' in name:
        space = name.split('/')[0].lower()
        return space.removeprefix('io.github.') if space.startswith('io.github.') else space
    return pkg


def candidates(registry):
    for line in open(registry):
        cols = line.rstrip('\n').split('\t')
        if len(cols) < 2:
            continue
        pkg, ver = split(cols[1])
        was = known.get(pkg)
        if not was or was[0] != ver or was[2] != (cols[4] if len(cols) > 4 else ''):
            yield cols


if mode == 'candidates':
    for cols in candidates(sys.argv[3]):
        print('\t'.join(cols))
elif mode == 'pick':
    registry, cap = sys.argv[3], int(sys.argv[4])
    opt = dict(zip(sys.argv[5::2], sys.argv[6::2]))
    per = int(opt['--per-publisher']) if '--per-publisher' in opt else None
    downloads = {}
    if '--downloads' in opt:
        try:
            for line in open(opt['--downloads']):
                p = line.rstrip('\n').split('\t')
                if len(p) >= 2 and p[1].isdigit():
                    downloads[p[0]] = int(p[1])
        except FileNotFoundError:
            pass
    rows = list(candidates(registry))
    if downloads:
        # Stable: equal counts, and the uncounted, keep the registry list's order.
        rows.sort(key=lambda c: (split(c[1])[0] not in downloads, -downloads.get(split(c[1])[0], 0)))
    taken, log = {}, []
    for cols in rows:
        who = publisher(cols)
        if per is not None and taken.get(who, 0) >= per:
            continue
        taken[who] = taken.get(who, 0) + 1
        print('\t'.join(cols))
        log.append((cols[1], who, downloads.get(split(cols[1])[0], '')))
        if len(log) >= cap:
            break
    if '--log' in opt:
        with open(opt['--log'], 'w') as h:
            h.write('pkg\tpublisher\tdownloads_last_week\trank\n')
            for i, (spec, who, n) in enumerate(log, 1):
                h.write(f'{spec}\t{who}\t{n}\t{i}\n')
    print(f'{len(log)} to recheck, from {len(rows)} candidates and {len(taken)} publishers', file=sys.stderr)
elif mode == 'record':
    tried, date = sys.argv[3], sys.argv[4]
    for line in open(tried):
        cols = line.rstrip('\n').split('\t')
        if len(cols) >= 2:
            pkg, ver = split(cols[1])
            known[pkg] = (ver, date, cols[4] if len(cols) > 4 else '')
    with open(versions, 'w') as h:
        for pkg in sorted(known):
            h.write('\t'.join((pkg, *known[pkg])) + '\n')
