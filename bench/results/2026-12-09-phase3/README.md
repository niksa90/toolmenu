# Bench run, 2026-12-09: phase 3's spec checks

Phase 3 of the 0.31 plan (`docs/plans/0.31-2026-12-gaps.md`): `spec/error-code`,
`spec/cache-scope-pages`, `spec/x-mcp-header-secret`, `session/header-mismatch`,
`spec/stdin-exit`, `spec/capability-inferred`, and `--lists` reading every page. Run with
`bench/scripts/batch-phase3.sh`, from worktrees, so the build didn't change during a run.

- **Hosted:** the 276 servers of `bench/results/2026-12-06-era/servers.tsv` that negotiated
  2026-07-28, `snapshot --lists prompts,resources --no-auth` from here, toolmenu `5537f51`.
  No tool calls; the only requests beyond listing are phase 1's probes and, on a server
  whose menu depends on capabilities, `spec/capability-inferred`'s two raw listings. A first
  run with `9071b21` (before the `--lists` fixes) gave the same findings on 271 of 272
  servers; the other's resources list grew from 25 to 26 between the runs, same findings.
- **stdio:** the 55 servers of `bench/results/2026-12-08-listen/servers.tsv`, installed in
  `node:22-bookworm` containers with the network, then `snapshot --lists prompts,resources`
  and `session --auto` in containers with `--network none`, toolmenu `9071b21` and main
  (`6149d42`, the same installs). The review's fixes after `9071b21` change only paging and
  `session/header-mismatch`'s wording, neither of which these servers reached.

## Files

- `hosted.tsv`, `stdio.tsv`: one row per server: the negotiated protocol, the prompts and
  resources listed, and each rule's count. `no menu`: snapshot didn't list tools this time
  (a login now, a server gone; over stdio, a server that needs the network to start).
  `stdio.tsv` adds the session's `session/header-mismatch` and `spec/error-code` counts, and
  whether this build and main gave the same kinds of finding.

## Counts

| | hosted | stdio |
|---|---|---|
| servers | 276 | 55 |
| listed tools this time | 273 | 50 (49 sessions) |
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
  bench shows they stay quiet on 323 real servers, and that every stdio server here exits
  when its stdin closes.
- `session/header-mismatch` needs tool calls over HTTP; hosted servers get a few read-only
  calls at most, and none were made here.
- `spec/capability-inferred` ran on two hosted servers only, the two whose menus depend on
  capabilities.
