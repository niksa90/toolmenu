---
title: MCP tool menus don't hold still
---

## opening

MCP servers are not static interfaces. They change, sometimes every week, and each change can alter the tools an agent sees.

In November I started tracking a fixed panel of 2,109 hosted MCP servers, alongside new stdio releases on npm and the servers vendors publish themselves. Every week, toolmenu listed each server's tools, called the safe ones and checked the answers against the protocol and the official SDK client. I wanted to know how often tool menus change, how often those changes break the clients that depend on them, and where compatibility fails when it does.

Four weeks of observations are not enough to describe the whole MCP ecosystem. They are enough to start seeing patterns.

## change

More than a third of the servers in this panel changed their available tools during the month. That doesn't mean every change was breaking, or that clients couldn't cope: most changes reworded a description or adjusted a schema, and only about 1 in 14 took a tool away. It does mean that a tool menu captured once is not a reliable description of the same server a month later.

The 74 servers that changed every week are worth a closer look: 53 of them added or removed tools at least once in the month. They are being built in public, and their tool menu is effectively their changelog.

## breaking

For the servers vendors publish, toolmenu can say more than "it changed". Each week it compares the menu with the week before and asks whether a client written against the old one still works. Of the 76 menu changes it reviewed, 64 passed and 12, about 16%, did not.

The version numbers gave little warning. Six of the twelve breaking changes shipped in releases at 1.0 or later that only raised the minor or patch number, the kind of upgrade a `^` range or an unpinned `npx` pulls in without asking. In these releases, semver didn't reliably signal whether a tool menu had changed in a breaking way.

## failures

Hard failures are much rarer than change, and they cluster. Most hosted servers that the official client rejects fail the same way: they announce the newest protocol version, 2026-07-28, and then send results shaped like the version before it. The client takes the announcement at its word and refuses the answer.

These servers look partway through a migration to the new version, and the stdio side shows how quickly that can clear. 219 npm packages from one publisher, all forwarding to a shared gateway, went from failing to passing in a single week when the gateway started sending the missing fields. Not one of the packages needed a new release.

## meaning

The common thread is that an MCP server's tool menu behaves like a live API, not a fixed manifest. The tooling around it doesn't always account for that.

- **If you build an MCP client**: in this panel, 36% of servers changed their menu during the month, and 41 removed at least one tool. If your client caches tool definitions, make sure it can refresh them and handle a tool that has gone. Of the hosted servers the official SDK client rejected, 23 of 27 claimed 2026-07-28 without sending its fields, so a strict client will meet them.
- **If you maintain an MCP server**: six of this month's twelve breaking vendor changes came in minor or patch releases of servers already at 1.0 or later. Removing a tool, adding a required parameter or narrowing a type breaks someone's agent, and a major version, or at least a changelog line, is what lets them see it coming. If you announce 2026-07-28, send its fields.
- **If you depend on MCP tools in production**: about 1 in 6 reviewed vendor menu changes would have broken a caller written against the week before. Pin the server version where you can, keep a copy of the menu you tested against, and compare the two before you upgrade, so you find the break before your agent does.

## next

The same panel runs again in December. The question I most want answered is whether the 2026-07-28 failures shrink as servers finish migrating, or whether announcing a version before implementing it becomes the norm.
