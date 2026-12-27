---
title: "Half-finished migrations stay half-finished"
date: 2026-12-27
summary: "4 weekly runs against 2,109 hosted MCP servers, 1,813 stdio servers and the servers vendors publish. 38% of the hosted panel changed its tool menu at least once; 16% of reviewed vendor menu changes (17 of 105) would break a caller."
---

# Half-finished migrations stay half-finished

*State of MCP, December 2026*

In November I asked whether servers that announce the newest MCP version without implementing it would finish the job. A month later, most of them haven't.

December is the second month of the same exercise: a fixed panel of 2,109 hosted MCP servers, new stdio releases on npm, and the servers vendors publish themselves. Every week, toolmenu listed each server's tools, called the safe ones on hosted servers and all of them in sealed containers, and checked the answers against the protocol and the official SDK client.

The rates look much like November's. What a second month adds is who is behind them: whether the same servers keep changing, and whether the same ones keep failing.

- **38%** of the 1,025 hosted servers that listed tools in every run changed their menu at least once; 48 changed it every week.
- **16%** of reviewed vendor menu changes (17 of 105) would break a caller written against the week before.
- **26** hosted servers send results the official SDK client rejects.

## How much do MCP tool menus change?

**38% of the panel changed its menu at least once over 4 weekly runs. Most changes reworded what was there; about 1 in 16 removed a tool.**

Of the 1,025 hosted servers that listed tools in every run from 29 Nov to 27 Dec, by how many of the 4 week-to-week steps changed the menu:

| Steps with a change | Servers |
|---|---|
| 0 of 4 | 635 |
| 1 of 4 | 186 |
| 2 of 4 | 111 |
| 3 of 4 | 45 |
| 4 of 4 | 48 |

The 1,025 are the panel servers that listed tools in all 5 runs, out of 2,109. On 27 Dec, 752 of the others needed a login (724 OAuth, 28 another credential), 300 didn't answer, and 32 were open but missing a menu in at least one earlier run.

The changes, by kind. 735 changes in all: 200, 169, 178 and 188 in the 4 weeks after 29 Nov.

| Kind | Changes |
|---|---|
| same tools, definitions changed | 499 |
| tools added, none removed | 189 |
| a tool removed | 47 |

The deepest cut: one server went from 305 tools to 14, another from 157 to 10.

The same figures, by part of the panel. Vendor endpoints are the panel's first 109 rows, the vendors' own; the long tail is the other 2,000 servers, a fixed random sample of the registry.

| | Vendor endpoints | Long tail | All |
|---|---|---|---|
| Listed tools in every run | 29 | 996 | 1,025 |
| Changed their menu at least once | 16 (55%) | 374 (38%) | 390 (38%) |
| Changed it every week | 0 | 48 | 48 |
| Changes: same tools, definitions changed | 25 | 474 | 499 |
| Changes: tools added, none removed | 0 | 189 | 189 |
| Changes: a tool removed | 1 | 46 | 47 |

The 38% isn't a rise on November's 36%: this window has four week-to-week steps and November's had three, so there was one more chance to change. The mix is close to last month's too. Most changes left the list of tools alone, and about 1 in 16 took a tool away.

Taken over both months, the picture is broader. Of the 971 servers that listed tools in all eight runs since 9 Nov, 493, just over half, changed their menu at least once. Constant change is rarer: 48 servers changed at every step in December, and 27 of those added or removed a tool along the way.

The panel is also shrinking. 1,106 servers listed their tools without a login on 29 Nov, and 1,057 did on 27 Dec. Of the 1,106, 70 no longer answered the bench in the last run and three now ask for a login; 24 others opened up. None of the percentages above count a server that disappears.

## How often do those changes break backward compatibility?

**16% of the vendor menu changes toolmenu reviewed would break a client written against the week before: 17 of 105.**

Two kinds of breakage run through the rest of this report, and their numbers shouldn't be added together. Backward compatibility is whether a client written against last week's menu still works with this week's; toolmenu review judges it for the vendors' servers. Protocol compliance is whether the official SDK client accepts what a server sends at all; it's the next section.

