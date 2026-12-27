---
title: "Half-finished migrations stay half-finished"
date: 2026-12-27
summary: "Of 23 hosted MCP servers that announced the 2026-07-28 version without its required fields at the end of November, 20 still did a month later. Over the same four weekly runs, 38% of a fixed panel changed its tool menu, and 16% of reviewed vendor menu changes (17 of 105) would break a caller."
---

# Half-finished migrations stay half-finished

*State of MCP, December 2026*

In November I asked whether servers that announce the newest MCP version without implementing it would finish the job. A month later, most of them haven't.

On 29 Nov, 23 hosted servers announced 2026-07-28 and left out fields it requires. On 27 Dec, 20 of those 23 still did, and one more had joined them. Eighteen have failed this way in every run since 15 Nov.

December is the second month of the same exercise: a fixed panel of 2,109 hosted MCP servers, new stdio releases on npm, and the servers vendors publish themselves. Every week, toolmenu lists each server's tools, calls the safe ones on hosted servers and all of them in sealed containers, and checks the answers against the protocol and the official SDK client.

One month shows how often things change. Two begin to show whether it's the same servers each time.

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

The 1,025 are the panel servers that listed tools in all 5 runs, out of 2,109. On 27 Dec, 752 of the others needed a login (724 OAuth, 28 another credential), 300 gave no tool list, and 32 were open but missing a menu in at least one earlier run.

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

The 38% isn't a rise on November's 36%. This window has four week-to-week steps and November's had three, so there was one more chance to change.

Two months say more than either percentage. 970 servers on the panel listed tools in all eight runs since 9 Nov. Over the seven steps between them:

- **477 never changed** their menu.
- **203 changed once.**
- **261 changed two to six times.**
- **29 changed every time.**

So just over half of the 970 changed at least once, and a small group hardly ever stops. Past change also says something about future change: of the servers that changed in November, 64% changed again in December (232 of 362). Of those that didn't, 22% did (131 of 608).

Changing often isn't the same as changing what's on offer. Of the 48 servers that changed every week in December, 27 added or removed a tool at least once. The other 21 only reworded or adjusted the tools they had. Over both months, 731 of the 970 kept the same tool names throughout.

Vendor endpoints show a contrast, with a caution. 16 of the 29 changed their menu, a larger share than the long tail's, but in 25 of their 26 changes the tool names stayed the same. All 48 servers that changed every week are in the long tail. But 29 is a small group, and 11 of the 16 that changed are Google's, so this is a pattern to watch, not a finding about vendors.

The panel is also shrinking. 1,106 of its servers were open on 29 Nov, and 1,057 on 27 Dec. Of the 1,106, 70 no longer answered in the last run and three now ask for a login; 24 others opened up. A server that disappears isn't counted as a change in any percentage above.

## How often do those changes break backward compatibility?

**16% of the vendor menu changes toolmenu reviewed would break a client written against the week before: 17 of 105.**

Two kinds of breakage run through the rest of this report, and their numbers shouldn't be added together.

| | Backward compatibility | Protocol compliance |
|---|---|---|
| The question | Does a client written against last week's menu still work with this week's? | Does the official SDK client accept what the server sends at all? |
| Who judges | toolmenu review judges it, for the vendors' servers and Docker's catalog. This section. | Checked on every server that lists tools. The next section. |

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

There are two counts of the same 105 menu changes, because toolmenu improved during the month:

- **17 breaking** by the rules in use each week. This is the number in the headline and the table.
- **21 breaking** when all 105 are reviewed again with the last run's version, which also checks limits on values.

The four it adds are tightened limits: two in `@apify/actors-mcp-server`, one in `mongodb-mcp-server` and one in `resend-mcp`, where a template's name can now be 50 characters at most. The 17 is the one to set beside November's 12 of 76, which had no such check either. Both come to 16%.

Version numbers still gave little warning. Nine of the 17 came in releases at 1.0 or later that raised only the minor number. One, `firebase-tools` 16.0.1, came with a new major version, which is what semver is for. The other seven can't be read that way: two are 0.x releases, four are container images, and `@azure/mcp` moved from a 4.0.0 beta back to 3.0.1, so its removed tools are a difference between two release lines.

Eight of the 17 took a tool away or renamed it. The other nine are quieter: a parameter that became required, an option that's no longer accepted, a prompt that's gone. The tool is still on the menu, and a call that worked last week fails.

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

By part of the panel, out of the servers that answered without a login: 0 of 29 vendor endpoints and 26 of 1,029 in the long tail. That is 1,058 servers, 1 more than the 1,057 open ones: it answered, but sent no tool list a client can read.

19 packages on stdio failed in a client this month, out of 1,813 that listed tools. They come from 19 publishers, one package each.

