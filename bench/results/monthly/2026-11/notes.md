---
title: MCP tool menus don't hold still
---

## opening

MCP servers are not static interfaces. They change, sometimes every week, and each change can alter the tools an agent sees.

In November I started tracking a fixed panel of 2,109 hosted MCP servers, alongside new stdio releases on npm and the servers vendors publish themselves. Every week, toolmenu listed each server's tools, called the safe ones and checked the answers against the protocol and the official SDK client. I wanted to know how often tool menus change, how often those changes break the clients that depend on them, and where compatibility fails when it does.

Four weeks of observations are not enough to describe the whole MCP ecosystem. They are enough to start seeing patterns.

## change

More than a third of the servers in this panel changed their available tools during the month. That doesn't mean every change was breaking, or that clients couldn't cope: most changes reworded a description or adjusted a schema, and only about 1 in 14 took a tool away. It does mean that a tool menu captured once is not a reliable description of the same server a month later.

The servers that changed every week aren't mostly noise, either. 53 of the 74 added or removed tools at least once. They are being built in public, and their tool menu is effectively their changelog.

## breaking

For the servers vendors publish, toolmenu can say more than "it changed": it compares each week's menu with the week before and asks whether a client written against the old one still works. Most changes passed. About 1 in 6 did not.

What stands out is how little warning the version numbers gave. Six of the twelve breaking changes shipped in releases at 1.0 or later that only raised the minor or patch number, the kind of upgrade a `^` range or an unpinned `npx` pulls in without asking. For MCP tool menus, semver isn't yet a reliable signal of what will break.

## failures

Hard failures are much rarer than change, and they cluster. Most hosted servers that the official client rejects fail the same way: they announce the newest protocol version, 2026-07-28, and then send results shaped like the version before it. The client takes the announcement at its word and refuses the answer.

That looks like a migration problem rather than a design one, and the stdio side shows how quickly it can clear. 219 npm packages from one publisher, all forwarding to a shared gateway, went from failing to passing in a single week when the gateway started sending the missing fields. Not one of the packages needed a new release.

## meaning

The common thread is that an MCP server's tool menu behaves like a live API, not a fixed manifest, and most of the ecosystem doesn't yet treat it that way.

- **If you build an MCP client**, assume the tool list can change between sessions. List tools again when you reconnect, cope with a tool disappearing, and don't let a cached menu outlive the session that fetched it. And expect servers that claim the newest protocol version without meeting it.
- **If you maintain an MCP server**, your tool menu is a public interface whether you version it or not. Removing a tool, adding a required parameter or narrowing a type breaks someone's agent; a major version, or at least a changelog line, is what lets them upgrade safely. If you announce 2026-07-28, send its fields.
- **If you depend on MCP tools in production**, pin the server version where you can, keep a copy of the menu you tested against, and compare before you upgrade. A changed menu isn't necessarily a broken one, but you want to find out before your agent does.

## next

The same panel runs again in December. The question I most want answered is whether the 2026-07-28 failures shrink as servers finish migrating, or whether announcing a version before implementing it becomes the norm.
