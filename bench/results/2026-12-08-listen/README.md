# Bench run, 2026-12-08: the listen stream and cache hints

Phase 2 of the 0.31 plan (`docs/plans/0.31-2026-12-gaps.md`): `session --auto` on 2026-07-28
servers, for `session/listen-refused`, `session/listen-stream`, `session/stale-cache` and
the TTL cost `session/unannounced` now adds. Run with `bench/scripts/batch-listen.sh`:
each server installed in a `node:22-bookworm` container with the network, then run in one
with `--network none` (read-only calls only, no credentials).

- **stdio:** the 55 servers of `bench/results/2026-12-06-era/servers.tsv` that negotiated
  2026-07-28 (from `bench/corpus/registry-2026-11.tsv`).
  - First run: toolmenu `80cce5d`, with main (`f24efd9`, 0.32.0) on the same installs
    (`BEFORE=`). No server's findings differed between the two.
  - Second run, the rows here: toolmenu `5cfca4d`, rebuilt to `ae98645` while it ran, so
    the rows come from both builds. The two differ in how a failed listen is reported, how
    an acknowledgement's filter is validated, and the order of the before-acknowledgement
    check; every server here acknowledged everything asked with a valid filter, and no
    stream broke a MUST, so neither build's rows would differ. Each server's declared
    capabilities were read with one more connection before the session.
- **The reference server** `@modelcontextprotocol/server-everything` 2.4.1, through
  `bench/everything.scenario.yml` and `--auto`, `--network none`: listening, no finding of
  these four rules, and the same findings as main (`reference-2.4.1-*.json`).

## Files

- `servers.tsv`: one row per server. `listChanged` names the lists the server declares it
  for (`none`: it declares it for none; empty: the connection for capabilities failed);
  `listening` is the session's: true when the listen for tools opened and honors
  toolsListChanged, false otherwise (on 2026-07-28 a server that declares no
  `listChanged` gets no listen, so `false`); `changes` counts the steps where the menu
  changed; then each rule's count.
  `no session`: the session didn't list tools (5 servers need the network to start, 1
  timed out on `tools/list`).
- `reference-2.4.1-scenario.json`, `reference-2.4.1-auto.json`: the reference server's sessions.

## Counts

| | stdio |
|---|---|
| servers | 55 |
| a session ran | 49 |
| declare `listChanged` (tools; 12 also prompts or resources) | 37 of 49 |
| listen opened and acknowledged everything asked | 37 |
| declare no `listChanged` | 12 |
| `session/listen-refused` | 0 |
| `session/listen-stream` | 0 |
| `session/stale-cache` | 0 |
| `session/unannounced` | 0 |

## What it doesn't show

- No server's menu changed mid-session (`changes` is 0 throughout), so `session/stale-cache`
  and the TTL cost in `session/unannounced` had nothing to fire on. They rest on the
  fixtures (`test/fixtures/listen-server.mjs`) alone. A corpus of servers that unlock tools
  would test them; this one doesn't have one.
- Every server that declares `listChanged` here acknowledged the listen as asked; the
  refused, unacknowledged and broken-stream cases rest on the fixtures too.
- Hosted servers weren't run: the plan's bench for this phase is the stdio servers and the
  reference server.
