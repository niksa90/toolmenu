<p align="center">
  <img src="https://raw.githubusercontent.com/niksa90/toolmenu/main/docs/logo.svg" width="120" height="120" alt="toolmenu logo: a plug with a list of tools, one checked">
</p>

<h1 align="center">toolmenu</h1>

<p align="center">
  <b>Tests your MCP server the way agents and clients meet it: the menu they read, the calls they make, the results and sign-in they get back, and every release after.</b>
</p>

<p align="center">

[![npm](https://img.shields.io/npm/v/toolmenu)](https://www.npmjs.com/package/toolmenu)
 [![ci](https://github.com/niksa90/toolmenu/actions/workflows/ci.yml/badge.svg)](https://github.com/niksa90/toolmenu/actions/workflows/ci.yml)
 [![license: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/niksa90/toolmenu/blob/main/LICENSE)
 [![MCP: 2026-07-28 and 2025](https://img.shields.io/badge/MCP-2026--07--28%20%C2%B7%202025-6E56CF)](https://modelcontextprotocol.io)
 [![toolmenu](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fniksa90%2Ftoolmenu%2Fmain%2Fdocs%2Ftoolmenu-badge.json)](https://github.com/niksa90/toolmenu)
[![toolmenu MCP server on Glama](https://glama.ai/mcp/servers/niksa90/toolmenu/badges/score.svg)](https://glama.ai/mcp/servers/niksa90/toolmenu)
[![toolmenu MCP on mcprush](https://mcprush.com/badge/toolmenu-mcp/score.svg)](https://mcprush.com/to/toolmenu-mcp?ref=badge)
[![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/niksa90/toolmenu)

</p>

<!-- bench:card -->
<p align="center">
  <a href="https://github.com/niksa90/toolmenu/blob/main/bench/results/weekly/latest.json">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/niksa90/toolmenu/main/docs/bench-card-dark.svg">
      <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/niksa90/toolmenu/main/docs/bench-card-light.svg">
      <img src="https://raw.githubusercontent.com/niksa90/toolmenu/main/docs/bench-card-light.svg" width="900" alt="toolmenu's weekly bench, run on 2026-12-27: 26 of 2,109 hosted servers fail in an MCP client, 185 hosted menus changed since the week before, and 2 of 18 new vendor releases broke callers. 3,261 servers checked in all.">
    </picture>
  </a>
</p>

Every week toolmenu checks every server in these panels; numbers above are from the latest run.

<!-- bench:this-week -->
> [!NOTE]
> **This week** (run of 2026-12-27, from [CHANGES.md](https://github.com/niksa90/toolmenu/blob/bench/weekly/bench/results/weekly/2026-12-27/CHANGES.md)):
>
> - **firecrawl-mcp 3.47.0** removed 2 tools: `firecrawl_agent`, `firecrawl_agent_status`. toolmenu review: breaks callers.
> - **mcp-server-qdrant 0.9.0** kept its tools and changed their definitions. toolmenu review: breaks callers.
> - **@browserstack/mcp-server 2.12.0** added 1 tool: `testFailureAnalysisAIAgent`. toolmenu review: safe.
<!-- /bench:this-week -->

An MCP server can pass its own tests and still fail in the client: the SDK rejects its
tool list, a date in a default means no cached prompt ever matches, a patch release
makes a parameter required. toolmenu does what a client does and checks each step
against the spec, the tool's schemas and each client's documented limits. No LLM, so
the same server gives the same findings.

```sh
npx toolmenu snapshot -- node dist/server.js      # or: npx toolmenu snapshot https://example.com/mcp
npx toolmenu init -- node dist/server.js          # CI: a baseline, a workflow, a comment on every PR
```

Needs Node 22 or later. Your server can be in any language: toolmenu starts it (stdio)
or connects to it (HTTP).

**Contents:** [For agents](#for-agents) · [What it catches](#what-it-catches) ·
[A finding](#what-a-finding-looks-like) · [In CI](#in-ci-one-pr-comment) ·
[Tested on real servers](#tested-on-real-servers) · [What it can't catch](#what-it-cant-catch) ·
[Docs](#docs)

## For agents

Install with `npm i -D toolmenu` or run `npx toolmenu` (Node 22+). The same facts, for
a model: [`llms.txt`](https://github.com/niksa90/toolmenu/blob/main/llms.txt). Working on this repository: [`AGENTS.md`](https://github.com/niksa90/toolmenu/blob/main/AGENTS.md).

| Command | What it does |
|---|---|
| `snapshot` | Lists the menu and checks it; `--out menu.json` saves it ([docs](https://github.com/niksa90/toolmenu/blob/main/docs/snapshot.md)) |
| `session` | Calls tools (read-only unless allowed) and checks every result and the menu after each step ([docs](https://github.com/niksa90/toolmenu/blob/main/docs/session.md)) |
| `diff` / `review` | Breaking changes, token change and semver bump; one verdict on replacing the baseline ([docs](https://github.com/niksa90/toolmenu/blob/main/docs/diff.md)) |
| `auth check` | Walks OAuth discovery as a strict client does, without logging in ([docs](https://github.com/niksa90/toolmenu/blob/main/docs/usage.md#http-servers-and-oauth)) |
| `scan`, `history`, `init` | Every server in a client config; a package's releases; the CI setup ([docs](https://github.com/niksa90/toolmenu/blob/main/docs/usage.md)) |
| `mcp` | toolmenu as an MCP server and Claude Code plugin, for the agent building yours ([docs](https://github.com/niksa90/toolmenu/blob/main/docs/usage.md#for-the-agent-building-your-server-mcp)) |

- **Output:** `--json` on every command, kept stable ([SPEC](https://github.com/niksa90/toolmenu/blob/main/docs/SPEC.md)); `--format github|markdown|sarif|junit` and `--html <file>` for CI ([ci.md](https://github.com/niksa90/toolmenu/blob/main/docs/ci.md)). No JSON Schema for it is published yet.
- **Exit codes:** `0` clean · `1` findings at or above `--fail-on` (default `error`) · `2` couldn't connect, or bad usage.
- **A rule:** `toolmenu explain <rule-id>`, or [RULES.md](https://github.com/niksa90/toolmenu/blob/main/docs/RULES.md).

## What it catches

Each row is something a run on real servers found
([docs/FINDINGS.md](https://github.com/niksa90/toolmenu/blob/main/docs/FINDINGS.md) has the versions and how to reproduce each).

| | What goes wrong | Seen on |
|---|---|---|
| **Lists and results a client rejects** | The official SDK client validates `tools/list` and every result. One bad schema and it drops the whole list; an answer that breaks the tool's own `outputSchema` becomes an error | 12 of 1,089 registry servers: 8 lose every tool, 4 lose answers |
| **A menu that never matches twice** | A default built from the clock, an order from a hash set, a container ID in a description. Every listing or every restart is a new menu, so cached prompts miss | PayPal (`list_transactions` dates), mcp-atlassian, Desktop Commander |
| **A menu that changes mid-conversation** | Most clients put tools first in the prompt, so a tool added by an "unlock" call means the conversation after it is processed again ([MCP's client guidance](https://modelcontextprotocol.io/docs/2026-07-28/develop/clients/client-best-practices) says so too). 2026-07-28 rules per-connection menus out | One unlock re-processed 40–57K cached tokens in the author's own logs |
| **Releases that break callers** | Removed tools, new required parameters, narrowed types, a tool that became destructive, with the version bump the change needs | The official filesystem server made `move_file` destructive in a calendar release; Exa removed tools in patch releases |
| **Sign-in a strict client can't finish** | OAuth discovery that differs from the RFCs: a `resource` that isn't the server's URL, metadata that isn't there, PKCE not advertised | 12 of 79 vendor endpoints that answer 401 name a parent or slash-variant `resource` |
| **Tools one client can't use** | More tools than the client sends, names its API refuses or rewrites, descriptions cut before the instruction that matters | 6 servers in Docker's catalog list more than VS Code's 128 a request |
| **Tokens spent on nothing** | Unused `$defs`, the same schema block repeated across tools, growth per release | Notion's server: the same 9 unused `$defs` in all 24 tools, 72% of its menu |

Heuristics for what agents misread (a parameter called just `id`, writes with no
annotations) are marked as guesses and are never errors.
[docs/reading-findings.md](https://github.com/niksa90/toolmenu/blob/main/docs/reading-findings.md) says what each rule family rests on.

## What a finding looks like

A server whose `unlock_toolset` tool adds two tools mid-conversation, run with `toolmenu session`:

```
step 3: call unlock_toolset {"toolset":"audits"} · answered · menu changed · +2 tools · list_changed received
  ERROR  session/mid-insert
         +2 tools inserted at position 1 (list_team_audits, get_team_audit). Invalidates the cached prompt:
         the tool list and the conversation after it are processed again.
         → Next: Add new tools at the end of the list, not in the middle; better, list them from the start.
```

Every finding has a level, a rule id, where it happened, what toolmenu saw and a
`→ Next:` step ([reading a finding](https://github.com/niksa90/toolmenu/blob/main/docs/reading-findings.md)).

## In CI: one PR comment

`npx toolmenu init -- <your server command>` snapshots the server into `menu.json` (the
baseline) and writes this workflow (Node, Python, Go or Rust). Commit both.

```yaml
# .github/workflows/toolmenu.yml
on: pull_request
permissions:
  contents: read
  pull-requests: write
jobs:
  toolmenu:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: 22 }
      - run: npm ci && npm run build
      - uses: niksa90/toolmenu@v0.35.0
        with:
          command: node dist/server.js
          baseline: menu.json          # your committed snapshot
          scenario: scenario.yml       # optional: run a session too
```

Each pull request gets one comment, updated on every push: a verdict, the breaking
changes, the token change and the bump it needs.

<p align="center">
  <img src="https://raw.githubusercontent.com/niksa90/toolmenu/main/docs/review-comment.png" width="760" alt="toolmenu's review of two real releases of the official filesystem server, as markdown: don't accept as is, 1 breaking change (move_file is now destructive) and 1 warning (read_media_file can return a new kind of content), suggested bump major, +24 tokens">
</p>

Inputs, auth and forks: [github-action.md](https://github.com/niksa90/toolmenu/blob/main/docs/github-action.md). SARIF, JUnit, HTML
and the badge: [ci.md](https://github.com/niksa90/toolmenu/blob/main/docs/ci.md).

## Tested on real servers

Rules run against public MCP servers before they ship, and a rule that changes a finding
on one says why in the [changelog](https://github.com/niksa90/toolmenu/blob/main/CHANGELOG.md). The card at the top is the latest
weekly run ([`weekly.sh`](https://github.com/niksa90/toolmenu/blob/main/bench/scripts/weekly.sh)), read from its files;
[latest.json](https://github.com/niksa90/toolmenu/blob/main/bench/results/weekly/latest.json) defines each number.

<details>
<summary>The panels, the method, and what the numbers don't show</summary>

The baseline run, 2026-11-09:

| Panel | Servers | What ran |
|---|---|---|
| Registry stdio servers (npm), pinned versions | 1,089 | `snapshot`, `session --auto`, and a pass that calls every tool in a container with no network and no credentials: 15,550 of 16,518 tools called |
| Docker's MCP catalog, at the digests it pins | 237 | The same: 4,117 of 4,237 tools called (41 servers didn't list tools) |
| Servers vendors publish to run locally (GitHub, AWS Labs, Microsoft, PayPal, Stripe, Notion, HashiCorp, Grafana…) | 98 | The same, with dummy credentials: 2,213 of 2,292 tools called (20 didn't list tools) |
| Hosted servers: 109 vendor endpoints and a seeded 2,000 from the registry | 2,109 | `snapshot`, a read-only `session --auto` of at most 10 calls, `auth check` on each that answers 401 (79 of the vendors' 109; 29 list tools without a login, 1 didn't answer) |

Since then the hosted panel runs in full each week, stdio servers with a new release
are rechecked, and vendors' servers and Docker's catalog run at their latest releases.

Most servers pass most checks: about 1 in 90 registry stdio servers fails in the
official SDK client. The sealed pass shows whether a tool crashes, hangs or breaks its
own schema with made-up input, not whether it does its job. The reference server,
`@modelcontextprotocol/server-everything`, gets no false finding; the test suite fails
if it does. What the runs found, including toolmenu's own mistakes:
[FINDINGS.md](https://github.com/niksa90/toolmenu/blob/main/docs/FINDINGS.md). Corpora and datasets: [bench/](https://github.com/niksa90/toolmenu/blob/main/bench/README.md).

<!-- bench:trend -->
```mermaid
xychart-beta
    title "Hosted servers that fail in an MCP client, by weekly run"
    x-axis ["11-09", "11-15", "11-22", "11-29", "12-06", "12-13", "12-20", "12-27"]
    y-axis "servers" 0 --> 32
    line [26, 28, 28, 27, 26, 24, 26, 26]
```
<!-- /bench:trend -->

</details>

## What it can't catch

toolmenu sees what the server sends, not:

- **whether the agent picks the right tool**: that takes evals with a model;
- **what the client does with the menu**: merging, sorting and cutting happen client-side;
- **a feature with no tools**, or **whether a tool does its job** beyond its declared schema;
- **security**: it isn't a scanner or a full conformance suite.

Token counts are `o200k_base` estimates of each tool's name, description and input schema.

## Docs

- [snapshot](https://github.com/niksa90/toolmenu/blob/main/docs/snapshot.md), [session](https://github.com/niksa90/toolmenu/blob/main/docs/session.md), [diff, review, history](https://github.com/niksa90/toolmenu/blob/main/docs/diff.md), [clients](https://github.com/niksa90/toolmenu/blob/main/docs/clients.md), [usage](https://github.com/niksa90/toolmenu/blob/main/docs/usage.md)
- [the GitHub Action](https://github.com/niksa90/toolmenu/blob/main/docs/github-action.md) and [other CI output](https://github.com/niksa90/toolmenu/blob/main/docs/ci.md)
- [Reading a finding](https://github.com/niksa90/toolmenu/blob/main/docs/reading-findings.md), [RULES](https://github.com/niksa90/toolmenu/blob/main/docs/RULES.md), [PROTOCOLS](https://github.com/niksa90/toolmenu/blob/main/docs/PROTOCOLS.md), [FINDINGS](https://github.com/niksa90/toolmenu/blob/main/docs/FINDINGS.md), [SPEC](https://github.com/niksa90/toolmenu/blob/main/docs/SPEC.md), [CHANGELOG](https://github.com/niksa90/toolmenu/blob/main/CHANGELOG.md)

## Articles

- [How AI clients find MCP tools](https://niksa.me/how-ai-clients-find-mcp-tools)
- [The same MCP tool ranks 23rd in one simulation and 7th in another](https://niksa.me/same-mcp-tool-23rd-and-7th)
- [Making MCP tools findable across AI clients](https://niksa.me/making-mcp-tools-findable)
- [I built 100+ tools for one MCP server. Here's what actually broke.](https://niksa.me/agent-tools-design-lessons)
- [Why toolmenu exists, and where it was wrong](https://niksa.me/toolmenu)

## License

MIT, by [Nikša Perović](https://niksa.me). Found a false positive, or a failure toolmenu
should catch? [Open an issue](https://github.com/niksa90/toolmenu/issues) with the menu
(a `menu.json` is enough) and what you expected.
