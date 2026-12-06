# Bench run, 2026-12-06: which clients reach 2026-07-28 servers

Phase 1 of the 0.31 plan (`docs/plans/0.31-2026-12-gaps.md`): `snapshot` alone, so the
only requests are the handshakes, `tools/list`, and the era, version and method probes.
No tool was called. Run with `bench/scripts/batch-era.sh`, summarised with
`bench/scripts/era-summary.py`.

- **Hosted:** the 303 servers of the 2026-11-09 weekly panel
  (`bench/results/weekly/2026-11-09/http/servers.tsv`) that negotiated 2026-07-28, run from
  here with `--no-auth`, toolmenu `d1e535f`.
- **stdio:** the 55 servers of `bench/results/2026-11-09/servers.tsv` that negotiated
  2026-07-28, installed and run in `node:22-bookworm` containers, toolmenu `d1e535f`.
- **The 37 servers with a phase 1 finding** were run again with `5e59c7b`, whose messages
  say what came back and which checks a control `tools/list` first; their rows and
  findings are from that run. `https://subtensor.com/mcp`'s finding is from the commit after
  it, which reads a JSON-RPC error with no `id` as the answer (its message named the body
  as "no JSON-RPC answer" before; the finding is the same).
- **The reference server** `@modelcontextprotocol/server-everything` 2.4.1, installed with
  the network and run with `--network none`: no phase 1 finding, both eras, 6 tools on
  2026-07-28 only and 2 on 2025 only (`reference-2.4.1.json`).

## Files

- `servers.tsv`: one row per server: the negotiated protocol, `server.eras`, the report's
  reach line, and each phase 1 rule's count. `no menu`: snapshot didn't list tools this
  time (a login now, a server gone). An empty reach: the server negotiated 2025 this time,
  so the 2025 probe didn't run.
- `findings.jsonl`: every finding of the five rules, message and fix in full.

## Counts

| | hosted | stdio |
|---|---|---|
| servers | 303 | 55 |
| listed tools this time | 279 | 55 |
| reachable by 2025 and 2026 clients | 270 | 55 |
| 2025 not tried (negotiated 2025 this time) | 3 | 0 |
| 2025 reach unknown | 6 | 0 |
| `spec/era-coverage` | 0 | 0 |
| `menu/era-variance` | 0 | 0 |
| `spec/version-error` | 28 servers | 2 |
| `spec/unknown-method` | 23 servers | 0 |
| `spec/discover-silent` | not run (stdio only, 2025 servers) | 0 |

The 6 unknowns: 4 answered the 2025 `initialize` with a 401 while `server/discover` and
`tools/list` were served without credentials, and 2 answered `initialize` with
protocol `2026-07-28`, which the official SDK client refuses ("Server's protocol version
is not supported"). Neither is an error answer to `initialize`, so neither counts as
refused.

What came back, per finding:

| Rule | Answer | Findings |
|---|---|---|
| `spec/unknown-method` | `-32601` with HTTP 200 | 19 |
| `spec/unknown-method` | `-32601` with HTTP 400 | 4 |
| `spec/version-error` | a result to `tools/list` in 1900-01-01 (HTTP 200 over HTTP) | 16 |
| `spec/version-error` | HTTP 400, a plain-text body (most name the supported versions) | 6 |
| `spec/version-error` | `-32022` with `data.supported`, HTTP 200 | 4 |
| `spec/version-error` | another code: `-32600`, `-32602`, `-32000`, `-32002` | 4 |

What it doesn't show: `spec/discover-silent` needs a 2025 stdio server whose
`server/discover` takes the whole timeout, and this run held only 2026-07-28 servers. Every
answer above was read once; a hosted server can change between runs. Each answer shape
was checked by hand with one request (`curl`) to at least one server that gave it.
