---
title: "MCP tool menus don't hold still"
date: 2026-11-29
summary: "4 weekly runs against 2,109 hosted MCP servers, 3,174 stdio servers and the servers vendors publish. 36% of the hosted panel changed its tool menu at least once; 16% of reviewed vendor menu changes (12 of 76) would break a caller."
---

# MCP tool menus don't hold still

*State of MCP, November 2026*

MCP servers are not static interfaces. They change, sometimes every week, and each change can alter the tools an agent sees.

In November I started tracking a fixed panel of 2,109 hosted MCP servers, alongside new stdio releases on npm and the servers vendors publish themselves. Every week, toolmenu listed each server's tools, called the safe ones and checked the answers against the protocol and the official SDK client. I wanted to know how often tool menus change, how often those changes break the clients that depend on them, and where compatibility fails when it does.

Four weeks of observations are not enough to describe the whole MCP ecosystem. They are enough to start seeing patterns.

- **36%** of the 1,044 hosted servers that listed tools in every run changed their menu at least once; 74 changed it every week.
- **16%** of reviewed vendor menu changes (12 of 76) would break a caller written against the week before.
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

The 1,044 are the panel servers that listed tools in all 4 runs, out of 2,109. On 29 Nov, 760 of the others needed a login (728 OAuth, 32 another credential), 243 didn't answer, and 62 were open but missing a menu in at least one earlier run.

The changes, by kind. 608 changes in all: 222, 192 and 194 in the 3 weeks after 9 Nov.

| Kind | Changes |
|---|---|
| same tools, definitions changed | 392 |
| tools added, none removed | 173 |
| a tool removed | 43 |

The deepest cut: one server went from 1,068 tools to 24, another from 105 to 9.

More than a third of the servers in this panel changed their available tools during the month. That doesn't mean every change was breaking, or that clients couldn't cope: most changes reworded a description or adjusted a schema, and only about 1 in 14 took a tool away. It does mean that a tool menu captured once is not a reliable description of the same server a month later.

The 74 servers that changed every week are worth a closer look: 53 of them added or removed tools at least once in the month. They are being built in public, and their tool menu is effectively their changelog.

## How often do those changes break backward compatibility?

**16% of the vendor menu changes toolmenu reviewed would break a client written against the week before: 12 of 76.**

Two kinds of breakage run through the rest of this report, and their numbers shouldn't be added together. Backward compatibility is whether a client written against last week's menu still works with this week's; toolmenu review judges it for the vendors' servers. Protocol compliance is whether the official SDK client accepts what a server sends at all; it's the next section.

Each week toolmenu installs the servers vendors publish, and the images in Docker's MCP catalog, at their latest release. A menu change is counted whenever a server's menu differs from the week before, new release or not, and `toolmenu review` checks it: 76 menu changes this month. The same weeks brought 77 vendor releases and 9 new catalog images, many of which left the menu as it was.

Each row is one breaking menu change. The last column counts the incompatibilities toolmenu review found in it: a removed tool, a newly required parameter or a narrowed type each count once (43 across the 12).

| Server | Release | Incompatibilities |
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

For the servers vendors publish, toolmenu can say more than "it changed". Each week it compares the menu with the week before and asks whether a client written against the old one still works. Of the 76 menu changes it reviewed, 64 passed and 12, about 16%, did not.

The version numbers gave little warning. Six of the twelve breaking changes shipped in releases at 1.0 or later that only raised the minor or patch number, the kind of upgrade a `^` range or an unpinned `npx` pulls in without asking. In these releases, semver didn't reliably signal whether a tool menu had changed in a breaking way.

## Where does protocol compliance fail, and why?

**27 hosted servers send results the official SDK client rejects, and the count held at 26 to 28 all month. 23 of them leave out fields that 2026-07-28 requires.**

Hosted servers failing in a client, week by week: 26, 28, 28, 27. Stdio servers, a different set of packages each week: 12, 115, 103, 2.

Why the 27 hosted servers fail, in the last run. Each server is counted once, under every cause it has:

| Cause | Hosted servers |
|---|---|
| missing 2026-07-28 fields | 20 |
| missing fields + breaks its outputSchema | 3 |
| breaks its own outputSchema | 2 |
| list off the schema | 2 |

Across the month, 218 distinct packages from this publisher failed in a client, out of 231 stdio packages that failed in all. A package is checked again only after a new release, so each run is a different set of releases: the runs add up to 219 failing releases, because one package failed in two.

| Run | Its packages checked | Failing in a client | Protocol negotiated |
|---|---|---|---|
| 9 Nov | 242 | 4 | 2025-03-26 |
| 15 Nov | 114 | 114 | 2026-07-28 |
| 22 Nov | 101 | 101 | 2026-07-28 |
| 29 Nov | 99 | 0 | 2026-07-28 |

The protocol version each open server negotiated:

