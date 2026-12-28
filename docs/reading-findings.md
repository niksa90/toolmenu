# Reading a finding

Every finding has the same parts:

- a **level**: `ERROR`, `WARN` or `INFO`. `--fail-on` decides which fail the run.
- a **rule id** you can look up (`toolmenu explain session/mid-insert`) or turn off in
  the config.
- **where** it happened: the step, the tool, the parameter path.
- **what toolmenu saw**.
- a **`→ Next:`** step.

## What a rule rests on

How much to trust a finding depends on what it rests on, and the rule id's prefix says which:

| Rule family | What it rests on |
|---|---|
| `spec/`, `apps/`, `lists/schema` | The protocol: the official JSON schema for the server's version (pinned in `schemas/`), a MUST/SHOULD in the spec, or the MCP Apps extension |
| `diff/` | Two menus compared. A **breaking** change is one where a call that passed validation before now fails it |
| `session/`, `menu/`, `lists/variance`, `auth/`, `catalog/` | Behaviour toolmenu observed: the menu changing after a step, between two calls, between two processes or connections, or served to a bad credential. The finding names the step or the call |
| `naming/`, `ids/`, `description/`, `write/`, `search/` | How agents read the menu: names, words, descriptions. Tuned on real servers, but heuristics |

A finding marked **`· unsure`**, in any family, rests on names and words rather than on
something toolmenu saw happen (for example "looks like it unlocks tools"). It says what
was seen, not what it means. Heuristics (a parameter called just `id`, writes with no
annotations, two tools fighting over one word) are never errors.

No LLM is involved anywhere: the same answers from a server give the same findings.
Every rule is in [RULES.md](RULES.md).

## Clients

`--client <name>` checks the menu for a client, from that client's own docs or source:
Claude Code, the Claude API, OpenAI, Codex, VS Code (Copilot Chat), Copilot cloud agent
and code review, Gemini CLI, the Gemini API or Antigravity ([clients.md](clients.md)).
Several (`--client claude-api-search,codex`) compare them: Claude's search returns 5 tools
and reads argument descriptions, Codex's returns 8 and doesn't, so the same tool can be
found in one and missed in the other
([one tool, ranked 23rd and 7th in simulation](https://niksa.me/same-mcp-tool-23rd-and-7th);
[FINDINGS F23](FINDINGS.md#f23-the-same-tool-different-clients-who-finds-it)). A client
that doesn't document a limit doesn't get one: Cursor's and Windsurf's aren't checked.

## Calling tools for real

`session` calls tools for real. Without `allow_writes: true` it refuses any tool not
marked `readOnlyHint: true`, and `--call-everything` is refused over HTTP, because a
hosted server's tools act on someone's real account.

## Protocol versions and the library

All protocol versions from 2024-11-05 to 2026-07-28 are supported, through the official
TypeScript SDK; the table in [PROTOCOLS.md](PROTOCOLS.md) is written by a test that runs
each one. Everything is also exported as a library, with types
([usage.md](usage.md#as-a-library)).
