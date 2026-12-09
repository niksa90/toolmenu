# Bench run, 2026-12-09: phase 3's spec checks

Phase 3 of the 0.31 plan (`docs/plans/0.31-2026-12-gaps.md`): `spec/error-code`,
`spec/cache-scope-pages`, `spec/x-mcp-header-secret`, `session/header-mismatch`,
`spec/stdin-exit`, `spec/capability-inferred`, and `--lists` reading every page. Run with
`bench/scripts/batch-phase3.sh`, from worktrees, so the build didn't change during a run.

- **Hosted:** the 276 servers of `bench/results/2026-12-06-era/servers.tsv` that negotiated
  2026-07-28, `snapshot --lists prompts,resources --no-auth` from here, toolmenu `60f20df`
  (the page walk as merged, but capped at 50 pages, not 64, and ending a list at a `""`
  cursor, which the merged walk follows). No tool calls; the only requests beyond listing
  are phase 1's probes and, on a server whose menu depends on capabilities,
  `spec/capability-inferred`'s two raw listings.
- **stdio:** the 55 servers of `bench/results/2026-12-08-listen/servers.tsv`, installed in
  `node:22-bookworm` containers with the network, then `snapshot --lists prompts,resources`
  and `session --auto` in containers with `--network none`, toolmenu `9071b21` and main
  (`6149d42`, the same installs). The review's fixes after `9071b21` change how `--lists`
  walks pages and `session/header-mismatch`, which over stdio doesn't run. `9071b21` read the
  lists through the SDK client's own walk; the final walk reads the same pages unless a list
  ends on an echoed page or one the SDK client rejects, which these data can't show.
- **The reference server** `@modelcontextprotocol/server-everything` 2.4.1, with
  `--network none`, toolmenu `d995afd` and main (`6149d42`): over stdio, `snapshot --lists
  prompts,resources --read-resources`, `session` with `bench/everything.scenario.yml` and
  `session --auto`; over Streamable HTTP (its `streamableHttp` mode, in the same container),
  `snapshot --lists prompts,resources`, the scenario, and three `get-header-params` calls
  (`eu-west-1`, `Zürich`, ` padded `: the last two Base64-wrapped by the SDK client). No
  finding from the six rules, and the same findings on both builds, every run
  (`reference-2.4.1-*.json`; `h…` are the HTTP runs). The calls that failed got `-32021`, a
  code the spec defines. Every `get-header-params` call was answered: the server decodes the
  wrapped values, so `session/header-mismatch` stays quiet. On toolmenu's call path the first
  call goes out without its `Mcp-Param-Region` header (toolmenu lists tools past the SDK
  client's cache); the server refuses it with `-32020`, and the SDK client lists the tools
  again and resends it with `=?base64?WsO8cmljaA==?=`, which is answered (plan §13).

## Files

- `reference-2.4.1-*.json`: the reference server's runs on this branch, as above.
- `hosted.tsv`, `stdio.tsv`: one row per server: the negotiated protocol, the prompts and
  resources listed, and each rule's count. `no menu`: snapshot didn't list tools this time
  (a login now, a server gone; over stdio, a server that needs the network to start).
  `spec/stdin-exit` is `n/a` over HTTP. `stdio.tsv` adds the session's
  `session/header-mismatch` and `spec/error-code` counts, and whether this build and main
  gave the same kinds of finding.

## Counts

| | hosted | stdio |
|---|---|---|
| servers | 276 | 55 |
| listed tools this time | 275 | 50 (49 sessions) |
| `spec/error-code` | 0 | 0 (snapshot and session) |
| `spec/cache-scope-pages` | 0 | 0 |
| `spec/x-mcp-header-secret` | 0 | 0 |
| `spec/stdin-exit` | stdio only | 0 |
| `spec/capability-inferred` | 0 (2 menus depend on capabilities) | 0 (none does) |
| `session/header-mismatch` | not run (HTTP calls) | HTTP only |
| same kinds of finding as main | – | 50 of 50 |

`_haymon-ai_dbmcp` gave the same kinds of finding on both builds in different numbers: its
calls, with no database to reach, race between two timeouts.

## What it doesn't show

- No server here broke any of the six rules, so each rests on its fixtures
  (`test/fixtures/modern-server.mjs`, `header-server.mjs`) for the cases that fire. The
  bench shows they stay quiet on 325 real servers, and that each of the 50 stdio servers
  that started exits when its stdin closes.
- `session/header-mismatch` needs tool calls over HTTP; hosted servers get a few read-only
  calls at most, and none were made here.
- `spec/capability-inferred` ran on two hosted servers only, the two whose menus depend on
  capabilities.