| Version | Servers |
|---|---|
| 2025-11-25 | 527 |
| 2026-07-28 | 312 |
| 2025-06-18 | 203 |
| 2025-03-26 | 33 |
| 2024-11-05 | 31 |

Hard failures are much rarer than change, and they cluster. Most hosted servers that the official client rejects fail the same way: they announce the newest protocol version, 2026-07-28, and then send results shaped like the version before it. The client takes the announcement at its word and refuses the answer.

These servers look partway through a migration to the new version. The stdio side shows the same failure, and how quickly it can clear. One publisher's npm packages all forward to a shared gateway. Once toolmenu started offering 2026-07-28, on 15 Nov, every one of those packages it checked failed: 114 that week and 101 the next. On 29 Nov, none of the 99 it checked did, most of them at the same version as the ones that had failed, and a rerun of one earlier failure now passes too. The gateway had started sending the missing fields; no package needed a new release.

## What this means for people building on MCP

### What a refreshed menu could change

565 of the 608 menu changes (92.9%) kept the existing tools available. That doesn't make them harmless: a tool can stay on the menu while its definition changes in a breaking way, with a parameter newly required or a type narrowed. These changes are potentially manageable by a client that refreshes its menu and gives the model the updated definitions. The remaining 43 removed a tool. This is a measure of what a refreshed menu could expose to a model, not of how successfully a model would adapt: this report measures interface change, and model adaptation would take a separate experiment.

The 27 hosted servers the official SDK client rejects are a separate category, a failure of protocol compliance. The client refuses their results before a model can respond, so model capability isn't the variable there; 23 of them are the 2026-07-28 failures.

The common thread is that an MCP server's tool menu behaves like a live API, not a fixed manifest. Client tooling doesn't always account for that churn.

- **If you build an MCP client**: in this panel, 36% of servers changed their menu during the month, and 41 removed at least one tool. If your client caches tool definitions, make sure it can refresh them and handle a tool that has gone. Of the hosted servers the official SDK client rejected, 23 of 27 claimed 2026-07-28 without sending its fields, so a strict client will meet them.
- **If you maintain an MCP server**: six of this month's twelve breaking vendor changes came in minor or patch releases of servers already at 1.0 or later. Removing a tool, adding a required parameter or narrowing a type breaks someone's agent, and a major version, or at least a changelog line, is what lets them see it coming. If you announce 2026-07-28, send its fields.
- **If you depend on MCP tools in production**, keep the menu you tested against and compare it before upgrading. In this sample, 12 of 76 reviewed vendor menu changes would have broken a caller written against the previous version, and six of those came in minor or patch releases of servers already at 1.0 or later. Pin the server version where you can.

### Menus are also large

Half the 1,106 open servers spend under 1,330 tokens on their tool definitions; 89 spend over 10,000 before the conversation starts, and 15 list more than 128 tools, VS Code's limit for a chat request. The largest lists 755 tools.

The same panel runs again in December. Two questions I most want answered. First, whether the 2026-07-28 failures shrink as servers finish migrating, or whether announcing a version before implementing it becomes the norm. Second, one this panel can't answer on its own: when a client does refresh the menu, how much of that change does a model actually absorb? That needs a different experiment, and the before-and-after menus from these runs are a starting point for it.

## Read the numbers with this in mind

- **A panel, not a census.** The hosted panel is the same 2,109 servers every week: vendor endpoints plus a fixed random sample of the MCP registry. The patterns describe that panel, which is a sample of MCP, not all of it.
- **What an anonymous client sees.** Tool menus are measured on servers that answer without a login. The 728 behind OAuth only have their auth discovery checked, so their menus aren't in these numbers.
- **4 weeks, and a moving instrument.** Each week ran the newest toolmenu (0.28.0 to 0.30.2), and rules change between releases. A failure that appears or goes away can be toolmenu's doing; the ones discussed here were checked against the raw output.

### How the runs work

- Hosted servers get read-only calls only, a few per server.
- Stdio and vendor servers have every tool called once, in containers with no network and dummy credentials. Tools that need a real account answer with an error, and those errors aren't counted against the server.
- Stdio servers are the registry's npm servers with a new release that week, up to 1,000 a week: 3,174 packages listed tools this month, in 3,214 releases.
- "Fails in a client" means the official MCP SDK client rejects what the server sends: a tool list off the schema, two tools with one name, a call result without resultType, or a result that breaks the tool's own outputSchema.
- "Breaking" is toolmenu review's verdict on a menu against the week before: a tool removed, a parameter newly required, a type narrowed. It doesn't make the release bad.
- Token counts are estimates. A server restarting or timing out that week is in the data, but none is named.

## The data

Every week's run, with menus, findings and a CHANGES.md against the week before, is on the [bench/weekly branch](https://github.com/niksa90/toolmenu/tree/bench/weekly/bench/results/weekly) of the toolmenu repository. To check a server yourself: `npx toolmenu snapshot <url>`, or `npx toolmenu snapshot -- <command>` for a local one.