Each week toolmenu installs the servers vendors publish, and the images in Docker's MCP catalog, at their latest release. A menu change is counted whenever a server's menu differs from the week before, new release or not, and `toolmenu review` checks it: 105 menu changes this month. The same weeks brought 85 vendor releases and 12 new catalog images, many of which left the menu as it was.

Each row is one breaking menu change. The last column counts the incompatibilities toolmenu review found in it: a removed tool, a newly required parameter or a narrowed type each count once (29 across the 17).

| Server | Release | Incompatibilities |
|---|---|---|
| `@heroku/mcp-server` | 1.3.0 | 6 |
| `firecrawl-mcp` | 3.43.1 | 5 |
| `firebase-tools` | 16.0.1 | 2 |
| `firecrawl-mcp` | 3.46.0 | 2 |
| `grafana/mcp-grafana` | image of 20 Dec | 2 |
| `@apify/actors-mcp-server` | 0.25.1 | 1 (removed `report-problem`) |
| `@azure/mcp` | 3.0.1 | 1 |
| `@browserstack/mcp-server` | 2.9.1 | 1 (removed `createTestCasesFromFile, uploadProductRequirementFile`) |
| `@mailgun/mcp-server` | 2.4.0 | 1 |
| `@mastra/mcp-docs-server` | 1.4.1 | 1 |
| `@sentry/mcp-server` | 4.9.0 | 1 |
| `azure-sdk/azure-mcp` | image of 6 Dec | 1 |
| `chrome-devtools-mcp` | 1.17.0 | 1 |
| `firecrawl-mcp` | 3.47.0 | 1 (removed `firecrawl_agent, firecrawl_agent_status`) |
| `grafana/mcp-grafana` | image of 13 Dec | 1 |
| `jpicklyk/task-orchestrator` | image of 20 Dec | 1 |
| `mcp-server-qdrant` | 0.9.0 | 1 |

On the hosted panel, where there's no release to review, 44 servers removed at least one tool during the month.

The share is the same as November's, on more changes: 17 of 105, against 12 of 76.

Version numbers still gave little warning. Nine of the seventeen came in releases at 1.0 or later that raised only the minor number. One, `firebase-tools` 16.0.1, came with a new major version, which is what semver is for. The rest can't be read that way: two are 0.x releases, four are container images, and `@azure/mcp` moved from a 4.0.0 beta back to 3.0.1, so its removed tools are a difference between two release lines.

Eight of the seventeen took a tool away or renamed it. The others are quieter: a parameter that became required, an option that's no longer accepted, a prompt that's gone. The tool is still on the menu, and a call that worked last week fails.

The 17 is what toolmenu said each week, and it learned to judge limits on values only for the last run. Reviewing all 105 changes again with that version finds 21. The four it adds are tightened limits, in `@apify/actors-mcp-server` (twice), `mongodb-mcp-server` and `resend-mcp`. In `resend-mcp`, for one, a template's name can now be 50 characters at most.

## Where does protocol compliance fail, and why?

**26 hosted servers send results the official SDK client rejects, and the count held at 24 to 26 all month. 21 of them leave out fields that 2026-07-28 requires.**

Hosted servers failing in a client, week by week: 26, 28, 28, 27, 26, 24, 26, 26. Stdio servers, a different set of packages each week: 12, 115, 103, 2, 9, 9, 11, 9.

Why the 26 hosted servers fail, in the last run. Each server is counted once, under every cause it has:

| Cause | Hosted servers |
|---|---|
| missing 2026-07-28 fields | 18 |
| breaks its own outputSchema | 3 |
| missing fields + breaks its outputSchema | 3 |
| list off the schema | 2 |

By part of the panel, out of the servers that answered without a login: 0 of 29 vendor endpoints and 26 of 1,029 in the long tail.

Across the month, 1 distinct packages from this publisher failed in a client, out of 19 stdio packages that failed in all. A package is checked again only after a new release, so each run is a different set of releases: the runs add up to 4 failing releases, because some packages failed in more than one.

| Run | Its packages checked | Failing in a client | Protocol negotiated |
|---|---|---|---|
| 6 Dec | 1 | 1 | 2026-07-28 |
| 13 Dec | 1 | 1 | 2026-07-28 |
| 20 Dec | 1 | 1 | 2026-07-28 |
| 27 Dec | 1 | 1 | 2026-07-28 |

