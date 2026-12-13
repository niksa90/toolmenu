import type { Era, Finding, Menu, MenuTool, Severity } from '../types.js';
import type { Routes } from '../routes.js';

export interface RuleContext {
  menu: Menu;
  /** The second `tools/list` from the same run, for the determinism check. */
  secondList?: MenuTool[];
  /** Raw `tools/list` result pages, as received. */
  pages: Record<string, unknown>[];
  /** Set when the official SDK client refused the tools/list result. */
  clientError?: string;
  protocolVersion?: string;
  era?: Era;
  capabilities: Record<string, unknown>;
  usedAuth: boolean;
  routes?: Routes;
  /** stdio or HTTP: which variance rule applies. */
  transport?: 'stdio' | 'http';
  /** Menus from fresh processes (stdio) or connections (HTTP), for the variance rules. */
  probes?: import('./determinism.js').Probe[];
  /** The stdio command is a container wrapper (docker run …): env vars may not reach the server. */
  wrapper?: boolean;
  /** server/discover was refused with this HTTP status while the 2025 handshake worked (spec/discover-refused). */
  discoverRefused?: number;
  /** The handshake's instructions (instructions/unknown-name). */
  instructions?: string;
  /** serverInfo as the handshake sent it, when there was one (snapshot): spec/server-info. */
  serverInfo?: { name?: string; version?: string };
  /** How this run reached the server, as the command line ends: `-- node server.js` or the URL. For next steps. */
  server?: string;
  /** snapshot --as: each identity's menu, the main one first (menu/auth-variance, spec/cache-scope-public). */
  identities?: import('./identities.js').IdentityMenu[];
  /** snapshot --lists: the prompts and resources lists read (lists/* rules). */
  lists?: import('./lists.js').ListsContext;
  /** HTTP with credentials: what the server did with an invalid credential in their place. */
  invalidCredential?: import('./auth.js').InvalidCredential;
  /** snapshot --offline-check: the menu from a process with the network cut off. */
  offline?: import('./network.js').OfflineMenu;
  /** A later process or connection got 2026-07-28 while this one fell back to 2025 (spec/discover). */
  laterModern?: boolean;
  /** The run was held to the 2025 handshake (--protocol legacy, or "protocol": "legacy" in the config), so server/discover wasn't tried (spec/discover). */
  pinned?: 'legacy';
  /** snapshot, on a 2026-07-28 server: what a connection as a 2025 client got (spec/era-coverage, menu/era-variance). */
  legacyEra?: import('../era.js').LegacyEra;
  /** snapshot, on a 2026-07-28 server: the version and unknown-method probes (spec/version-error, spec/unknown-method). */
  wireProbes?: import('../era.js').WireProbes;
  /** snapshot, on a 2025 stdio server: server/discover went unanswered while initialize was answered (spec/discover-silent). */
  discoverSilent?: { waitedMs: number; timeoutMs: number };
  /** snapshot: the menu listed by a client that declares no elicitation support. */
  plain?: import('./capabilities.js').PlainMenu;
  /** --client: the client profile the menu is checked for (src/clients.ts). */
  client?: string;
  /** --client a,b: every client the run checks for, the first being `client` (search/client-difference). */
  clients?: string[];
  /** Where clients are assumed to cut tool descriptions (description/buried). */
  descriptionLimit?: number | string;
  /** Tools (names or globs) the client sends uncut, so description/buried skips them. */
  fullDescriptions?: string[];
  /** snapshot over HTTP: the Server Card at <url>/server-card, when the server answered with JSON there. */
  serverCard?: import('../card.js').CardRead;
  /** snapshot over HTTP: the URL connected to (no query), to find the card's remote for it. */
  serverUrl?: string;
  /** snapshot: what resources/read gave for each ui:// resource the tools name (MCP Apps). */
  appResources?: import('../apps.js').AppResource[];
  /** snapshot, 2026-07-28, when the menu depends on capabilities: two listings on one process or client (spec/capability-inferred). */
  capabilityMemory?: import('../statelessness.js').CapabilityMemory;
  /** snapshot over stdio: whether the main server process exited when its stdin closed (spec/stdin-exit). */
  stdinClose?: import('../connect.js').StdinClose;
  /** snapshot --read-resources: what resources/read gave for the listed resources (lists/resource-* rules). */
  resourceReads?: import('../resource-read.js').ResourceReads;
  /**
   * Set by runRules from the `ignore` setting. Rules that sum many tools up in
   * one finding use it to leave ignored tools out of the summary; findings about
   * one tool are dropped by runRules itself.
   */
  isIgnored?: (tool: string) => boolean;
}

export type RuleFinding = Omit<Finding, 'rule' | 'severity'> & { severity?: Severity };

export interface Rule {
  id: string;
  severity: Severity;
  /** The failure in "I built 100+ tools for one MCP server" this rule comes from. */
  lesson?: string;
  /** Spec version the rule applies from. Skipped for older servers. */
  since?: string;
  summary: string;
  /**
   * 'agent': the rule is about what the agent reads (names, descriptions, schemas), so
   * it sees the menu without MCP Apps app-only tools (visibility without "model"),
   * which an Apps host keeps out of the agent's list. Rules about the wire see them all.
   */
  scope?: 'agent';
  run(ctx: RuleContext): RuleFinding[];
}

/** 2048 → "2,048". */
export function num(n: number): string {
  return n.toLocaleString('en-US');
}

/** "1 tool", "3 tools". */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${num(n)} ${n === 1 ? one : many}`;
}

/** "a, b and c"; the first `max` and "and N more" when there are more. */
export function names(items: string[], max = Infinity): string {
  const shown = items.slice(0, max);
  const rest = items.length - shown.length;
  if (rest > 0) return `${shown.join(', ')} and ${num(rest)} more`;
  return shown.length <= 1 ? shown.join('') : `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
}

/** Text on one line, cut to `max` characters with an ellipsis. */
export function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? flat.slice(0, max - 1) + '…' : flat;
}

/** Tools the `ignore` setting doesn't drop, for findings that sum many tools up. */
export function kept<T extends { name: string }>(tools: T[], ctx: RuleContext): T[] {
  return ctx.isIgnored ? tools.filter((t) => !ctx.isIgnored!(t.name)) : tools;
}
