---
title: "MCP tool menus don't hold still"
date: 2026-11-29
summary: "4 weekly runs against 2,109 hosted MCP servers, 3,214 stdio servers and the servers vendors publish. 36% of the hosted panel changed its tool menu at least once; 12 of 76 reviewed vendor menu changes would break a caller."
---

# MCP tool menus don't hold still

*State of MCP, November 2026*

MCP servers are not static interfaces. They change, sometimes every week, and each change can alter the tools an agent sees.

In November I started tracking a fixed panel of 2,109 hosted MCP servers, alongside new stdio releases on npm and the servers vendors publish themselves. Every week, toolmenu listed each server's tools, called the safe ones and checked the answers against the protocol and the official SDK client. I wanted to know how often tool menus change, how often those changes break the clients that depend on them, and where compatibility fails when it does.

Four weeks of observations are not enough to describe the whole MCP ecosystem. They are enough to start seeing patterns.

- **36%** of the 1,044 hosted servers that listed tools in every run changed their menu at least once; 74 changed it every week.
- **12 of 76** vendor menu changes would break a caller written against the week before.
- **27** hosted servers send results the official SDK client rejects.

## How much do MCP tool menus change?

**36% of the panel changed its menu at least once over 4 weekly runs. Most changes reworded what was there; about 1 in 14 removed a tool.**

Of the 1,044 hosted servers that listed tools in every run from 9 Nov to 29 Nov, by how many of the 3 week-to-week steps changed the menu:

| Steps with a change | Servers |
|---|---|
| 0 of 3 | 667 |
| 1 of 3 | 220 |
| 2 of 3 | 83 |
| 3 of 3 | 74 |

The 608 changes, by kind:

| Kind | Changes |
|---|---|
| same tools, definitions changed | 392 |
| tools added, none removed | 173 |
| a tool removed | 43 |

The deepest cut: one server went from 1,068 tools to 24, another from 105 to 9.

More than a third of the servers in this panel changed their available tools during the month. That doesn't mean every change was breaking, or that clients couldn't cope: most changes reworded a description or adjusted a schema, and only about 1 in 14 took a tool away. It does mean that a tool menu captured once is not a reliable description of the same server a month later.

The servers that changed every week aren't mostly noise, either. 53 of the 74 added or removed tools at least once. They are being built in public, and their tool menu is effectively their changelog.

## How often do those changes break callers?

**Of 76 vendor menu changes reviewed against the week before, 12 would break a client written against the old menu.**

Each week toolmenu installs the servers vendors publish at their latest release (77 releases and 9 new Docker catalog images this month), and `toolmenu review` compares the menu with the week before.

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

On the hosted panel, where there's no release to review, 41 servers removed at least one tool during the month.

For the servers vendors publish, toolmenu can say more than "it changed": it compares each week's menu with the week before and asks whether a client written against the old one still works. Most changes passed. About 1 in 6 did not.

What stands out is how little warning the version numbers gave. Six of the twelve breaking changes shipped in releases at 1.0 or later that only raised the minor or patch number, the kind of upgrade a `^` range or an unpinned `npx` pulls in without asking. For MCP tool menus, semver isn't yet a reliable signal of what will break.

## Where does compatibility fail, and why?

**27 hosted servers send results the official SDK client rejects, and the count held at 26 to 28 all month. 23 of them fail for the same reason: missing 2026-07-28 fields.**

Hosted servers failing in a client, week by week: 26, 28, 28, 27. Stdio servers: 12, 115, 103, 2.

| Cause, last run | Hosted servers |
|---|---|
| missing 2026-07-28 fields | 23 |
| breaks its own outputSchema | 5 |
| list off the schema | 2 |

The protocol version each open server negotiated:

| Version | Servers |
|---|---|
| 2025-11-25 | 527 |
| 2026-07-28 | 312 |
| 2025-06-18 | 203 |
| 2025-03-26 | 33 |
| 2024-11-05 | 31 |

Hard failures are much rarer than change, and they cluster. Most hosted servers that the official client rejects fail the same way: they announce the newest protocol version, 2026-07-28, and then send results shaped like the version before it. The client takes the announcement at its word and refuses the answer.

That looks like a migration problem rather than a design one, and the stdio side shows how quickly it can clear. 219 npm packages from one publisher, all forwarding to a shared gateway, went from failing to passing in a single week when the gateway started sending the missing fields. Not one of the packages needed a new release.

## What this means for people building on MCP

The common thread is that an MCP server's tool menu behaves like a live API, not a fixed manifest, and most of the ecosystem doesn't yet treat it that way.

- **If you build an MCP client**, assume the tool list can change between sessions. List tools again when you reconnect, cope with a tool disappearing, and don't let a cached menu outlive the session that fetched it. And expect servers that claim the newest protocol version without meeting it.
- **If you maintain an MCP server**, your tool menu is a public interface whether you version it or not. Removing a tool, adding a required parameter or narrowing a type breaks someone's agent; a major version, or at least a changelog line, is what lets them upgrade safely. If you announce 2026-07-28, send its fields.
- **If you depend on MCP tools in production**, pin the server version where you can, keep a copy of the menu you tested against, and compare before you upgrade. A changed menu isn't necessarily a broken one, but you want to find out before your agent does.

### Menus are also large

Half the 1,106 open servers spend under 1,330 tokens on their tool definitions; 89 spend over 10,000 before the conversation starts, and 15 list more than 128 tools, VS Code's limit for a chat request. The largest lists 755 tools.

The same panel runs again in December. The question I most want answered is whether the 2026-07-28 failures shrink as servers finish migrating, or whether announcing a version before implementing it becomes the norm.

## Read the numbers with this in mind

- **A panel, not a census.** The hosted panel is the same 2,109 servers every week: vendor endpoints plus a fixed random sample of the MCP registry. The patterns describe that panel, which is a sample of MCP, not all of it.
- **What an anonymous client sees.** Tool menus are measured on servers that answer without a login. The 728 behind OAuth only have their auth discovery checked, so their menus aren't in these numbers.
- **4 weeks, and a moving instrument.** Each week ran the newest toolmenu (0.28.0 to 0.30.2), and rules change between releases. A failure that appears or goes away can be toolmenu's doing; the ones discussed here were checked against the raw output.

### How the runs work

- Hosted servers get read-only calls only, a few per server.
- Stdio and vendor servers have every tool called once, in containers with no network and dummy credentials. Tools that need a real account answer with an error, and those errors aren't counted against the server.
- Stdio servers are the registry's npm servers with a new release that week, up to 1,000 a week: 3,214 this month.
- "Fails in a client" means the official MCP SDK client rejects what the server sends: a tool list off the schema, two tools with one name, a call result without resultType, or a result that breaks the tool's own outputSchema.
- "Breaking" is toolmenu review's verdict on a menu against the week before: a tool removed, a parameter newly required, a type narrowed. It doesn't make the release bad.
- Token counts are estimates. A server restarting or timing out that week is in the data, but none is named.

## The data

Every week's run, with menus, findings and a CHANGES.md against the week before, is on the [bench/weekly branch](https://github.com/niksa90/toolmenu/tree/bench/weekly/bench/results/weekly) of the toolmenu repository. To check a server yourself: `npx toolmenu snapshot <url>`, or `npx toolmenu snapshot -- <command>` for a local one.