The protocol version each open server negotiated:

| Version | Servers |
|---|---|
| 2025-11-25 | 491 |
| 2026-07-28 | 323 |
| 2025-06-18 | 182 |
| 2025-03-26 | 31 |
| 2024-11-05 | 30 |

This answers November's first question. On 29 Nov, 23 hosted servers announced 2026-07-28 and left out fields it requires. On 27 Dec, 20 of those 23 still did, and one more had joined them. Of the three that left the list, one now passes, one went back to 2025-11-25 and one stopped answering. Eighteen have failed this way in every run since 15 Nov.

It isn't becoming the norm either. 21 servers in the panel moved to 2026-07-28 from an older version during the month, and none of them has this failure. The new version can be adopted properly, and mostly is: 323 open servers negotiate it, and 21 get it wrong.

On the stdio side, 14 of the 19 failing packages have the same cause. The publisher table above was built for a cluster like November's, where one gateway broke more than a hundred packages at once. December had none: no publisher had more than one failing package.

## What this means for people building on MCP

### What a refreshed menu could change

688 of the 735 menu changes (93.6%) kept the existing tools available. That doesn't make them harmless: a tool can stay on the menu while its definition changes in a breaking way, with a parameter newly required or a type narrowed. These changes are potentially manageable by a client that refreshes its menu and gives the model the updated definitions. The remaining 47 removed a tool. This is a measure of what a refreshed menu could expose to a model, not of how successfully a model would adapt: this report measures interface change, and model adaptation would take a separate experiment.

The 26 hosted servers the official SDK client rejects are a separate category, a failure of protocol compliance. The client refuses their results before a model can respond, so model capability isn't the variable there; 21 of them are the 2026-07-28 failures.

November's lesson was that a tool menu behaves like a live API. December's is that the servers that break the protocol mostly stay broken: a failure seen once was still there a month later in 20 cases out of 23.

- **If you build an MCP client**: don't wait for the 2026-07-28 failures to clear by themselves. A client that can fall back to the 2025 handshake may still reach them; one that only reports a schema error leaves the user guessing.
- **If you maintain an MCP server**: if you announce 2026-07-28, list your tools once with the official SDK client pinned to it. For 20 of the 21, that first request is where it fails. And a required parameter or a tighter limit breaks callers as surely as a removed tool: nine of this month's breaking changes shipped as minor releases.
- **If you depend on MCP tools in production**, pin the version and compare the menu before you upgrade, definitions included. More than half of this month's breaking changes kept every tool name, so a check that only compares names would have missed them.

### Menus are also large

Half the 1,057 open servers spend under 1,445 tokens on their tool definitions; 98 spend over 10,000 before the conversation starts, and 15 list more than 128 tools, VS Code's limit for a chat request. The largest lists 488 tools.

The same panel runs again in January. I'll be watching whether the 18 servers that have failed since mid-November ever move, and how many more of the panel stop answering. November's other question is still open: when a client does refresh the menu, how much of the change does a model absorb? These runs can't answer it, but they now hold two months of before-and-after menus to test it with.

## Read the numbers with this in mind

