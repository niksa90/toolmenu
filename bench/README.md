# bench: toolmenu against real servers

Every rule change in toolmenu is checked against real MCP servers before it ships, as
well as against the fixtures in `test/`. This folder holds what that takes, so anyone can
run it again. Not part of the npm package.

**Run it in a container or a throwaway VM.** The scripts install third-party packages
from npm and PyPI and start them as servers. Some write files where they start; each runs
from its own folder for that reason.

## The corpus

| File | What | Servers |
|---|---|---|
| `corpus/registry.tsv` | Recent stdio servers from the MCP registry (npm), no required credentials, that started and listed their tools | 86 |
| `corpus/npm-popular.tsv` | MCP servers on npm by downloads | 60 |
| `corpus/pypi.tsv` | Recent stdio servers on PyPI | 37 |
| `corpus/registry-2026-11.tsv` | npm stdio servers from the MCP registry, new to the bench, needing no credentials, in a seeded random order: every command on each with `scripts/batch-full.sh`. 1,090 of the 1,600 start (results in `results/2026-11-09/`, FINDINGS F17) | 1,600 |
| `corpus/hosted.tsv` | Hosted (Streamable HTTP) servers from the MCP registry that declare no required headers, one per host, sampled with a fixed seed | 200 |

Each line: `id<TAB>package@version` (npm) or `package==version` (PyPI)`<TAB>repository`;
for `hosted.tsv`, `id<TAB>url`.
Versions are pinned, so a rerun checks the same code.

The `session --auto` corpus is the servers across all three lists that answer the
2026-07-28 handshake (`snapshot --json` reports `protocolVersion` `2026-07-28`): 39 at
the last run, 13 from the registry list, 9 from the popular npm list, 17 from PyPI.

## Running

```sh
npm run build
# npm servers: install each, then snapshot (or session)
bench/scripts/batch.sh bench/corpus/registry.tsv /tmp/scan snapshot
bench/scripts/batch.sh bench/corpus/registry.tsv /tmp/scan session
# PyPI servers (needs uv)
bench/scripts/batch-py.sh bench/corpus/pypi.tsv /tmp/scan-py
# Summary of one run
python3 -I bench/scripts/summarize.py bench/corpus/registry.tsv /tmp/scan
```

