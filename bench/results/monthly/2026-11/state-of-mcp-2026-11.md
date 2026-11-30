---
title: "State of MCP: November 2026"
date: 2026-11-29
summary: "4 weekly runs of toolmenu against 2,109 hosted MCP servers, 3,214 stdio servers from npm and the servers vendors publish themselves. 36% of hosted menus changed at least once; 27 hosted servers send results the official SDK client rejects."
---

# State of MCP: November 2026

**36% of hosted MCP servers changed their tool list in November.**

4 weekly runs of toolmenu against 2,109 hosted MCP servers, 3,214 stdio servers from npm and the servers vendors publish themselves. 36% of hosted menus changed at least once; 27 hosted servers send results the official SDK client rejects.

## The month in numbers

- **2,109** hosted servers checked every week. On 29 Nov, 1,106 were open, 728 asked for OAuth, 32 for another credential and 243 didn't answer.
- **36%** of the hosted menus that were up in every run (377 of 1,044) changed at least once. 74 changed every week.
- **27** hosted servers send results the official MCP SDK client rejects. Week by week the count held at 26 to 28.
- **12** menu changes rated breaking by `toolmenu review`, across 77 vendor releases and 9 new Docker catalog images.
- **232** of 3,214 stdio servers from npm failed in a client at some point in the month.

## What stood out

- **One gateway, 219 packages.** 219 of the stdio servers that failed in a client this month were one publisher's npm packages, all forwarding to a shared gateway that left `ttlMs` and `cacheScope` out of its 2026-07-28 lists. In the last week the gateway started sending them, and the packages checked since then pass at the same version, with no new release. A rerun of one earlier failure with the newest toolmenu confirmed the fix was the gateway's.
- **Version numbers undersell the breaks.** Six of the releases rated breaking were at 1.0 or later and still only raised the minor or patch number, which semver says shouldn't break callers. `firecrawl-mcp` and `grafana/mcp-grafana` shipped breaking menu changes twice in the month.
- **The newest protocol is where clients trip.** Every week, the commonest reason a hosted server failed in the official SDK client was announcing 2026-07-28 and then leaving out the fields it requires: `resultType` on results, `ttlMs` and `cacheScope` on lists.

## Menus that don't sit still

An agent's client lists a server's tools and puts them in the prompt. When the menu changes, prompt caches miss and an agent may call a tool that's gone. Of the 1,044 hosted servers that listed tools in every run, this many changed in how many of the 3 week-to-week steps:

| Weeks with a change | Servers |
|---|---|
| 0 of 3 | 667 |
| 1 of 3 | 220 |
| 2 of 3 | 83 |
| 3 of 3 | 74 |

The deepest cuts: one server went from 1,068 tools to 24 and one server went from 105 tools to 9.

## Menu size

Across the 1,106 open servers on 29 Nov:

| | Tools | Tokens (estimate) |
|---|---|---|
| Median | 7 | ~1,330 |
| 90th percentile | 28 | ~8,167 |
| Largest | 755 | ~885,638 |

89 servers spend more than 10,000 tokens on their menu before the conversation starts, and 15 list more than 128 tools, VS Code's limit for a chat request.

## Protocol versions

| Version | Servers |
|---|---|
| 2025-11-25 | 527 |
| 2026-07-28 | 312 |
| 2025-06-18 | 203 |
| 2025-03-26 | 33 |
| 2024-11-05 | 31 |

## What breaks clients

A server fails in a client when the official SDK client rejects what it sends: a tool list off the schema, two tools with one name, a call result without `resultType`, or a result that breaks the tool's own `outputSchema`.

Hosted servers failing in a client, week by week: 26, 28, 28, 27. On 29 Nov, by cause:

| Cause | Servers |
|---|---|
| missing 2026-07-28 fields | 23 |
| breaks its own outputSchema | 5 |
| list off the schema | 2 |

## Vendor releases

Each week toolmenu installs the servers vendors publish at their latest release, and `toolmenu review` says whether a client written against last week's menu still works. This month: 77 vendor releases and 9 new Docker catalog images, 76 menu changes, 12 rated breaking.

| Server | Release | Breaking changes |
|---|---|---|
| `firecrawl-mcp` | 3.40.0 | 11 |
| `grafana/mcp-grafana` | image of 15 Nov | 11 |
| `@azure-devops/mcp` | 2.11.1 | 6 |
| `firecrawl-mcp` | 3.41.0 | 4 |
| `grafana/mcp-grafana` | image of 29 Nov | 3 |
| `@sentry/mcp-server` | 0.50.0 | 2 |
| `@apify/actors-mcp-server` | 0.21.10 | 1 |
| `@browserstack/mcp-server` | 2.8.1 | 1 (removed `accessibilityExpert`) |
| `chrome-devtools-mcp` | 1.14.0 | 1 |
| `jpicklyk/task-orchestrator` | image of 15 Nov | 1 |
| `mcp-atlassian` | 0.24.7 | 1 |
| `resend-mcp` | 2.29.0 | 1 |

"Breaking" means a caller written against the old menu may now fail: a tool removed, a parameter newly required, a type narrowed. It doesn't mean the release is bad.

## What this doesn't show

- **Which servers.** The hosted panel is the same 2,109 every week: vendor endpoints plus a fixed random sample of the MCP registry. Stdio servers are the registry's npm servers with a new release that week, up to 1,000. Neither is all of MCP.
- **Servers behind a login.** OAuth servers get their auth discovery checked, not their tools. Hosted servers only get read-only calls, a few per server.
- **Real credentials.** Stdio and vendor servers have their tools called in containers with no network and dummy credentials. Tools that need a real account answer with an error, and those errors aren't counted against the server.
- **One fixed toolmenu.** Each week ran the newest toolmenu (0.28.0 to 0.30.2), and rules change between releases. A finding that appears or goes away can be toolmenu's doing, not the server's.
- **Temporary failures.** A server restarting or timing out that week is in the data, but none is named here.

## The data

Every week's run, with menus, findings and a `CHANGES.md` against the week before, is on the [`bench/weekly` branch](https://github.com/niksa90/toolmenu/tree/bench/weekly/bench/results/weekly) of the toolmenu repository. To run the same checks on a server: `npx toolmenu snapshot <url>`, or `npx toolmenu snapshot -- <command>` for a local one.