The protocol version each open server negotiated:

| Version | Servers |
|---|---|
| 2025-11-25 | 491 |
| 2026-07-28 | 323 |
| 2025-06-18 | 182 |
| 2025-03-26 | 31 |
| 2024-11-05 | 30 |

2026-07-28 adds required fields: `resultType` on every result, `ttlMs` and `cacheScope` on lists and resource reads ([the spec's changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)).

These are the same servers still failing, not new ones taking their place. Of the 23 that left out 2026-07-28 fields on 29 Nov, three are off the list: one now passes, one went back to 2025-11-25 and one stopped answering. One server joined.

It isn't becoming the norm either. 21 servers on the panel moved to 2026-07-28 from an older version during the month, and none of them has this failure. The new version can be adopted properly, and mostly is: of the 323 open servers that negotiate it, 21 get it wrong.

No vendor endpoint is among the 26, but only 29 of them answer without a login. At the long tail's rate, about 1 in 40, you'd expect fewer than one failure among 29, so their zero doesn't show that they do better.

On the stdio side, 14 of the 19 failing packages leave out the same 2026-07-28 fields. Nothing like November's cluster came back, when one gateway broke more than a hundred packages at once.

## What this means for people building on MCP

### What a refreshed menu could change

688 of the 735 menu changes (93.6%) kept the existing tools available. That doesn't make them harmless: a tool can stay on the menu while its definition changes in a breaking way, with a parameter newly required or a type narrowed. These changes are potentially manageable by a client that refreshes its menu and gives the model the updated definitions. The remaining 47 removed a tool. This is a measure of what a refreshed menu could expose to a model, not of how successfully a model would adapt: this report measures interface change, and model adaptation would take a separate experiment.

The 26 hosted servers the official SDK client rejects are a separate category, a failure of protocol compliance. The client refuses their results before a model can respond, so model capability isn't the variable there; 21 of them are the 2026-07-28 failures.

November's lesson was that a tool menu behaves like a live API. December's is that a half-finished migration tends to stay that way: 20 of 23 were still failing a month later.

- **If you build an MCP client**: don't wait for the 2026-07-28 failures to clear by themselves. A client that can fall back to the 2025 handshake may still reach them; one that only reports a schema error leaves the user guessing.
- **If you maintain an MCP server**: if you announce 2026-07-28, list your tools once with the official SDK client pinned to it. For 20 of the 21 that get it wrong, that first request is where it fails. And a newly required parameter breaks callers as surely as a removed tool does.
- **If you depend on MCP tools in production**: pin the version and compare the menu before you upgrade, definitions included. Nine of this month's 17 breaking changes kept every tool name, so a check that only compares names would have missed them.

### Menus are also large

Half the 1,057 open servers spend under 1,445 tokens on their tool definitions; 98 spend over 10,000 before the conversation starts, and 15 list more than 128 tools on their own. VS Code allows 128 in one chat request, counting the tools of every server the user has enabled. The largest lists 488 tools.

The same panel runs again in January. I'll be watching whether the 18 servers that have failed since mid-November ever move, and how many more of the panel stop answering.

November's other question is still open: when a client does refresh the menu, how much of the change does a model absorb? Answering it takes a separate experiment, one that measures whether the model still finishes the same task, not only whether it finds the tool. These runs now hold two months of before-and-after menus to build it from.

## Read the numbers with this in mind

- **A panel, not a census.** The hosted panel is the same 2,109 servers every week: vendor endpoints plus a fixed random sample of the MCP registry. The patterns describe that panel, which is a sample of MCP, not all of it.
- **What an anonymous client sees.** Tool menus are measured on servers that answer without a login. The 724 behind OAuth only have their auth discovery checked, so their menus aren't in these numbers.
- **toolmenu changed too.** The 5 runs from 29 Nov to 27 Dec used toolmenu 0.30.2 (29 Nov and 6 Dec), 0.32.0 (13 Dec), 0.33.2 (20 Dec) and 0.34.0 (27 Dec). A new rule or a changed check moves these numbers as surely as a server does; the failures discussed here were checked against the raw output. What changed is listed below, by kind.

### What each figure is out of

| Count | What it is | Used for |
|---|---|---|
| 2,109 | hosted servers on the panel, the same every week | up, down or behind a login |
| 1,058 | of them answered without a login in the last run | failures in a client |
| 1,057 | of them listed tools in the last run (the open servers) | menu sizes, protocol versions |
| 1,025 | of them listed tools in all 5 runs | menu changes on the panel |
| 105 | menu changes in vendors' servers and Docker's catalog | breaking changes |
| 1,813 | stdio packages that listed tools this month | stdio failures in a client |

### How the runs work

- Hosted servers get read-only calls only, a few per server.
- Stdio and vendor servers have every tool called once, in containers with no network and dummy credentials. Tools that need a real account answer with an error, and those errors aren't counted against the server.
- Stdio servers are the registry's npm servers with a new release that week, up to 1,000 a week: 1,813 packages listed tools this month, in 3,051 releases.
- "Fails in a client" means the official MCP SDK client rejects what the server sends: a tool list off the schema, two tools with one name, a call result without resultType, or a result that breaks the tool's own outputSchema.
- "Breaking" is toolmenu review's verdict on a menu against the week before: a tool removed, a parameter newly required, a type narrowed. It doesn't make the release bad.
- Token counts are estimates. A server restarting or timing out that week is in the data, but none is named.

### New in toolmenu's CHANGELOG over these runs (36, each listed once)

Four of these matter most when reading the numbers. `review` now judges limits on values, which is the difference between 17 and 21. Failed calls that the run itself caused are no longer counted against a hosted server. The weekly stdio pick favours packages people use, so December's set isn't November's. And `diff` treats more spellings of a schema as the same, which removes false breaking changes.

**Schema and compatibility analysis** (3)

- `diff` and `review` judge what a tool returns.
- `diff` and `review` judge limits on values.
- `diff` reads more spellings as the same schema: `allOf` around one schema (pydantic), an enum written as a `oneOf` of titled `const`s, `const` and a one-value `enum`, a type list and the `anyOf` that says the same, a pair of strings as a tuple or as a list of two, all six types and no type at all.

**Protocol and SDK checks** (9)

- `session` checks the 2026-07-28 listen stream and cache hints.
- `snapshot` says which clients can reach a 2026-07-28 server.
- `auth check --json`: `status` and `wwwAuthenticate` are the 401 discovery was walked from, not `initialize`'s answer; with no 401, the 2026-07-28 client's last answer (`server/discover` or `tools/list`).
- `auth check` sends what both kinds of client send.
- `auth check` reads at most 1 MiB of any body, counted after decompression (metadata documents were read whole), and follows redirects by hand, as the official SDK client (2.4) does by default: within the origin only, at most five, a POST only on 307 or 308.
- `spec/discover` under `--protocol legacy` (or `"protocol": "legacy"` in the config) says the run was held to 2025, so `server/discover` wasn't tried.
- Six more 2026-07-28 checks.
- The SDK client's rejection of a 2026-07-28 result says which clients it reaches.
- The reference server is pinned at `server-everything` 2.4.1 (was 2.1.0), which adds the Events extension.

**Measurement coverage** (5)

- The weekly stdio pick favours packages people use.
- The stdio pick leaves out the vendors' own npm servers.
- stdio packages start with the registry's arguments.
- `--lists` reads every page.
- `session --call-everything` makes up values the schema accepts: strings that match the `pattern`, `format` and lengths, numbers within bounds, arrays as long as `minItems`, and parameters behind a `$ref` or `allOf`.

**Benchmark reliability and reporting** (12)

- Menu changes on the hosted panel can be read, and told apart from rebuilt text.
- Failed calls the run caused aren't counted against hosted servers.
- `CHANGES.md` says when toolmenu itself changed.
- A server given a dummy service isn't blamed for failing to reach it.
- A wrong registry URL is reported as the registry's.
- A wrong registry URL means the server lives below it.
- The monthly report counts menu changes beyond numbers and dates once every week of its window has the loose hash, and says how many changes were text alone.
- The monthly report splits the hosted panel into vendor endpoints and the long tail.
- The monthly report's caveat on toolmenu lists what changed.
- `CHANGES.md` counts vendor and Docker catalog servers both weeks.
- `CHANGES.md` lists a new CHANGELOG entry by its first sentence, not its bold lead alone.
- `CHANGES.md` doesn't call a refiled finding gone or fixed.

**Command line and documentation** (7)

- A CI runner's logging commands can't come from a server's text.
- `--timeout` takes whole milliseconds, up to 2147483647.
- `spec/deprecated` is documented as what it checks: the `logging` capability.
- SPEC §4's `spec/deprecated` row has a dated correction: the rule checks the `logging` capability only.
- The prompt-cache rules cite MCP's own Client Best Practices.
- The README's License section is at the end, not inside the badge paragraph, where GitHub and npm showed it as a heading between the badges.
- `docs/plans/0.31-2026-12-gaps.md`: what the spec, its extensions and its docs added since the 0.15 plan, and the order to build it in.

## The data

Every week's run, with menus, findings and a CHANGES.md against the week before, is on the [bench/weekly branch](https://github.com/niksa90/toolmenu/tree/bench/weekly/bench/results/weekly) of the toolmenu repository. To check a server yourself: `npx toolmenu snapshot <url>`, or `npx toolmenu snapshot -- <command>` for a local one.