- **A panel, not a census.** The hosted panel is the same 2,109 servers every week: vendor endpoints plus a fixed random sample of the MCP registry. The patterns describe that panel, which is a sample of MCP, not all of it.
- **What an anonymous client sees.** Tool menus are measured on servers that answer without a login. The 724 behind OAuth only have their auth discovery checked, so their menus aren't in these numbers.
- **toolmenu changed too.** The 5 runs from 29 Nov to 27 Dec used toolmenu 0.30.2 (29 Nov and 6 Dec), 0.32.0 (13 Dec), 0.33.2 (20 Dec) and 0.34.0 (27 Dec). A new rule or a changed check moves these numbers as surely as a server does; the failures discussed here were checked against the raw output. New in toolmenu's CHANGELOG over these runs (36, each listed once):
  - The weekly stdio pick favours packages people use.
  - Menu changes on the hosted panel can be read, and told apart from rebuilt text.
  - Failed calls the run caused aren't counted against hosted servers.
  - `CHANGES.md` says when toolmenu itself changed.
  - A server given a dummy service isn't blamed for failing to reach it.
  - A wrong registry URL is reported as the registry's.
  - The monthly report counts menu changes beyond numbers and dates once every week of its window has the loose hash, and says how many changes were text alone.
  - The stdio pick leaves out the vendors' own npm servers.
  - `CHANGES.md` counts vendor and Docker catalog servers both weeks.
  - The monthly report splits the hosted panel into vendor endpoints and the long tail.
  - The monthly report's caveat on toolmenu lists what changed.
  - `CHANGES.md` lists a new CHANGELOG entry by its first sentence, not its bold lead alone.
  - `session` checks the 2026-07-28 listen stream and cache hints.
  - `snapshot` says which clients can reach a 2026-07-28 server.
  - `auth check --json`: `status` and `wwwAuthenticate` are the 401 discovery was walked from, not `initialize`'s answer; with no 401, the 2026-07-28 client's last answer (`server/discover` or `tools/list`).
  - `auth check` sends what both kinds of client send.
  - `auth check` reads at most 1 MiB of any body, counted after decompression (metadata documents were read whole), and follows redirects by hand, as the official SDK client (2.4) does by default: within the origin only, at most five, a POST only on 307 or 308.
  - A CI runner's logging commands can't come from a server's text.
  - `--timeout` takes whole milliseconds, up to 2147483647.
  - `spec/discover` under `--protocol legacy` (or `"protocol": "legacy"` in the config) says the run was held to 2025, so `server/discover` wasn't tried.
  - `spec/deprecated` is documented as what it checks: the `logging` capability.
  - The prompt-cache rules cite MCP's own Client Best Practices.
  - SPEC §4's `spec/deprecated` row has a dated correction: the rule checks the `logging` capability only.
  - The README's License section is at the end, not inside the badge paragraph, where GitHub and npm showed it as a heading between the badges.
  - `docs/plans/0.31-2026-12-gaps.md`: what the spec, its extensions and its docs added since the 0.15 plan, and the order to build it in.
  - The reference server is pinned at `server-everything` 2.4.1 (was 2.1.0), which adds the Events extension.
  - stdio packages start with the registry's arguments.
  - A wrong registry URL means the server lives below it.
  - `CHANGES.md` doesn't call a refiled finding gone or fixed.
  - Six more 2026-07-28 checks.
  - `--lists` reads every page.
  - `diff` and `review` judge what a tool returns.
  - `diff` and `review` judge limits on values.
  - `diff` reads more spellings as the same schema: `allOf` around one schema (pydantic), an enum written as a `oneOf` of titled `const`s, `const` and a one-value `enum`, a type list and the `anyOf` that says the same, a pair of strings as a tuple or as a list of two, all six types and no type at all.
  - `session --call-everything` makes up values the schema accepts: strings that match the `pattern`, `format` and lengths, numbers within bounds, arrays as long as `minItems`, and parameters behind a `$ref` or `allOf`.
  - The SDK client's rejection of a 2026-07-28 result says which clients it reaches.

### How the runs work

- Hosted servers get read-only calls only, a few per server.
- Stdio and vendor servers have every tool called once, in containers with no network and dummy credentials. Tools that need a real account answer with an error, and those errors aren't counted against the server.
- Stdio servers are the registry's npm servers with a new release that week, up to 1,000 a week: 1,813 packages listed tools this month, in 3,051 releases.
- "Fails in a client" means the official MCP SDK client rejects what the server sends: a tool list off the schema, two tools with one name, a call result without resultType, or a result that breaks the tool's own outputSchema.
- "Breaking" is toolmenu review's verdict on a menu against the week before: a tool removed, a parameter newly required, a type narrowed. It doesn't make the release bad.
- Token counts are estimates. A server restarting or timing out that week is in the data, but none is named.

## The data

Every week's run, with menus, findings and a CHANGES.md against the week before, is on the [bench/weekly branch](https://github.com/niksa90/toolmenu/tree/bench/weekly/bench/results/weekly) of the toolmenu repository. To check a server yourself: `npx toolmenu snapshot <url>`, or `npx toolmenu snapshot -- <command>` for a local one.