To check a change: keep a run of the released version, run the change under another
output name (`--json` output in each server's folder), and compare them:

```sh
python3 -I bench/scripts/compare.py /tmp/scan out-before.json out-after.json
python3 -I bench/scripts/compare.py /tmp/scan session-before.json session-after.json session
```

It prints each server whose findings, tokens or tool count differ (for `session`: steps
and their outcomes). Every difference is read by hand before a release: a rule that
changes a finding on a real server has to say why in the changelog.

`TOOLMENU=/path/to/cli.js` runs another build than this checkout's.

Hosted servers are only listed (`snapshot`, no tool calls), or called read-only with
`session --auto --max-calls 10`:

```sh
cut -f1,2 bench/corpus/hosted.tsv | xargs -P 10 -L 1 sh -c \
  'mkdir -p /tmp/hosted/$0 && node dist/cli.js snapshot --json --no-write --no-auth --lists prompts,resources "$1" > /tmp/hosted/$0/snap.json'
```

Behind a proxy, Node's `fetch` only goes through `HTTPS_PROXY` with
`NODE_USE_ENV_PROXY=1` (Node 22.21 and later); without it every host fails to resolve,
and toolmenu says so.

## The reference server

`@modelcontextprotocol/server-everything` is the reference implementation of the protocol.
Pinned: **2.4.1** (2026-12-05, protocols 2026-07-28 and 2025-11-25). Run it in a
container, as the rest of the bench: installed with the network, run without it.

```sh
npm install --prefix /tmp/everything @modelcontextprotocol/server-everything@2.4.1
E=/tmp/everything/node_modules/.bin/mcp-server-everything
node dist/cli.js snapshot --no-write --lists prompts,resources -- $E
node dist/cli.js snapshot --no-write --lists prompts,resources --read-resources -- $E
node dist/cli.js session --auto -- $E
# Its elicitation and sampling demos are marked readOnlyHint: false, so --auto
# never calls them; this scenario does, with allow_writes.
node dist/cli.js session --scenario bench/everything.scenario.yml -- $E
# The 2025 handshake, which it still answers.
node dist/cli.js snapshot --no-write --protocol legacy -- $E
```

What toolmenu reported on 2.4.1, each checked by hand (in a container with
`--network none`):

| Run | Result |
|---|---|
| `snapshot --lists` | 23 tools, 4 prompts, 8 resources, 5 resource templates; declares the Tasks and Events extensions. `spec/deprecated` for the logging capability (deprecated by SEP-2577). `get-header-params`' `x-mcp-header` is valid: no finding. Lists stable and matching the schema. Info only: shared words, an `elicitationId` no tool returns |
| `snapshot --lists --read-resources` | All 8 resources read (one request each): no `lists/resource-*` finding. The rest as above |
| `session --auto` | 12 calls, all answered except `get-roots-list`, which returns `-32021` for the roots capability the request doesn't declare: counted as a client gap (`session/untested`), not the server's. `trigger-event` (new in 2.4) is marked as a write, so it isn't called |
| `session --scenario` | Form, multi-step and URL elicitation each declined once, then answered (the multi-step one with a tool error saying the user declined: the right answer, no finding). Sampling, roots and the async demo's `extensions` capability each `-32021` |
| `snapshot --protocol legacy` | 19 tools. The 17 both versions list are defined the same. Only on 2026-07-28: `get-roots-list`, `trigger-sampling-request`, `trigger-sampling-request-async`, `trigger-elicitation-request-async`, `simulate-research-query`, `trigger-event` (roots and sampling through `input_required`, Tasks, Events). Only on 2025: `toggle-simulated-logging`, `toggle-subscriber-updates` (logging and resource subscriptions, which 2026-07-28 replaced). Info only: `spec/discover`, `menu/capability-dependent` (the three elicitation demos are listed only to a client that declares elicitation), and the shared words and `elicitationId` as above |

2.1.0 gave the same findings on the same runs (22 tools; no `trigger-event`), and
answers the 2025 handshake too.

No finding on the reference server is a false one. A change that makes one appear there
is wrong until shown otherwise.

## Every week

`bench/scripts/weekly.sh` runs the whole bench and writes `bench/results/weekly/<date>/`:

- **Hosted servers** (`corpus/http-panel.tsv`): 109 vendor endpoints (the big companies'
  servers the registry lists under their own domain, and well-known ones it doesn't),
  then a seeded 2,000 from the registry's long tail, one per domain. Each gets
  `auth check` (OAuth discovery, no login), `snapshot` (with `--read-resources
  --max-reads 5`: five resource reads at most), and a read-only `session --auto` of at
  most 10 calls (`scripts/batch-http.sh`). The same panel every week, so a change
  is the server's.
  - `servers.tsv` has two menu hashes: `menu_hash`, exact, and `menu_hash_loose`, which
    leaves out numbers, dates, times and IDs in descriptions, titles, defaults and
    examples (names stay exact). A menu rebuilt with today's date or a live count changes
    the first every week and not the second; `CHANGES.md` counts both.
  - `http/menus/` keeps the vendors' menus, and, gzipped, every other menu the first time
    it's seen and whenever it changes (about 4 MB a week; the first week with this, all of
    them once, about 7 MB). The newest kept copy is a server's menu, so `compare-weeks.py`
    can review any change against it.
  - A failed call whose answer says the run caused it is kept as the run's (kind `run`,
    left out of `CHANGES.md`'s findings): `transient` when the server was busy,
    restarting, rate-limited or behind a 5xx gateway; `needs_access` when the tool asked
    for a key, a token, a paid plan or an x402 payment, which the bench never has.
    Timeouts and schema errors stay the server's: they fail in a client too. Hosted
    servers get 10 calls at most, so a transient failure isn't retried.
  - When the metadata names a URL below the one the registry lists (listed
    `https://host`, metadata `https://host/mcp`), discovery runs there too
    (`auth-resource.json`); if it passes, the `auth/resource-metadata` finding is kept as
    kind `registry`: the registry entry is wrong, not the server. Metadata naming a parent
    (`https://host/` for `https://host/mcp`) or a sibling stays the server's: an auth
    layer answers 401 on every path, so passing there proves nothing about the listing.
    `scripts/refile-registry.py` applies the rule to an earlier week's findings.
- **Vendor and Docker catalog servers** that need a service (a setting names a URL, host
  or database) get `http://localhost:9`, where nothing answers, in a container with no
  network. `build-vendors.py` keeps their failures to connect, and a hang after them, as
  the run's (`needs_service`); a call that refused its arguments stays the server's.
- **stdio servers with a new release, and new ones** (at most 1,000), in containers, with
  the sealed pass that calls every tool (`SEALED=1`) and `snapshot --read-resources`.
  `results/weekly/stdio-versions.tsv` records which version of each package was last
  checked, and the arguments it was started with: a package is tried again when either
  changes.
  - Each package starts with the arguments the registry gives it (`registry-stdio.py`):
    many CLIs serve MCP only behind a subcommand (`snyk mcp -t stdio`, `gk mcp`) and print
    their help when started bare. A package with a required argument the bench has no
    value for is left out, as is one whose value isn't a plain word.
  - The candidates are ranked by last week's npm downloads (`scripts/npm-downloads.py`,
    cached in `results/weekly/npm-downloads.tsv` and refreshed after 28 days), and at
    most 2 come from one publisher (`PER_PUBLISHER`): the GitHub owner of the
    repository, else the npm scope, else the namespace of the registry name. A few accounts publish thousands of generated
    packages (three held about 6,800 of the registry's 19,400 stdio entries in November)
    and filled a third of the week; ranked and capped, they get a few slots, and the
    rest go to packages people install.
  - Nearly every npm package shows 60 to 70 downloads a week from mirrors and bots, so a
    count only means use above that.
  - `results/weekly/<date>/stdio/picked.tsv` lists what was picked: package, publisher,
    downloads, rank.
  - The vendors' own npm servers (`corpus/vendors-npm.tsv`, matched by exact package name) are left out: their pass
    checks them every week, started with their own command and settings, where a
    generic start could fail for the run's reasons and count against them.
- **`CHANGES.md`** against the previous week (`scripts/compare-weeks.py`). A finding that leaves the list because it's now filed as the run's or the
  registry's says so ("now filed as …"), instead of "gone" or "fixed", and a release whose
  version went down (the latest tag moved to another line) is marked. It opens with
  toolmenu's own change when there is one, the version step and the CHANGELOG entries
  that are new since last week, since a new rule moves the numbers as surely as a server
  does. Then: servers that
  went up, down or behind a login, menus that changed (and, for the vendors, `toolmenu
  review` of last week's menu against this week's), findings that appeared or went away.


## Every month

`bench/scripts/monthly-report.py <YYYY-MM> <outdir>` turns a month of weekly runs into
the "State of MCP" report: `state-of-mcp-<YYYY-MM>.md` (for AI readers),
`state-of-mcp-<YYYY-MM>.html` (the page), `card.html` and `data.json` (every figure it
uses). `node bench/scripts/monthly-card.mjs <outdir> <YYYY-MM>` renders the card to
`state-of-mcp-<YYYY-MM>.png`, 1200x630 at 2x.

- The window is the last week before the month and every week in it, so a menu change
  counts across each step from one week to the next, and "changed at least once" is out
  of the hosted servers that listed tools in every run of the window.
- Vendor and Docker catalog releases, and the `toolmenu review` verdicts, come from each
  week's `CHANGES.md`. So does toolmenu's own change: the caveat on it lists the version
  each run used and the CHANGELOG entries new over the month, each once, by their first
  sentence (for a week whose `CHANGES.md` predates that section, from git between the two
  runs' commits), or says the whole month ran one version. A run's commit is read from
  git, so run it where `bench/weekly`'s history is.
- The hosted change figures (servers up in every run, changed at least once, changed
  every week, the kinds of change) and the count of servers failing in a client are also
  given for the vendor endpoints and the long tail, next to the totals; failures out of
  the servers that answered without a login. The vendors are the panel's first rows as
  `build-http.py` reads them (`KEEP_MENUS`, 109 when unset), from
  `corpus/http-panel.tsv` at the last run's commit; `--panel` reads another file. The
  headline figures stay the whole panel's.
- The report answers four questions in order: how much tool menus change, how often the
  changes break callers, where compatibility fails and why, and what that means for
  people building on MCP. Each gets its finding in a sentence, then the evidence.
- `--weeks DIR` reads the weekly results from another checkout (the data lives on
  `bench/weekly`). `--notes notes.md` is the month's writing: a `title:` front-matter
  line, then `## opening`, `## change`, `## breaking`, `## failures`, `## meaning` and
  `## next`, each placed after the evidence it reads. The figures are computed; what they
  mean isn't, so check every claim in the notes against the data, as for
  `docs/FINDINGS.md`. An unknown part is an error. A `summary:` line replaces the computed
  summary. An optional `## toolmenu` part sorts toolmenu's own changes into `### groups`,
  one bullet per CHANGELOG entry, given by how the entry starts; an entry left out, or a
  bullet that matches none, is an error.
- The stdio failures get a table of one publisher's packages, run by run, only when it has
  ten or more failing in the month. Otherwise a sentence says how many publishers they
  come from.
- When every week of the window has `menu_hash_loose`, change figures count only changes
  beyond numbers, dates and IDs, and the report says how many were text alone.
- No server outside the vendor table is named. Most hosted servers are one person's.
- Each month's report goes to `main` under `results/monthly/<YYYY-MM>/`, with its notes,
  `data.json`, `trend.tsv` and that month's `CHANGES.md` files (`changes/<date>.md`).
  The raw weekly runs stay on the `bench/weekly` branch.
