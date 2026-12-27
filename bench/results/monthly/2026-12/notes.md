---
title: Half-finished migrations stay half-finished
---

## opening

In November I asked whether servers that announce the newest MCP version without implementing it would finish the job. A month later, most of them haven't.

December is the second month of the same exercise: a fixed panel of 2,109 hosted MCP servers, new stdio releases on npm, and the servers vendors publish themselves. Every week, toolmenu listed each server's tools, called the safe ones on hosted servers and all of them in sealed containers, and checked the answers against the protocol and the official SDK client.

The rates look much like November's. What a second month adds is who is behind them: whether the same servers keep changing, and whether the same ones keep failing.

## change

The 38% isn't a rise on November's 36%: this window has four week-to-week steps and November's had three, so there was one more chance to change. The mix is close to last month's too. Most changes left the list of tools alone, and about 1 in 16 took a tool away.

Taken over both months, the picture is broader. Of the 971 servers that listed tools in all eight runs since 9 Nov, 493, just over half, changed their menu at least once. Constant change is rarer: 48 servers changed at every step in December, and 27 of those added or removed a tool along the way.

The panel is also shrinking. 1,106 servers listed their tools without a login on 29 Nov, and 1,057 did on 27 Dec. Of the 1,106, 70 no longer answered the bench in the last run and three now ask for a login; 24 others opened up. None of the percentages above count a server that disappears.

## breaking

The share is the same as November's, on more changes: 17 of 105, against 12 of 76.

Version numbers still gave little warning. Nine of the seventeen came in releases at 1.0 or later that raised only the minor number. One, `firebase-tools` 16.0.1, came with a new major version, which is what semver is for. The rest can't be read that way: two are 0.x releases, four are container images, and `@azure/mcp` moved from a 4.0.0 beta back to 3.0.1, so its removed tools are a difference between two release lines.

Eight of the seventeen took a tool away or renamed it. The others are quieter: a parameter that became required, an option that's no longer accepted, a prompt that's gone. The tool is still on the menu, and a call that worked last week fails.

The 17 is what toolmenu said each week, and it learned to judge limits on values only for the last run. Reviewing all 105 changes again with that version finds 21. The four it adds are tightened limits, in `@apify/actors-mcp-server` (twice), `mongodb-mcp-server` and `resend-mcp`. In `resend-mcp`, for one, a template's name can now be 50 characters at most.

## failures

This answers November's first question. On 29 Nov, 23 hosted servers announced 2026-07-28 and left out fields it requires. On 27 Dec, 20 of those 23 still did, and one more had joined them. Of the three that left the list, one now passes, one went back to 2025-11-25 and one stopped answering. Eighteen have failed this way in every run since 15 Nov.

It isn't becoming the norm either. 21 servers in the panel moved to 2026-07-28 from an older version during the month, and none of them has this failure. The new version can be adopted properly, and mostly is: 323 open servers negotiate it, and 21 get it wrong.

On the stdio side, 14 of the 19 failing packages have the same cause. The publisher table above was built for a cluster like November's, where one gateway broke more than a hundred packages at once. December had none: no publisher had more than one failing package.

## meaning

November's lesson was that a tool menu behaves like a live API. December's is that the servers that break the protocol mostly stay broken: a failure seen once was still there a month later in 20 cases out of 23.

- **If you build an MCP client**: don't wait for the 2026-07-28 failures to clear by themselves. A client that can fall back to the 2025 handshake may still reach them; one that only reports a schema error leaves the user guessing.
- **If you maintain an MCP server**: if you announce 2026-07-28, list your tools once with the official SDK client pinned to it. For 20 of the 21, that first request is where it fails. And a required parameter or a tighter limit breaks callers as surely as a removed tool: nine of this month's breaking changes shipped as minor releases.
- **If you depend on MCP tools in production**, pin the version and compare the menu before you upgrade, definitions included. More than half of this month's breaking changes kept every tool name, so a check that only compares names would have missed them.

## next

The same panel runs again in January. I'll be watching whether the 18 servers that have failed since mid-November ever move, and how many more of the panel stop answering. November's other question is still open: when a client does refresh the menu, how much of the change does a model absorb? These runs can't answer it, but they now hold two months of before-and-after menus to test it with.
