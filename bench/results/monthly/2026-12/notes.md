---
title: Half-finished migrations stay half-finished
summary: Of 23 hosted MCP servers that announced the 2026-07-28 version without its required fields at the end of November, 20 still did a month later. Over the same four weekly runs, 38% of a fixed panel changed its tool menu, and 16% of reviewed vendor menu changes (17 of 105) would break a caller.
---

## opening

In November I asked whether servers that announce the newest MCP version without implementing it would finish the job. A month later, most of them haven't.

On 29 Nov, 23 hosted servers announced 2026-07-28 and left out fields it requires. On 27 Dec, 20 of those 23 still did, and one more had joined them. Eighteen have failed this way in every run since 15 Nov.

December is the second month of the same exercise: a fixed panel of 2,109 hosted MCP servers, new stdio releases on npm, and the servers vendors publish themselves. Every week, toolmenu lists each server's tools, calls the safe ones on hosted servers and all of them in sealed containers, and checks the answers against the protocol and the official SDK client.

One month shows how often things change. Two begin to show whether it's the same servers each time.

## change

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

## breaking

There are two counts of the same 105 menu changes, because toolmenu improved during the month:

- **17 breaking** by the rules in use each week. This is the number in the headline and the table.
- **21 breaking** when all 105 are reviewed again with the last run's version, which also checks limits on values.

The four it adds are tightened limits: two in `@apify/actors-mcp-server`, one in `mongodb-mcp-server` and one in `resend-mcp`, where a template's name can now be 50 characters at most. The 17 is the one to set beside November's 12 of 76, which had no such check either. Both come to 16%.

Version numbers still gave little warning. Nine of the 17 came in releases at 1.0 or later that raised only the minor number. One, `firebase-tools` 16.0.1, came with a new major version, which is what semver is for. The other seven can't be read that way: two are 0.x releases, four are container images, and `@azure/mcp` moved from a 4.0.0 beta back to 3.0.1, so its removed tools are a difference between two release lines.

Eight of the 17 took a tool away or renamed it. The other nine are quieter: a parameter that became required, an option that's no longer accepted, a prompt that's gone. The tool is still on the menu, and a call that worked last week fails.

## failures

These are the same servers still failing, not new ones taking their place. Of the 23 that left out 2026-07-28 fields on 29 Nov, three are off the list: one now passes, one went back to 2025-11-25 and one stopped answering. One server joined.

It isn't becoming the norm either. 21 servers on the panel moved to 2026-07-28 from an older version during the month, and none of them has this failure. The new version can be adopted properly, and mostly is: of the 323 open servers that negotiate it, 21 get it wrong.

No vendor endpoint is among the 26, but only 29 of them answer without a login. At the long tail's rate, about 1 in 40, you'd expect fewer than one failure among 29, so their zero doesn't show that they do better.

On the stdio side, 14 of the 19 failing packages leave out the same 2026-07-28 fields. Nothing like November's cluster came back, when one gateway broke more than a hundred packages at once.

## meaning

November's lesson was that a tool menu behaves like a live API. December's is that a half-finished migration tends to stay that way: 20 of 23 were still failing a month later.

- **If you build an MCP client**: don't wait for the 2026-07-28 failures to clear by themselves. A client that can fall back to the 2025 handshake may still reach them; one that only reports a schema error leaves the user guessing.
- **If you maintain an MCP server**: if you announce 2026-07-28, list your tools once with the official SDK client pinned to it. For 20 of the 21 that get it wrong, that first request is where it fails. And a newly required parameter breaks callers as surely as a removed tool does.
- **If you depend on MCP tools in production**: pin the version and compare the menu before you upgrade, definitions included. Nine of this month's 17 breaking changes kept every tool name, so a check that only compares names would have missed them.

## next

The same panel runs again in January. I'll be watching whether the 18 servers that have failed since mid-November ever move, and how many more of the panel stop answering.

November's other question is still open: when a client does refresh the menu, how much of the change does a model absorb? Answering it takes a separate experiment, one that measures whether the model still finishes the same task, not only whether it finds the tool. These runs now hold two months of before-and-after menus to build it from.

## toolmenu

Four of these matter most when reading the numbers. `review` now judges limits on values, which is the difference between 17 and 21. Failed calls that the run itself caused are no longer counted against a hosted server. The weekly stdio pick favours packages people use, so December's set isn't November's. And `diff` treats more spellings of a schema as the same, which removes false breaking changes.

### Schema and compatibility analysis

- `diff` and `review` judge what a tool returns
- `diff` and `review` judge limits on values
- `diff` reads more spellings as the same schema

### Protocol and SDK checks

- `session` checks the 2026-07-28 listen stream
- `snapshot` says which clients can reach
- `auth check --json`
- `auth check` sends what both
- `auth check` reads at most 1 MiB
- `spec/discover` under
- Six more 2026-07-28 checks
- The SDK client's rejection
- The reference server is pinned

### Measurement coverage

- The weekly stdio pick favours
- The stdio pick leaves out
- stdio packages start with
- `--lists` reads every page
- `session --call-everything` makes up

### Benchmark reliability and reporting

- Menu changes on the hosted panel can be read
- Failed calls the run caused
- `CHANGES.md` says when toolmenu
- A server given a dummy service
- A wrong registry URL is reported
- A wrong registry URL means
- The monthly report counts menu changes
- The monthly report splits
- The monthly report's caveat
- `CHANGES.md` counts vendor
- `CHANGES.md` lists a new CHANGELOG
- `CHANGES.md` doesn't call

### Command line and documentation

- A CI runner's logging commands
- `--timeout` takes whole
- `spec/deprecated` is documented
- SPEC §4's
- The prompt-cache rules cite
- The README's License
- `docs/plans/0.31
