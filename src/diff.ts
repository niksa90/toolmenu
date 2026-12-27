import { agentTools, LEGACY_URI_KEY, resourceUriOf, uiMeta } from './apps.js';
import { createHash } from 'node:crypto';
import { canonical, compareMenus } from './compare.js';
import { countTokens } from './menu.js';
import { headerFaults } from './rules/headers.js';
import { indexSchema, LOCAL } from './schema-ref.js';
import { isCalendar, parseSemver } from './semver.js';
import { passes, type Open } from './accepts.js';
import { freshPatterns, letsAllThrough, matches } from './regexp.js';
import { apart, BOUND_KEYS, bounds, boundsChange, few, idle, limit, ofType, settledBounds, smallType, rangesCover } from './schema-bounds.js';
import { DATA_KEYWORDS, DESCRIPTIVE, everyType, limitsNothing, literalUnion, mergeAllOf, mergePlainParts, onlyOption, refMerged, requiredNames, takesNone, tuple, typedLiteral, uniformTuple } from './schema-spelling.js';
import type { Finding, JsonSchema, Menu, MenuTool, Severity } from './types.js';
import { SEVERITY_RANK } from './types.js';
import { budget, fieldNames, hints, lostValue, witnesses, type Budget } from './witness.js';
import { editDistance } from './words.js';

export type ChangeClass = 'breaking' | 'minor' | 'notice';
export type Bump = 'major' | 'minor' | 'patch' | 'none';

export interface DiffFinding extends Finding {
  class?: ChangeClass;
  /** Every place one change was found, when it's reached from several (a shared definition, or several tools). */
  places?: string[];
  /**
   * Every tool the change was found in, when it's the same change in several
   * (same rule, same parameter path, same schema before and after). `tool` is
   * then left out. Counts are per change: one finding, however many tools.
   */
  tools?: string[];
}

interface DiffRule {
  severity: Severity;
  class?: ChangeClass;
}

/** Every diff rule, its default severity and what it means for semver. */
export const DIFF_RULES: Record<string, DiffRule> = {
  'diff/tool-removed': { severity: 'error', class: 'breaking' },
  'diff/tool-renamed': { severity: 'error', class: 'breaking' },
  'diff/param-removed': { severity: 'error', class: 'breaking' },
  'diff/param-required': { severity: 'error', class: 'breaking' },
  'diff/param-type': { severity: 'error', class: 'breaking' },
  'diff/enum-narrowed': { severity: 'error', class: 'breaking' },
  // A bound, pattern or uniqueness rule that turns away values the old schema took
  // (maximum 100 → 50, a minLength where there was none); relaxed is the reverse.
  'diff/constraint-tightened': { severity: 'error', class: 'breaking' },
  'diff/safety-hint': { severity: 'error', class: 'breaking' },
  'diff/tool-added': { severity: 'info', class: 'minor' },
  'diff/param-added': { severity: 'info', class: 'minor' },
  'diff/param-relaxed': { severity: 'info', class: 'minor' },
  'diff/enum-widened': { severity: 'info', class: 'minor' },
  'diff/type-widened': { severity: 'info', class: 'minor' },
  'diff/constraint-relaxed': { severity: 'info', class: 'minor' },
  'diff/description': { severity: 'info', class: 'notice' },
  'diff/param-dropped': { severity: 'info', class: 'notice' },
  'diff/schema-other': { severity: 'info', class: 'notice' },
  // What a tool returns (outputSchema), read from the other side: a result the new schema
  // allows and the old one ruled out. A warning: every call still works, and what may fail is
  // whatever was written against the old results.
  'diff/output-changed': { severity: 'warn', class: 'breaking' },
  'diff/output-added': { severity: 'info', class: 'minor' },
  'diff/param-default': { severity: 'info', class: 'notice' },
  // x-mcp-header (2026-07-28): a parameter mirrored into an Mcp-Param-* HTTP header,
  // added, removed or renamed. Callers don't change; proxies and WAFs routing on the
  // header do.
  'diff/x-mcp-header': { severity: 'info', class: 'notice' },
  // The new release's x-mcp-header makes Streamable HTTP clients drop the tool,
  // which the old one didn't. A warning, not breaking: a menu file doesn't say whether
  // the server is served over HTTP (stdio clients may ignore the annotation).
  'diff/x-mcp-header-invalid': { severity: 'warn', class: 'notice' },
  // Restructured ($ref, $defs) but accepts the same input: bytes and tokens changed.
  'diff/schema-equivalent': { severity: 'info', class: 'notice' },
  // Only the declared $schema dialect changed: one finding for the menu.
  'diff/schema-dialect': { severity: 'info', class: 'notice' },
  // additionalProperties: false removed (widens) or added (breaks callers sending extras).
  'diff/properties-opened': { severity: 'info', class: 'minor' },
  'diff/properties-closed': { severity: 'error', class: 'breaking' },
  'diff/annotations': { severity: 'info', class: 'notice' },
  // MCP Apps (ext-apps): _meta.ui.visibility without "model" keeps a tool out of the
  // agent's list on an Apps host, so losing "model" removes the tool for the agent.
  'diff/apps-visibility': { severity: 'error', class: 'breaking' },
  'diff/apps-visible': { severity: 'info', class: 'minor' },
  // The UI a tool names (_meta.ui.resourceUri) added, removed or moved: what an Apps
  // host renders changes; calls don't.
  'diff/apps-ui': { severity: 'info', class: 'notice' },
  // capabilities.extensions: an extension no longer declared is one clients stop using
  // (no UI, no tasks); a warning, since core calls go on working.
  'diff/extension-removed': { severity: 'warn', class: 'breaking' },
  'diff/extension-added': { severity: 'info', class: 'minor' },
  'diff/extension-settings': { severity: 'info', class: 'notice' },
  'diff/other': { severity: 'info', class: 'notice' },
  'diff/order': { severity: 'info', class: 'notice' },
  // A tool lost a parameter and gained a required one with a close name: likely a
  // rename. A hint next to the two breaking findings, not a change of its own.
  'diff/param-renamed': { severity: 'warn' },
  'diff/version-bump': { severity: 'warn' },
  'diff/version-backwards': { severity: 'warn' },
  // --release given: the server reported the same serverInfo.version in both releases.
  'diff/server-version-stale': { severity: 'info' },
  'diff/token-budget': { severity: 'error' },
  // Operations behind a search tool (snapshot --catalog). A search returns its top
  // matches, so one not found this time may be ranked out, not removed: a notice,
  // no bump. Changes to operations found in both runs use the rules above.
  'diff/catalog-missing': { severity: 'info' },
  'diff/catalog-added': { severity: 'info' },
  'diff/catalog-queries': { severity: 'info' },
  // snapshot --lists: prompts are called by name like tools, and resource templates are
  // the URIs clients read through. Concrete resources are data (files come and go):
  // counted, no bump. Only compared when both menus read the list.
  'diff/prompt-removed': { severity: 'error', class: 'breaking' },
  'diff/prompt-argument-required': { severity: 'error', class: 'breaking' },
  'diff/prompt-added': { severity: 'info', class: 'minor' },
  'diff/prompt-changed': { severity: 'info', class: 'notice' },
  'diff/resource-template-removed': { severity: 'error', class: 'breaking' },
  'diff/resource-template-added': { severity: 'info', class: 'minor' },
  'diff/resources': { severity: 'info', class: 'notice' },
  'diff/lists-unread': { severity: 'info' },
};

/** The tools a diff compares, after the ignore globs, and how they changed by name. */
export interface DiffTools {
  before: MenuTool[];
  after: MenuTool[];
  /** Each of `after`'s position in the newer menu as served, ignored tools included. */
  positions: number[];
  /** How many tools of the newer menu the ignore globs left out. */
  ignored: number;
  added: string[];
  removed: string[];
  renamed: { from: string; to: string }[];
}

/**
 * The tools diffMenus compares and how they changed: ignored tools leave the
 * comparison entirely, so they can't pair into a rename or show up as a reorder.
 * The HTML report shows the same.
 */
export function comparedTools(before: Menu, after: Menu, ignore?: string[]): DiffTools {
  const ignored = ignoreMatcher(ignore);
  const oldTools = before.tools.filter((t) => !ignored(t.name));
  const positions: number[] = [];
  const newTools = after.tools.filter((t, i) => !ignored(t.name) && positions.push(i) > 0);
  const oldNames = new Set(oldTools.map((t) => t.name));
  const newNames = new Set(newTools.map((t) => t.name));
  const renames = findRenames(oldTools.filter((t) => !newNames.has(t.name)), newTools.filter((t) => !oldNames.has(t.name)));
  const from = new Set(renames.map((r) => r.from.name));
  const to = new Set(renames.map((r) => r.to.name));
  return {
    before: oldTools,
    after: newTools,
    positions,
    ignored: after.tools.length - newTools.length,
    added: newTools.filter((t) => !oldNames.has(t.name) && !to.has(t.name)).map((t) => t.name),
    removed: oldTools.filter((t) => !newNames.has(t.name) && !from.has(t.name)).map((t) => t.name),
    renamed: renames.map((r) => ({ from: r.from.name, to: r.to.name })),
  };
}

export interface TokenChange {
  before: number;
  after: number;
  delta: number;
  /** Largest per-tool changes first. */
  tools: { name: string; before: number; after: number; delta: number }[];
}

/** Per class: how many changes (findings), and how many tools they touch. */
export type ClassCounts = Record<ChangeClass, { changes: number; tools: number }>;

export interface DiffResult {
  before: Menu['server'];
  after: Menu['server'];
  findings: DiffFinding[];
  tokens: TokenChange;
  /** Breaking, minor and notice changes: counted per change, with the tools they touch. */
  classes: ClassCounts;
  /** What the changes call for by semver: breaking → major, new → minor, other → patch. */
  suggestedBump: Bump;
  /**
   * The smallest bump the release line needs (with a release to check): the
   * suggested one, one step lower under 1.0.0 (npm's caret: ^0.2.3 accepts
   * 0.2.x), none under 0.1.0.
   */
  requiredBump?: Bump;
  actualBump?: Bump;
  /** When the actual bump is too small: the version to release instead (2.0.0). */
  releaseAs?: string;
  /** The versions the bump was checked against, and where they came from. */
  release?: { before: string; after: string; source: 'release' | 'server' };
  /** Why the bump wasn't checked although versions were given (calendar versions…). */
  bumpNotChecked?: string;
}

export interface DiffOptions {
  rules?: Record<string, Severity | 'off'>;
  ignore?: string[];
  tokenBudget?: number;
  /**
   * The release (artifact) versions: npm, a git tag. The server-reported
   * version (serverInfo.version) often isn't one (FINDINGS F5), so the bump is
   * only checked against it when serverVersionIsRelease is set.
   */
  release?: { before: string; after: string };
  serverVersionIsRelease?: boolean;
}

/**
 * A finding before settle. `place`, `head`, `tail`: where in the schema, and what
 * changed there, as the message's first clause and the rest (say, collapsePlaces).
 * `across`: how to say the same change found in several tools (groupAcrossTools).
 */
type Raw = {
  rule: string;
  tool?: string;
  message: string;
  detail?: string[];
  fix?: string;
  confidence?: 'unsure';
  place?: string;
  head?: string;
  tail?: string;
  group?: string;
  /** The schema the change is about, before and after (say). */
  node?: unknown;
  places?: string[];
  tools?: string[];
  across?: Across;
  /** Catalog operations: the search tool they were found behind. */
  behind?: string;
};

/** The same change in several tools, said once. */
interface Across {
  /** Equal for the same change in any tool. */
  key: string;
  /** The message for the tools it was found in ("25 of 29 tools", their names listed short). */
  say: (count: string, list: string, members: Raw[]) => string;
}

/**
 * In fixes: the release a breaking change should ship in. Resolved once the
 * versions are known (resolveFixes): "release it as 2.0.0", or "ship it in a
 * major release" when there are none to check.
 */
const BREAKING_RELEASE = '\u0000breaking-release\u0000';

export function diffMenus(before: Menu, after: Menu, options: DiffOptions = {}): DiffResult {
  freshPatterns();
  const raw: Raw[] = [];
  // x-mcp-header is 2026-07-28's: only a menu served on it has the annotation mean anything.
  const isModern = (m: Menu) => m.server.era === 'modern' || (m.server.protocolVersion ?? '') >= '2026-07-28';
  const modern = isModern(after);
  // A tool the old release already lost to a bad annotation isn't news; on a 2025 server it lost nothing.
  const headers = { headers: modern, oldHeaders: isModern(before) };
  const ignored = ignoreMatcher(options.ignore);
  const compared = comparedTools(before, after, options.ignore);
  const oldTools = compared.before;
  const newTools = compared.after;
  const oldByName = new Map(oldTools.map((t) => [t.name, t]));
  const newByName = new Map(newTools.map((t) => [t.name, t]));

  const removed = oldTools.filter((t) => !newByName.has(t.name));
  const added = newTools.filter((t) => !oldByName.has(t.name));
  const renames = compared.renamed.map((r) => ({ from: oldByName.get(r.from)!, to: newByName.get(r.to)! }));
  const renamedFrom = new Set(renames.map((r) => r.from.name));
  const renamedTo = new Set(renames.map((r) => r.to.name));

  for (const { from, to } of renames) {
    raw.push({
      rule: 'diff/tool-renamed',
      tool: to.name,
      message: `${code(from.name)} was renamed to ${code(to.name)} (same parameters). Agents, saved prompts and evals that call ${code(from.name)} now get an unknown-tool error.`,
      fix: `Keep ${code(from.name)} as an alias for one release, or ${BREAKING_RELEASE}.`,
    });
  }
  for (const t of removed.filter((t) => !renamedFrom.has(t.name))) {
    raw.push({
      rule: 'diff/tool-removed',
      tool: t.name,
      message: `${code(t.name)} was removed. Calls to it now fail with an unknown-tool error.`,
      fix: `Keep the removed tool (marked deprecated in its description) for one release, or ${BREAKING_RELEASE}.`,
      across: {
        key: 'diff/tool-removed',
        say: (count, list) => `${count} were removed: ${list}. Calls to them now fail with an unknown-tool error.`,
      },
    });
  }
  for (const t of added.filter((t) => !renamedTo.has(t.name))) {
    // A new tool HTTP clients drop on arrival.
    const lost = headerLoss(t, modern, undefined);
    if (lost) raw.push(lost);
    raw.push({
      rule: 'diff/tool-added',
      tool: t.name,
      message: `${code(t.name)} is new (~${fmt(t.tokens)} tokens, estimate).`,
      across: {
        key: 'diff/tool-added',
        say: (count, list, members) => `${count} are new (~${fmt(members.reduce((n, m) => n + (newByName.get(m.tool!)?.tokens ?? 0), 0))} tokens together, estimate): ${list}.`,
      },
    });
  }

  for (const t of newTools) {
    const old = oldByName.get(t.name);
    if (old) raw.push(...compareTool(old, t, headers));
  }
  for (const { from, to } of renames) {
    const unlike = unlikeResults(from, to);
    if (unlike) {
      raw.push({
        rule: 'diff/schema-other',
        tool: to.name,
        message: `${code(to.name)} returns few of the fields ${code(from.name)} did, so their results aren't compared.`,
        fix: `If it is the same tool under a new name, review its outputSchema by hand.`,
      });
    }
    const [a, b] = unlike ? [from, to].map((t) => ({ ...t, outputSchema: undefined })) : [from, to];
    raw.push(...compareTool(a, b, headers).filter((f) => f.rule !== 'diff/description' && f.rule !== 'diff/other'));
  }

  collapseDialects(raw);
  collapseMenuWide(raw);

  // A session's union menu is in unlock order, which no client was served: no order to compare.
  const unordered = before.from === 'session' || after.from === 'session';
  const moved = unordered ? [] : compareMenus(oldTools, newTools).filter((c) => c.kind === 'moved');
  if (moved.length) {
    const names = moved.map((m) => m.tool);
    raw.push({
      rule: 'diff/order',
      message: `The tool order changed: ${names.length === 1 ? `${code(names[0])} moved` : `${names.length} tools moved (${shortList(names)})`}. A new order rewrites the prompt cache once per deploy, so between releases it's only a notice; within a session it matters.`,
      ...(names.length > LIST_SHORT ? { detail: [`moved: ${names.join(', ')}`] } : {}),
    });
  }

  raw.push(...compareCatalogs(before.catalog, after.catalog, ignored));
  raw.push(...compareLists(before, after));
  raw.push(...compareExtensions(before, after));

  // Ignored tools leave the token counts and the budget too.
  // What the agent pays: app-only tools (MCP Apps) aren't in its list.
  const tokens = tokenChange(agentTools(oldTools), agentTools(newTools));
  if (options.tokenBudget !== undefined && tokens.after > options.tokenBudget) {
    const grew = tokens.tools.filter((t) => t.delta > 0).slice(0, 3);
    raw.push({
      rule: 'diff/token-budget',
      message: `The menu is ~${fmt(tokens.after)} tokens (estimate), ~${fmt(tokens.after - options.tokenBudget)} over the budget of ${fmt(options.tokenBudget)}. Every conversation that loads it pays that before its first message.`,
      fix: grew.length
        ? `Trim what grew most (${grew.map((t) => code(t.name)).join(', ')}), or raise tokenBudget in the config.`
        : 'Trim the longest tool descriptions, or raise tokenBudget in the config.',
    });
  }

  // Only what survives ignore and 'off' counts toward the bump. Settled once:
  // the bump and the reported findings come from the same list. Grouped after
  // settling, so an ignored tool is never listed in a group.
  const changes = groupAcrossTools(settle(raw, options), oldTools.length, newTools.length);
  const classes = classCounts(changes);
  const suggestedBump = bumpFor(changes.map((f) => f.class));
  const versionRaw: Raw[] = [];
  const release = options.release
    ? { ...options.release, source: 'release' as const }
    : options.serverVersionIsRelease && before.server.version && after.server.version
      ? { before: before.server.version, after: after.server.version, source: 'server' as const }
      : undefined;
  const actualBump = release ? versionBump(release.before, release.after) : undefined;
  const notChecked = release && !actualBump ? whyNotChecked(release.before, release.after) : undefined;
  if (release && notChecked === 'version went backwards') {
    versionRaw.push({
      rule: 'diff/version-backwards',
      message: `The ${release.source === 'server' ? 'server-reported' : 'release'} version went backwards (${release.before} → ${release.after}), so the bump can't be checked.`,
      fix: release.source === 'server' ? 'Pass the release versions with --release old..new.' : 'Pass --release as old..new, the older release first.',
    });
  }
  // The server reported one version across two releases (the filesystem server said
  // 0.2.0 for 19, F5; serbia-prices-mcp reports FastMCP's own 4.2.1): anything that
  // tracks the server by serverInfo.version sees no change. Only with release versions,
  // which say a release happened.
  const reported = before.server.version;
  if (options.release && options.release.before !== options.release.after && reported && reported === after.server.version && reported !== options.release.after) {
    versionRaw.push({
      rule: 'diff/server-version-stale',
      message: `The server reported version ${reported} in both releases (${options.release.before} → ${options.release.after}), so serverInfo.version isn't the release version: a client, registry or log that tracks the server by it sees no change.`,
      fix: "Report the release version in serverInfo.version (the package's own version, not the SDK's or the framework's default).",
    });
  }
  const required = release && actualBump ? requiredBump(suggestedBump, release.before) : undefined;
  const short = release && actualBump && required && BUMP_RANK[actualBump] < BUMP_RANK[required];
  if (short) versionRaw.push(bumpFinding(release, actualBump, required, suggestedBump, classes));
  resolveFixes(changes, release && required ? (short ? nextVersion(release.before, required) : 'enough') : undefined);

  return {
    before: before.server,
    after: after.server,
    findings: [...changes, ...settle(versionRaw, options)].map(finished).sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]),
    tokens,
    classes,
    suggestedBump,
    ...(required ? { requiredBump: required } : {}),
    ...(actualBump ? { actualBump } : {}),
    ...(short ? { releaseAs: nextVersion(release.before, required) } : {}),
    ...(release ? { release } : {}),
    ...(notChecked ? { bumpNotChecked: notChecked } : {}),
  };
}

/** A name or path as code: `click.pageId`. */
function code(s: string): string {
  return '`' + s + '`';
}

/** How many names a message lists before "… (+N)"; detail has them all. */
const LIST_SHORT = 6;

function shortList(names: string[]): string {
  return names.length <= LIST_SHORT ? names.join(', ') : `${names.slice(0, LIST_SHORT).join(', ')}, … (+${names.length - LIST_SHORT})`;
}

/** "25 of 29 tools", "all 29 tools", "3 operations behind `search`". */
function countPhrase(n: number, total: number, behind: string | undefined): string {
  if (behind) return `${n} operations behind ${code(behind)}`;
  return n === total && n > 2 ? `all ${n} tools` : total > n ? `${n} of ${total} tools` : `${n} tools`;
}

function acrossKey(f: DiffFinding): string | undefined {
  const r = f as Raw;
  return r.across && r.tool ? [f.severity, r.behind ?? '', r.across.key, f.fix ?? '', f.confidence ?? ''].join('\u0000') : undefined;
}

/**
 * The same change in several tools (the same rule, parameter path, and schema
 * before and after: `pageId` made required in 25 tools) as one finding that
 * lists them. Its tools go in `tools`, and in detail when there are more than a
 * message lists. "n of total": removals count against the old menu's tools.
 */
function groupAcrossTools(findings: DiffFinding[], oldTotal: number, newTotal: number): DiffFinding[] {
  const byKey = new Map<string, DiffFinding[]>();
  for (const f of findings) {
    const key = acrossKey(f);
    if (key !== undefined) byKey.set(key, [...(byKey.get(key) ?? []), f]);
  }
  const out: DiffFinding[] = [];
  for (const f of findings) {
    const key = acrossKey(f);
    const list = key === undefined ? undefined : byKey.get(key)!;
    if (!list || list.length < 2) {
      out.push(f);
      continue;
    }
    if (list[0] !== f) continue;
    const names = list.map((m) => m.tool!);
    const places = list.flatMap((m) => m.places ?? ((m as Raw).place ? [(m as Raw).place!] : []));
    const behind = (f as Raw).behind;
    // Removed tools are counted against the old menu (they're not in the new one);
    // everything else is about tools in the new menu.
    const total = f.rule === 'diff/tool-removed' ? oldTotal : newTotal;
    const { tool: _tool, ...first } = f;
    const detail = [...(f.detail ?? []), ...(names.length > LIST_SHORT ? [`${behind ? 'operations' : 'tools'}: ${names.join(', ')}`] : [])];
    out.push({
      ...first,
      message: (f as Raw).across!.say(countPhrase(names.length, total, behind), shortList(names), list as Raw[]),
      ...(detail.length ? { detail } : {}),
      tools: names,
      ...(places.length ? { places } : {}),
    });
    if (!detail.length) delete out[out.length - 1].detail;
  }
  return out;
}

function classCounts(findings: DiffFinding[]): ClassCounts {
  const c: ClassCounts = { breaking: { changes: 0, tools: 0 }, minor: { changes: 0, tools: 0 }, notice: { changes: 0, tools: 0 } };
  const tools: Record<ChangeClass, Set<string>> = { breaking: new Set(), minor: new Set(), notice: new Set() };
  for (const f of findings) {
    if (!f.class) continue;
    c[f.class].changes++;
    for (const t of f.tools ?? (f.tool ? [f.tool] : [])) tools[f.class].add(t);
  }
  for (const k of Object.keys(c) as ChangeClass[]) c[k].tools = tools[k].size;
  return c;
}

/** Fill in the release a breaking change should ship in: a version, or "a major release". */
function resolveFixes(findings: DiffFinding[], next: string | undefined): void {
  const phrase = next === 'enough' ? 'say so in the release notes' : next ? `release it as ${next}` : 'ship it in a major release';
  for (const f of findings) if (f.fix) f.fix = f.fix.split(BREAKING_RELEASE).join(phrase);
}

/** A finding without the fields only diff uses to build it. */
function finished(f: DiffFinding): DiffFinding {
  const { place: _p, head: _h, tail: _t, group: _g, node: _n, across: _a, behind: _b, ...rest } = f as DiffFinding & Raw;
  return rest;
}

const BUMP_WORD: Record<Bump, string> = { major: 'breaking changes', minor: 'new features', patch: 'other changes', none: 'no changes' };

/** The version bump is smaller than the changes call for: say by how much, and what to release instead. */
function bumpFinding(release: { before: string; after: string; source: 'release' | 'server' }, actual: Bump, required: Bump, suggested: Bump, classes: ClassCounts): Raw {
  const what = suggested === 'major' ? classes.breaking : suggested === 'minor' ? classes.minor : classes.notice;
  const changes = `${BUMP_WORD[suggested]} (${what.changes} change${what.changes === 1 ? '' : 's'}${what.tools ? ` in ${what.tools} tool${what.tools === 1 ? '' : 's'}` : ''})`;
  const whose = release.source === 'server' ? 'The server-reported version' : 'The release version';
  const v = parseSemver(release.before)!;
  const zero = v.nums[0] === 0 && required !== suggested
    ? ` Under 1.0.0 each step is one lower: npm's ^${release.before} accepts any ${v.nums[0]}.${v.nums[1]}.x, so breaking changes need a minor bump and new features a patch.`
    : '';
  const need = `${suggested === 'major' ? 'They need' : 'That needs'} a ${required} bump.${zero}`;
  return {
    rule: 'diff/version-bump',
    message:
      actual === 'none'
        ? `${whose} stayed ${release.after}, but the menu has ${changes}. ${need}`
        : `${release.before} → ${release.after} is a ${actual} bump, but the menu has ${changes}. ${need}`,
    fix:
      suggested === 'major'
        ? `Release it as ${nextVersion(release.before, required)}, or make the breaking changes compatible (each one's next step says how).`
        : `Release it as ${nextVersion(release.before, required)}.`,
  };
}

/** The first version after `version` with this bump. */
function nextVersion(version: string, bump: Bump): string {
  const v = parseSemver(version);
  if (!v) return 'the next version';
  const [M, m, p] = v.nums;
  return bump === 'major' ? `${M + 1}.0.0` : bump === 'minor' ? `${M}.${m + 1}.0` : bump === 'patch' ? `${M}.${m}.${p + 1}` : version;
}

/** The same $schema switch in several tools is one finding that names them (output schemas have `across` for that). */
function collapseDialects(raw: Raw[]): void {
  const groups = new Map<string, Raw[]>();
  for (const r of raw) if (r.rule === 'diff/schema-dialect' && r.detail) groups.set(r.detail[0], [...(groups.get(r.detail[0]) ?? []), r]);
  for (const [pair, list] of groups) {
    if (list.length < 2) {
      delete list[0].detail;
      continue;
    }
    const at = raw.indexOf(list[0]);
    for (const r of list) raw.splice(raw.indexOf(r), 1);
    const names = list.map((r) => r.tool!);
    raw.splice(at, 0, {
      rule: 'diff/schema-dialect',
      message: `${names.length} tools declare a different JSON Schema dialect ($schema ${pair}) and changed nothing else outside their parameters: most likely a schema generator upgrade. ${shortList(names)}.`,
      ...(names.length > LIST_SHORT ? { detail: [`tools: ${names.join(', ')}`] } : {}),
      tools: names,
    });
  }
}

/**
 * Findings that are one change made to the whole menu, found in several tools
 * (zod 4 dropping additionalProperties: false from every object; a refactor
 * across tools): one line naming the tools, every place in `places`.
 */
const MENU_WIDE: Record<string, { say: (tools: number, places: number) => string; fix?: string }> = {
  'diff/properties-opened': {
    say: (t, p) => `${t} tools now accept properties they don't list (additionalProperties: false removed at ${p} places). Most likely a schema generator upgrade: zod 4 writes nothing where zod 3 wrote false.`,
  },
  'diff/properties-closed': {
    say: (t, p) => `${t} tools now reject properties they don't list (additionalProperties: false added at ${p} places). Calls that send an extra property fail validation.`,
    fix: `Leave these objects open until a breaking release, or ${BREAKING_RELEASE}.`,
  },
  'diff/schema-equivalent': { say: (t) => `${t} tools were restructured or respelled ($ref, $defs, allOf, order, limits written another way) but accept the same input.` },
};

function collapseMenuWide(raw: Raw[]): void {
  for (const [rule, { say, fix }] of Object.entries(MENU_WIDE)) {
    // An output schema's say what they are about, and are joined by `across`.
    const list = raw.filter((r) => r.rule === rule && r.tool && !r.across?.key.startsWith(OF_RESULTS));
    if (list.length < 2) continue;
    const at = raw.indexOf(list[0]);
    for (const r of list) raw.splice(raw.indexOf(r), 1);
    const places = list.flatMap((r) => r.places ?? [r.place ?? r.tool!]);
    const names = list.map((r) => r.tool!);
    raw.splice(at, 0, {
      rule,
      message: `${say(list.length, places.length)} ${shortList(names)}.`,
      ...(names.length > LIST_SHORT ? { detail: [`tools: ${names.join(', ')}`] } : {}),
      ...(fix ? { fix } : {}),
      tools: names,
      places,
    });
  }
}

/**
 * How deep a schema is compared field by field, counting every object, array
 * items and union option on the way. 8 cut off a document schema's lists, tables
 * and quotes (block → items → option → fields → items → option → …) while its
 * paragraphs were compared, so one change read as an error at two places and
 * "review it" at four. Recursion is bounded by resolveRefs, not by this.
 */
const MAX_DEPTH = 64;

/** The tool's new x-mcp-header problem, if HTTP clients drop it now and didn't before (`old` undefined: nothing to compare, or a 2025 release). */
function headerLoss(t: MenuTool, headers: boolean, old: MenuTool | undefined): Raw | undefined {
  if (!headers) return undefined;
  const broken = headerFaults(t);
  if (!broken.length || (old && headerFaults(old).length)) return undefined;
  return {
    rule: 'diff/x-mcp-header-invalid',
    tool: t.name,
    message: `${code(t.name)}: an x-mcp-header annotation in this release breaks the spec's rules, so Streamable HTTP clients must leave the tool out of their menu. If the server is served over HTTP, ${code(t.name)} is gone for agents on those clients.`,
    detail: broken.map((f) => `${f.path}${typeof f.header === 'string' && f.header ? ` (x-mcp-header: "${f.header}")` : ''}: ${f.problem}`),
    fix: 'Fix the annotation before release: snapshot\'s spec/x-mcp-header says which rule it breaks.',
  };
}

/**
 * Compare one tool across releases. `headers`: check x-mcp-header validity, for a
 * 2026-07-28 menu's own tools (not operations behind a search tool, which no client
 * lists, and not a 2025 server, where the annotation means nothing). `results`: the
 * schemas are output schemas, swapped (compareOutput).
 */
function compareTool(old: MenuTool, t: MenuTool, { headers = false, oldHeaders = false, results = false }: { headers?: boolean; oldHeaders?: boolean; results?: boolean } = {}): Raw[] {
  const out: Raw[] = [];
  const name = t.name;

  // An annotation that makes HTTP clients drop the tool, new in this release (or new
  // because this release moved to 2026-07-28, where it starts to count).
  const lost = headerLoss(t, headers, oldHeaders ? old : undefined);
  if (lost) out.push(lost);

  if ((old.description ?? '') !== (t.description ?? '')) {
    const detail = textDiff(old.description ?? '', t.description ?? '');
    out.push({
      rule: 'diff/description',
      tool: name,
      message: `${code(name)}: the description changed. Agents read it to choose the tool and its arguments.`,
      detail,
      across: {
        key: `diff/description\u0000${digest(detail)}`,
        say: (count, list) => `The description changed the same way in ${count}: ${list}. Agents read it to choose the tool and its arguments.`,
      },
    });
  }

  // Compared by what they accept, not how they're spelled: a block moved into
  // $defs and referenced is the same schema.
  let ea = expandRefs(old.inputSchema);
  let eb = expandRefs(t.inputSchema);
  // A union of one at the root is its one option, unless the other version has several: then each is a union.
  const options = (s: JsonSchema | undefined) => Math.max(0, ...[s?.anyOf, s?.oneOf].map((l) => (Array.isArray(l) ? l.length : 0)));
  if (options(ea.schema) > 1 && options(eb.schema) === 0 && options(t.inputSchema) === 1) eb = expandRefs(t.inputSchema, undefined, false);
  else if (options(eb.schema) > 1 && options(ea.schema) === 0 && options(old.inputSchema) === 1) ea = expandRefs(old.inputSchema, undefined, false);
  // Too large to expand on either side: compare both as written, so an expanded
  // side isn't read against a $ref on the other ("object → any"), and say so.
  const expanded = ea.expanded && eb.expanded;
  // A schema generator upgrade moves `definitions` to `$defs` along with the dialect:
  // as written, every $ref reads as pointing somewhere else. Said once, as the dialect.
  const moved = !expanded && typeof old.inputSchema?.$schema === 'string' && typeof t.inputSchema?.$schema === 'string' && old.inputSchema.$schema !== t.inputSchema.$schema;
  const [oldRaw, newRaw] = moved ? [defsPool(old.inputSchema), defsPool(t.inputSchema)] : [old.inputSchema, t.inputSchema];
  const a = expanded ? ea.schema : oldRaw;
  const b = expanded ? eb.schema : newRaw;
  // The dialect itself is said below (diff/schema-dialect), not as a reason to look by hand.
  const unversioned = (x: JsonSchema | undefined) => { const { $schema: _s, ...rest } = (x ?? {}) as Record<string, unknown>; return rest; };
  if (!expanded && canonical(moved ? unversioned(oldRaw) : oldRaw) !== canonical(moved ? unversioned(newRaw) : newRaw)) {
    const which = ea.expanded ? 'the new input schema expands' : eb.expanded ? 'the old input schema expands' : 'the old and new input schemas expand';
    out.push({
      rule: 'diff/schema-other',
      tool: name,
      message: `${code(name)}: ${which} past ${fmt(MAX_EXPANDED_NODES)} nodes through ${ea.expanded || eb.expanded ? 'its' : 'their'} $refs, so both are compared as written, $defs entries by name. A $ref moved to another name reads as a change.`,
      fix: 'Review the changes reported for this tool by hand.',
    });
  }
  const oldEmpty = isEmptySchema(a);
  const newEmpty = isEmptySchema(b);
  if (oldEmpty || newEmpty) {
    if (canonical(a) !== canonical(b)) {
      const which = oldEmpty && newEmpty ? 'old and new input schemas are' : `${oldEmpty ? 'old' : 'new'} input schema is`;
      out.push({
        rule: 'diff/schema-other',
        tool: name,
        message: `${code(name)}: the ${which} empty or invalid (no type, no properties), so its parameter changes can't be classified.`,
        fix: newEmpty ? 'Check that the server still builds this schema: an empty one usually means a schema generator or SDK mismatch.' : 'Review its parameters by hand.',
        across: {
          key: `diff/schema-other\u0000empty\u0000${which}`,
          say: (count, list) => `In ${count}, the ${which.replace(/ is$/, 's are')} empty or invalid (no type, no properties), so parameter changes can't be classified: ${list}.`,
        },
      });
    }
    return out.concat(compareRest(old, t));
  }

  const found = out.length;
  const walk: Walk = { tool: name, out, asked: { answers: [], left: MAX_TRIALS, steps: MAX_STEPS, values: budget() }, memory: memory(), ...(expanded ? { open: [opener(old.inputSchema), opener(t.inputSchema)] as [Opener, Opener] } : {}), ...(results ? { results } : {}) };
  const [ownA, ownB] = canonical(a!.allOf) === canonical(b!.allOf) ? [a!, b!] : besideAllOf(a!, b!);
  compareObject(walk, name, ownA, ownB, 0);
  drain(walk);
  if (walk.memory!.dropped.length) compareDeeper(walk);
  proveBreaks(walk, withParts(a!), withParts(b!));
  if (expanded) neverSilent(walk, a!, b!);
  // Compared as written (too large to expand): the parameters hold $refs, so
  // what they point to is compared here, definition by definition, by name. A
  // narrowed enum inside one is still breaking.
  if (!expanded) {
    compareDefinitions(walk, name, oldRaw ?? {}, newRaw ?? {});
    drain(walk);
  }
  if (results) out.splice(found, out.length, ...asResults(name, out.slice(found), shownBy(walk, withParts(a!), withParts(b!))));
  collapsePlaces(out, found);
  const shell = (s: JsonSchema | undefined) => {
    // additionalProperties and the property counts are said by compareObject, as properties and required are: where it can read them.
    const { properties: _p, required: _r, $defs: _d, definitions: _df, additionalProperties: _ap, minProperties: _min, maxProperties: _max, ...rest } = (s ?? {}) as Record<string, unknown>;
    const reads = (k: string, v: unknown) => v === undefined || (k === 'required' ? Array.isArray(v) : Number.isInteger(v) && (v as number) >= 0);
    const unread = ['required', 'minProperties', 'maxProperties'].filter((k) => ![a, b].every((x) => reads(k, x?.[k])));
    return { ...rest, ...Object.fromEntries(unread.flatMap((k) => (s?.[k] === undefined ? [] : [[k, s[k]]]))) } as Record<string, unknown>;
  };
  const [sa, sb] = [shell(a), shell(b)];
  if (canonical(sa) !== canonical(sb)) {
    const { $schema: da, ...ra } = sa;
    const { $schema: db, ...rb } = sb;
    // Only the declared dialect: a schema generator upgrade (zod 3 → 4 moved
    // mongodb-mcp-server 3.0.0 from draft-07 to 2020-12 in every tool). Said once
    // for the menu, below.
    if (canonical(ra) === canonical(rb)) {
      const pair = `${show(da)} → ${show(db)}`;
      out.push({ rule: 'diff/schema-dialect', tool: name, message: `${code(name)}: the input schema declares a different JSON Schema dialect ($schema ${pair}), and nothing else outside its parameters changed.`, detail: [pair] });
    } else if (canonical(described(ra).rest) === canonical(described(rb).rest)) {
      out.push(sayText(name, described(ra).text, described(rb).text));
    } else {
      const keys = changedKeys(ra, rb);
      out.push({
        rule: 'diff/schema-other',
        tool: name,
        message: `${code(name)}: the input schema changed outside its parameters, in keywords toolmenu doesn't classify: ${keys}.`,
        fix: 'Review it: a new constraint on the whole input can reject calls that worked.',
        across: { key: `diff/schema-other\u0000shell\u0000${digest([ra, rb])}`, say: (count, list) => `The input schema changed the same way outside its parameters in ${count}, in keywords toolmenu doesn't classify (${keys}): ${list}.` },
      });
    }
  }
  // Never silent: the schemas differ, and nothing above says how. Spellings the
  // rules treat as one (a type as anyOf alternatives or a list) don't count.
  const respelled = canonical(a) === canonical(b) || (out.length === found && canonical(sortSets(a)) === canonical(sortSets(oldNames(b, walk.memory!.pairs))));
  if (expanded && out.length === found && !respelled && canonical(sameTypes(a)) !== canonical(sameTypes(b))) {
    out.push({ rule: 'diff/schema-other', tool: name, message: `${code(name)}: the input schema changed in a way toolmenu doesn't classify.`, fix: 'Review it by hand.' });
  }
  // Spelled differently, accepts the same: say so, so the refactor needs no review.
  // Only a union's options or a type list in another order: nothing to say.
  if (respelled && canonical(sameTypes(old.inputSchema)) !== canonical(sameTypes(t.inputSchema))) {
    const delta = countTokens(JSON.stringify(t.inputSchema ?? {})) - countTokens(JSON.stringify(old.inputSchema ?? {}));
    out.push({
      rule: 'diff/schema-equivalent',
      tool: name,
      message: `${code(name)}: the input schema was restructured or respelled ($ref, $defs, allOf, order, limits written another way) but accepts the same input: ${delta === 0 ? 'no change in size' : `~${fmt(Math.abs(delta))} tokens ${delta < 0 ? 'fewer' : 'more'}`} (estimate).`,
    });
  }
  // A generator upgrade switches both of a tool's schemas: said once.
  const both = out.some((r) => r.rule === 'diff/schema-dialect') && old.inputSchema?.$schema === (old.outputSchema as JsonSchema | null | undefined)?.$schema && t.inputSchema?.$schema === (t.outputSchema as JsonSchema | null | undefined)?.$schema;
  return out.concat(compareRest(old, t).filter((r) => !(both && r.rule === 'diff/schema-dialect')));
}

/** Which keywords differ between two schema fragments, with their values when short: `minProperties: (unset) → 1`. */
function changedKeys(a: Record<string, unknown>, b: Record<string, unknown>): string {
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => canonical(a[k]) !== canonical(b[k])).sort();
  const one = (k: string) => {
    const pair = `${show(a[k])} → ${show(b[k])}`;
    return pair.length <= 60 ? `${k} ${pair}` : k;
  };
  return keys.length > 5 ? `${keys.slice(0, 5).map(one).join(', ')}, and ${keys.length - 5} more` : keys.map(one).join(', ');
}

/** A schema with the lists whose order means nothing (enum, required) sorted, and its limits written one way. */
function sortSets(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(sortSets);
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(
    Object.entries(settledBounds(node as JsonSchema)).map(([k, v]) => {
      if (SCHEMA_MAPS.has(k) && v && typeof v === 'object' && !Array.isArray(v)) return [k, mapValues(v as Record<string, unknown>, sortSets)];
      if ((k === 'enum' || k === 'required') && Array.isArray(v)) return [k, [...v].sort((x, y) => (canonical(x) < canonical(y) ? -1 : 1))];
      return [k, DATA_KEYWORDS.has(k) ? v : sortSets(v)];
    }),
  );
}

/** A schema's text keywords besides description (title, examples, $comment), and the rest of it. */
function described(s: Record<string, unknown>): { text: Record<string, unknown>; rest: Record<string, unknown> } {
  const text: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s)) (DESCRIPTIVE.has(k) ? text : rest)[k] = v;
  return { text, rest };
}

/** The whole input's title or description changed: text, not a constraint. */
function sayText(tool: string, a: Record<string, unknown>, b: Record<string, unknown>): Raw {
  const keys = changedKeys(a, b);
  return {
    rule: 'diff/description',
    tool,
    message: `${code(tool)}: the input schema's own text changed (${keys}). It limits nothing a call can send.`,
    across: { key: `diff/description\u0000root\u0000${digest([a, b])}`, say: (count, list) => `The input schema's own text changed the same way (${keys}) in ${count}: ${list}. It limits nothing a call can send.` },
  };
}

/** A schema with every type written one way: `type: [sorted]`, for anyOf/oneOf type alternatives too. */
function sameTypes(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(sameTypes);
  if (!node || typeof node !== 'object') return node;
  const s = node as JsonSchema;
  // Name → schema maps: their keys are names, not keywords (a property called
  // `type` is a schema, not a type).
  const out: Record<string, unknown> = Object.fromEntries(
    Object.entries(s).map(([k, v]) => [k, SCHEMA_MAPS.has(k) && v && typeof v === 'object' && !Array.isArray(v) ? mapValues(v as Record<string, unknown>, sameTypes) : sameTypes(v)]),
  );
  const alternatives = typeAlternatives(s);
  if (alternatives) {
    delete out.anyOf;
    delete out.oneOf;
    out.type = [...new Set(alternatives)].sort();
    // The options' descriptions stay, as the node's (describedAs).
    const described = describedAs(s);
    if (described) out.description = described;
  } else if (typeof s.type === 'string' || (Array.isArray(s.type) && s.type.every((t) => typeof t === 'string'))) {
    out.type = [...new Set(Array.isArray(s.type) ? s.type : [s.type])].sort();
  }
  // A union accepts the same whatever order its options come in.
  for (const k of ['anyOf', 'oneOf'] as const) {
    if (Array.isArray(out[k])) out[k] = [...(out[k] as unknown[])].sort((x, y) => (canonical(x) < canonical(y) ? -1 : canonical(x) > canonical(y) ? 1 : 0));
  }
  return out;
}

/**
 * The schema with `definitions` spelled `$defs`: its entries moved into `$defs`, and
 * local `#/definitions/…` $refs pointing at `#/$defs/…`. The two are one place in a
 * JSON pointer's eyes, so this changes no meaning. Used where two schemas are compared
 * as written and their dialects differ.
 */
function defsPool(schema: JsonSchema | undefined): JsonSchema | undefined {
  if (!schema || typeof schema !== 'object') return schema;
  const rewrite = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(rewrite);
    if (!node || typeof node !== 'object') return node;
    return Object.fromEntries(
      Object.entries(node as Record<string, unknown>).map(([k, v]) => [k, k === '$ref' && typeof v === 'string' ? v.replace(/^#\/definitions\//, '#/$defs/') : rewrite(v)]),
    );
  };
  const { definitions, ...rest } = rewrite(schema) as Record<string, unknown>;
  if (!definitions || typeof definitions !== 'object') return rest as JsonSchema;
  return { ...rest, $defs: { ...(definitions as object), ...((rest.$defs as object | undefined) ?? {}) } } as JsonSchema;
}

/** `$defs` and `definitions` entries of two unexpanded schemas, compared by name. */
function compareDefinitions(w: Walk, name: string, oldS: JsonSchema, newS: JsonSchema): void {
  const list = (names: string[]) => [...names].sort((x, y) => x.localeCompare(y, 'en', { numeric: true })).slice(0, 8).join(', ') + (names.length > 8 ? `, and ${names.length - 8} more` : '');
  for (const pool of ['$defs', 'definitions'] as const) {
    const [a, b] = [(oldS[pool] ?? {}) as Record<string, JsonSchema>, (newS[pool] ?? {}) as Record<string, JsonSchema>];
    const removed = Object.keys(a).filter((k) => !Object.hasOwn(b, k));
    const added = Object.keys(b).filter((k) => !Object.hasOwn(a, k));
    // One line each for definitions only one side has: what refers to them is compared above.
    if (removed.length) {
      w.out.push({
        rule: 'diff/schema-other',
        tool: w.tool,
        message: `${code(name)}: ${pool} ${removed.length === 1 ? 'entry' : 'entries'} removed (${list(removed)}). The schema is too large to expand, so what referred to ${removed.length === 1 ? 'it' : 'them'} is compared by name only.`,
        fix: `Review the parameters that referred to ${removed.length === 1 ? 'it' : 'them'}.`,
      });
    }
    if (added.length) w.out.push({ rule: 'diff/schema-other', tool: w.tool, message: `${code(name)}: ${pool} ${added.length === 1 ? 'entry' : 'entries'} added (${list(added)}).` });
    for (const [k, def] of Object.entries(b)) {
      if (Object.hasOwn(a, k)) compareSchema(w, `${name}.${pool}.${k}`, a[k], def, 1);
    }
  }
}

/**
 * Every parameter nothing breaking was said of, tried on values: one that passed and now
 * fails is a breaking change, whatever the comparison read into the schemas.
 */
function proveBreaks(w: Walk, before: JsonSchema, after: JsonSchema): void {
  const spend = budget();
  const of = parameterOf(w.tool, before, after);
  // With what the patterns its name matches ask of it, where they can be run.
  const whole = (s: JsonSchema, p: string): JsonSchema => {
    const more = Object.entries((s.patternProperties ?? {}) as Record<string, JsonSchema>).filter(([pattern]) => matches(pattern, p)).map(([, v]) => asSchema(v));
    const own = asSchema(s.properties![p]);
    return more.length ? (unspelled({ allOf: [own, ...more] }) as JsonSchema) : own;
  };
  for (const p of Object.keys(before.properties ?? {})) {
    // A name no call could send.
    if (before.propertyNames !== undefined && passes(p, asSchema(before.propertyNames)) === false) continue;
    const schema = whole(before, p);
    const next = after.properties && Object.hasOwn(after.properties, p) ? whole(after, p) : undefined;
    if (!next || canonical(schema) === canonical(next)) continue;
    const at = `${w.tool}.${p}`;
    if (w.out.some((r) => r.tool === w.tool && DIFF_RULES[r.rule].class === 'breaking' && of(r.place) === p)) continue;
    const lost = lostValue(schema, next, w.open, spend);
    if (lost) say(w, 'diff/constraint-tightened', at, `: no longer lets through ${values([lost.value])}`, 'Calls that send it fail validation.', [schema, next], { fix: `Keep accepting it for one release, or ${BREAKING_RELEASE}.` });
  }
}

/** Whose finding is one at this place? The parameter with the longest name that fits: `filter[x]` may be one beside `filter`. */
function parameterOf(tool: string, ...schemas: JsonSchema[]): (place: string | undefined) => string | undefined {
  const names = [...new Set(schemas.flatMap((s) => Object.keys(s.properties ?? {})))].sort((a, b) => b.length - a.length);
  const known = new Map<string, string | undefined>();
  return (place) => {
    if (place === undefined) return undefined;
    if (!known.has(place)) {
      const rest = place.startsWith(`${tool}.`) ? place.slice(tool.length + 1) : undefined;
      known.set(place, rest === undefined ? undefined : names.find((n) => rest === n || (rest.startsWith(n) && /^[.[(]/.test(rest.slice(n.length)))));
    }
    return known.get(place);
  };
}

/** A parameter that changed, with nothing said of it: said as such, whatever else the tool's findings are. */
function neverSilent(w: Walk, before: JsonSchema, after: JsonSchema): void {
  const next = oldNames(after, w.memory!.pairs) as JsonSchema;
  const written = (s: unknown) => canonical(sortSets(sameTypes(s)));
  const of = parameterOf(w.tool, before, after);
  for (const [p, schema] of Object.entries(before.properties ?? {})) {
    if (!next.properties || !Object.hasOwn(next.properties, p) || written(schema) === written(next.properties[p])) continue;
    const at = `${w.tool}.${p}`;
    if (w.out.some((r) => r.tool === w.tool && of(r.place) === p)) continue;
    say(w, 'diff/schema-other', at, " changed in a way toolmenu doesn't classify", '', [schema, next.properties[p]], { fix: 'Review it by hand.' });
  }
}

/**
 * A break left out of a union, because another of its options takes the same values, may
 * stand where a recursive definition is used again deeper, with no such option beside it.
 */
function compareDeeper(w: Walk): void {
  for (const [ref, at] of w.memory!.refs) {
    const [a, b] = [w.open?.[0](ref), w.open?.[1](ref)];
    if (!a || !b) continue;
    const found: Raw[] = [];
    const own: Walk = { ...w, out: found, memory: memory() };
    compareSchema(own, at, a, b, 1);
    drain(own);
    const lost = found.find((r) => DIFF_RULES[r.rule].class === 'breaking' && !w.out.some((o) => o.tool === w.tool && o.rule === r.rule && o.head === r.head));
    if (lost) say(w, 'diff/schema-other', at, `: ${code(ref)} is used again here, and what it takes got narrower`, sentence(code(lost.place!) + lost.head!, lost.tail!), [a, b], { fix: 'Review it by hand: calls that nest that deep may stop working.' });
  }
}

/** Where a tool's schema comparison reports to. */
interface Walk {
  tool: string;
  out: Raw[];
  /** Fingerprint of the enclosing object schema, before and after (compareObject sets it). */
  scope?: string;
  /** How many "does this cover that?" comparisons this one is inside (coveredBy). */
  trial?: number;
  /** The answers so far, and how many more may be looked for. */
  asked?: { answers: WeakMap<object, WeakMap<object, boolean>>[]; left: number; steps: number; values: Budget };
  /** What a $ref left in the old or the new schema points to (a recursive definition). */
  open?: [Opener, Opener];
  /** What was met through $refs. A trial has its own. */
  memory?: Memory;
  /** The union being compared, for the places a trial names. */
  at?: string;
  /** Are these output schemas, the new one first (compareOutput)? */
  results?: boolean;
}

interface Memory {
  /** Pairs met through a $ref on either side, by name or fingerprint: each is compared once. */
  pairs: Map<string, [JsonSchema, JsonSchema]>;
  /** Those still to compare, nearest first. */
  queue: (() => void)[];
  /** A $ref both sides still hold at the same place (a recursive definition), with that place. */
  refs: Map<string, string>;
  /** Places where a break was left out, because another option of the union takes the same values there. */
  dropped: string[];
}

const memory = (refs = new Map<string, string>()): Memory => ({ pairs: new Map(), queue: [], refs, dropped: [] });

/** More pairs than this and the rest are for a person. */
const MAX_PAIRS = 2_000;

/** Compare what was met through $refs, and what's met in there. */
function drain(w: Walk): void {
  const queue = w.memory?.queue ?? [];
  for (let next = queue.shift(); next; next = queue.shift()) next();
}

/** The new schema with the definitions that were only renamed under their old names. */
function oldNames(node: unknown, pairs: Memory['pairs']): unknown {
  const names = new Map([...pairs.values()].flatMap(([a, b]) => (typeof a.$ref === 'string' && typeof b.$ref === 'string' ? [[b.$ref, a.$ref] as const] : [])));
  const walk = (n: unknown): unknown => {
    if (Array.isArray(n)) return n.map(walk);
    if (!n || typeof n !== 'object') return n;
    return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, k === '$ref' && typeof v === 'string' ? (names.get(v) ?? v) : walk(v)]));
  };
  return walk(node);
}

type Opener = Open;

const openedPlain = new WeakMap<object, JsonSchema>();

/** The definitions of a schema by $ref, each expanded once more. */
function opener(root: JsonSchema | undefined): Opener {
  const seen = new Map<string, JsonSchema | undefined>();
  return (ref) => {
    if (!seen.has(ref)) {
      // A definition reads as $defs whatever the schema called it (expandRefs).
      const found = [ref, ref.replace(/^#\/\$defs\//, '#/definitions/')].map((r) => expandRefs(root, r)).find((x) => x.expanded && x.schema && x.schema.$ref === undefined);
      seen.set(ref, found?.schema);
    }
    return seen.get(ref);
  };
}

/** A schema without the keywords that describe it but don't change what it accepts. */
function shape(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(shape);
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(
    Object.entries(node as Record<string, unknown>)
      .filter(([k]) => !limitsNothing(k))
      .map(([k, v]) => [k, SCHEMA_MAPS.has(k) && v && typeof v === 'object' && !Array.isArray(v) ? mapValues(v as Record<string, unknown>, shape) : shape(v)]),
  );
}

/** Keywords whose value maps names to schemas. */
const SCHEMA_MAPS = new Set(['properties', '$defs', 'definitions', 'patternProperties', 'dependentSchemas']);

function mapValues(map: Record<string, unknown>, f: (v: unknown) => unknown): Record<string, unknown> {
  return Object.fromEntries(Object.entries(map).map(([k, v]) => [k, f(v)]));
}

/** A short, stable fingerprint of a (canonical) value. */
function digest(value: unknown): string {
  return createHash('sha1').update(canonical(value ?? null)).digest('base64').slice(0, 16);
}

/**
 * A finding at a place in the schema, about `node` (the schema there, before and
 * after). The place and what changed are kept apart, so one change reached
 * through a shared definition at several places can be said once
 * (collapsePlaces). That takes the same rule and words, the same field name, the
 * same schema before and after, and the same enclosing object: two independent
 * `limit` parameters removed from different objects are two findings, while one
 * definition used at five places has the same enclosing object at all five.
 *
 * The message is `place` + `head` + "." + `tail`: "`click.pageId` is new and
 * required. Existing calls don't send it…". The same change in several tools
 * (the same path inside each, the same schema before and after, descriptions
 * aside) is said once for them all (groupAcrossTools): "`pageId` is new and
 * required in 25 of 29 tools: click, drag, … (+19). Existing calls…".
 */
function say(w: Walk, rule: string, place: string, head: string, tail: string, node: unknown, more: { detail?: string[]; groupAs?: string; fix?: string; confidence?: 'unsure' } = {}): void {
  const { detail, groupAs, fix, confidence } = more;
  // A trial is asked which rules it breaks, and prints nothing.
  if (w.trial) {
    w.out.push({ rule, tool: w.tool, message: '', place, head, tail, group: '', node, ...(detail ? { detail } : {}), ...(fix ? { fix } : {}) });
    return;
  }
  const field = place.replace(/(\[\]|\([^()]*(?:\([^()]*\)[^()]*)*\))+$/, '').split('.').pop();
  // groupAs: findings that are one change wherever they're found in the tool,
  // whatever the field (additionalProperties: false dropped from every object).
  const group = groupAs ?? [rule, head, tail, field, digest(node), w.scope ?? '', digest(detail)].join('\u0000');
  const rel = place.startsWith(w.tool) ? place.slice(w.tool.length).replace(/^\./, '') : place;
  w.out.push({
    rule,
    tool: w.tool,
    message: sentence(code(place) + head, tail),
    place,
    head,
    tail,
    group,
    node,
    ...(detail ? { detail } : {}),
    ...(fix ? { fix } : {}),
    ...(confidence ? { confidence } : {}),
    across: pathAcross(rule, rel, head, tail, node, detail),
  });
}

/** "`x` was removed." + " Calls that…" */
function sentence(head: string, tail: string, more = ''): string {
  return `${head}.${tail ? ' ' + tail : ''}${more ? ' ' + more : ''}`;
}

/** The same change at the same path inside several tools. */
function pathAcross(rule: string, rel: string, head: string, tail: string, node: unknown, detail: string[] | undefined, more = '', places = ''): Across {
  return {
    key: [rule, rel, head, tail, digest(shape(node)), digest(detail), places].join('\u0000'),
    say: (count, list) => sentence(`${rel ? code(rel) : rule === 'diff/output-changed' ? 'The result' : 'The input schema'}${head} in ${count}: ${list}`, tail, more),
  };
}

/** Values as code, at most eight: `news`, `d`, and 3 more. */
function values(list: unknown[]): string {
  const cut = (text: string) => (text.length > 200 ? `${text.slice(0, 60)}… (${fmt(text.length)} characters)` : text);
  const shown = list.slice(0, 8).map((v) => code(cut(typeof v === 'string' ? v : JSON.stringify(v))));
  return shown.join(', ') + (list.length > 8 ? `, and ${list.length - 8} more` : '');
}

/**
 * One object schema against its next version: which properties were removed,
 * added, or became required or optional; each one that's in both is compared by
 * compareSchema, under a path (`gen.body.text`).
 */
function compareObject(outer: Walk, path: string, wasS: JsonSchema, isS: JsonSchema, depth: number): void {
  const [oldS, newS] = [withParts(wasS), withParts(isS)];
  // Findings inside this object group only with findings inside one that accepts
  // the same (descriptions aside: a $ref with its own description is the same
  // definition).
  const w: Walk = { ...outer, scope: digest([shape(oldS), shape(newS)]) };
  const oldProps = oldS.properties ?? {};
  const newProps = newS.properties ?? {};
  const oldReq = new Set(requiredNames(oldS));
  const newReq = new Set(requiredNames(newS));
  const defaulted = (schema: JsonSchema) =>
    hasDefault(schema) ? ` It has a default (${show(schema.default)}), so the server may still accept calls without it, but clients that validate arguments won't.` : '';
  const requiredFix = (p: string, schema: JsonSchema, was: string) =>
    hasDefault(schema)
      ? `Take ${code(p)} out of required: its default already covers calls that leave it out.`
      : `${was} ${code(p)} optional and fall back to a default when it's missing, or ${BREAKING_RELEASE}.`;

  // Removing an optional parameter only breaks callers if the new schema rejects
  // unknown properties; otherwise calls that still send it stay valid.
  // Not where a pattern takes every name.
  const shut = (s: JsonSchema) => s.additionalProperties === false && !Object.keys((s.patternProperties ?? {}) as object).some(letsAllThrough);
  const closed = shut(newS);
  // additionalProperties: false removed, or added (absent, true and {} are one
  // spelling after expansion). zod 4 drops it from every object: one finding for
  // the tool (collapsePlaces), and one line for the menu (collapseMenuWide).
  const wasClosed = shut(oldS);
  if (wasClosed && !closed) {
    say(w, 'diff/properties-opened', path, ` now accepts properties it doesn't list (additionalProperties: false ${newS.additionalProperties === undefined ? 'removed' : 'replaced by a schema'})`, '', null, { groupAs: 'diff/properties-opened' });
  } else if (!wasClosed && closed) {
    say(w, 'diff/properties-closed', path, ` now rejects properties it doesn't list (additionalProperties: false ${oldS.additionalProperties === undefined ? 'added' : 'replaces a schema'})`, 'Calls that send an extra property fail validation.', null, {
      groupAs: 'diff/properties-closed',
      fix: `Leave it open until a breaking release, or ${BREAKING_RELEASE}.`,
    });
  }
  // What the properties it doesn't list may hold (a map: z.record, dict[str, int]).
  // Of a result: an object that lists its fields and says nothing of others, where a typed map was, is a notice as `additionalProperties: false` gone is.
  if (w.results && !wasClosed && !closed && oldS.additionalProperties === undefined && hasProperties(oldS) && !hasProperties(newS)) {
    if (newS.additionalProperties !== undefined && !takesAnything(asSchema(newS.additionalProperties))) say(w, 'diff/properties-closed', path, UNLISTED, '', undefined);
  } else if (!wasClosed && !closed && canonical(oldS.additionalProperties) !== canonical(newS.additionalProperties)) {
    if (!oldS.patternProperties && !newS.patternProperties) compareSchema(w, `${path}.*`, asSchema(oldS.additionalProperties ?? {}), asSchema(newS.additionalProperties ?? {}), depth + 1);
    // Which names additionalProperties speaks of is up to the patterns. Other patterns are said as a keyword that changed.
    else if (canonical(oldS.patternProperties) === canonical(newS.patternProperties)) say(w, 'diff/schema-other', path, ' changed what the properties no pattern names may hold', '', [oldS, newS], { fix: 'Review it by hand.' });
  }
  const has = (map: Record<string, JsonSchema>, p: string) => Object.hasOwn(map, p);
  // What a name not listed may hold: the schema of the pattern it matches, the map's, or anything.
  const unlisted = (s: JsonSchema, p: string) => {
    const named = Object.entries((s.patternProperties ?? {}) as Record<string, JsonSchema>).filter(([pattern]) => matches(pattern, p));
    return asSchema(named.length > 1 ? { allOf: named.map(([, v]) => v) } : (named[0]?.[1] ?? s.additionalProperties ?? {}));
  };
  // What a listed field may hold: its own schema, and that of every pattern its name matches.
  const field = (s: JsonSchema, p: string, own: JsonSchema): JsonSchema => {
    if (!s.patternProperties || !named(s, p)) return own;
    const both = unspelled({ allOf: [own, unlisted({ patternProperties: s.patternProperties } as JsonSchema, p)] }) as JsonSchema;
    return both.allOf ? own : both;
  };
  const isMap = (s: JsonSchema, p: string) => !takesNone(unlisted(s, p)) && !takesAnything(unlisted(s, p));
  // A field that was a key of the map before, or is one now: only what that costs a call.
  const asKey = (at: string, a: JsonSchema, b: JsonSchema) => {
    const trial: Walk = { ...w, out: [], ...(w.memory ? { memory: { ...w.memory, queue: [], pairs: new Map(w.memory.pairs) } } : {}) };
    compareSchema(trial, at, a, b, depth);
    drain(trial);
    w.out.push(...trial.out.filter((r) => DIFF_RULES[r.rule].class === 'breaking' || r.rule === 'diff/schema-other'));
  };
  // Does a pattern match this name? Undefined when one can't be run here (Python's `(?i)`).
  const named = (s: JsonSchema, p: string): boolean | undefined => {
    const answers = Object.keys((s.patternProperties ?? {}) as object).map((pattern) => matches(pattern, p));
    return answers.includes(true) ? true : answers.includes(undefined) ? undefined : false;
  };
  const unread = (at: string, s: JsonSchema) =>
    say(w, 'diff/schema-other', at, ": may be a name one of the object's patternProperties speaks of", "toolmenu can't run that pattern.", s.patternProperties, { fix: 'Review it by hand: compare the field with the schema of the pattern that matches its name.' });
  const gone = Object.keys(oldProps).filter((p) => !has(newProps, p));
  // No longer says which fields it has: any object, or a map. What a field held may still not fit the map.
  const free = depth > 0 && gone.length > 0 && !newS.properties && !closed && !newS.patternProperties && ![...oldReq].some((p) => newReq.has(p));
  if (free) {
    const names = `${gone.slice(0, 6).map(code).join(', ')}${gone.length > 6 ? `, and ${gone.length - 6} more` : ''}`;
    say(w, 'diff/schema-other', path, `: no longer says what fields it has (${names})`, 'Calls that send them stay valid, but the server may ignore them.', [oldS, newS], { fix: 'Check that the server still reads them.' });
    for (const p of gone) if (isMap(newS, p)) asKey(`${path}.${p}`, oldProps[p], unlisted(newS, p));
  }
  for (const p of free ? [] : gone) {
    // Now under a pattern that matches its name.
    const under = named(newS, p);
    if (under === undefined) {
      unread(`${path}.${p}`, newS);
      continue;
    }
    if (under) {
      if (oldReq.has(p) && !newReq.has(p)) say(w, 'diff/param-relaxed', `${path}.${p}`, ' was required and is now optional', '', oldProps[p]);
      compareSchema(w, `${path}.${p}`, field(oldS, p, oldProps[p]), unlisted(newS, p), depth);
      continue;
    }
    const fix = `Keep accepting ${code(p)} (marked deprecated) for one release, or ${BREAKING_RELEASE}.`;
    if (oldReq.has(p) && newReq.has(p) && !closed) {
      // Still asked for by name, no longer described.
      compareSchema(w, `${path}.${p}`, oldProps[p], unlisted(newS, p), depth);
    } else if (oldReq.has(p)) {
      say(w, 'diff/param-removed', `${path}.${p}`, ' was removed', `It was required, so every existing call sends it${closed ? ', and the object now rejects properties it doesn\'t list: those calls fail validation.' : ', and the server no longer reads it.'}`, oldProps[p], { fix });
      // Read as a result (compareOutput): a new field of a map, of another type than its values had.
      if (w.results && isMap(newS, p)) asKey(`${path}.${p}`, oldProps[p], unlisted(newS, p));
    } else if (closed) {
      say(w, 'diff/param-removed', `${path}.${p}`, ' (optional) was removed', 'The object rejects properties it doesn\'t list, so calls that still send it fail validation.', oldProps[p], { fix });
    } else {
      say(w, 'diff/param-dropped', `${path}.${p}`, ' (optional) was removed', 'Calls that still send it stay valid, but the server may ignore it.', oldProps[p]);
      if (isMap(newS, p)) asKey(`${path}.${p}`, oldProps[p], unlisted(newS, p));
    }
  }
  const fresh: string[] = [];
  // Fields new to an object that took any.
  const described: string[] = [];
  for (const [p, schema] of Object.entries(newProps)) {
    const at = `${path}.${p}`;
    const before = oldProps[p];
    if (!has(oldProps, p)) {
      if (oldReq.has(p) && !wasClosed) {
        // Asked for by name before, now described.
        if (!newReq.has(p)) say(w, 'diff/param-relaxed', at, ' was required and is now optional', '', [null, schema]);
        compareSchema(w, at, unlisted(oldS, p), schema, depth);
      } else if (newReq.has(p)) {
        fresh.push(p);
        say(w, 'diff/param-required', at, ' is new and required', `Existing calls don't send it, so they fail validation.${defaulted(schema)}`, schema, { fix: requiredFix(p, schema, 'Make') });
      } else {
        say(w, 'diff/param-added', at, ' is a new optional parameter', '', schema);
        if (named(oldS, p) === undefined) unread(at, oldS);
        else if (isMap(oldS, p)) asKey(at, unlisted(oldS, p), schema);
        // An open object took anything under that name: not every value it took fits now.
        else if (!wasClosed && !takesAnything(asSchema(schema)) && (w.trial || (depth > 0 && !Object.keys(oldProps).length && !oldS.patternProperties))) described.push(p);
      }
      continue;
    }
    if (!oldReq.has(p) && newReq.has(p)) {
      say(w, 'diff/param-required', at, ' was optional and is now required', `Calls that leave it out fail validation.${defaulted(schema)}`, [before, schema], { fix: requiredFix(p, schema, 'Keep') });
    } else if (oldReq.has(p) && !newReq.has(p)) say(w, 'diff/param-relaxed', at, ' was required and is now optional', '', [before, schema]);
    compareSchema(w, at, field(oldS, p, before), field(newS, p, schema), depth);
  }
  if (described.length) {
    const more = described.length > 6 ? `, and ${described.length - 6} more` : '';
    say(w, 'diff/schema-other', path, `: took any field, and now says what ${described.slice(0, 6).map(code).join(', ')}${more} may hold`, '', [oldS, newS], { fix: 'Review it by hand: a call that already sent a field by such a name may be refused.' });
  }
  // Required without being described under properties: a name the schema asks for all the same.
  for (const p of newReq) {
    if (!has(newProps, p) && !oldReq.has(p)) say(w, 'diff/param-required', `${path}.${p}`, " is now required, though the schema doesn't describe it", 'Calls that leave it out fail validation.', null, { fix: `Take ${code(p)} out of required, or ${BREAKING_RELEASE}.` });
  }
  for (const p of oldReq) {
    if (!has(newProps, p) && !has(oldProps, p) && !newReq.has(p)) say(w, 'diff/param-relaxed', `${path}.${p}`, ' was required and is now optional', '', null);
  }
  compareBounds(w, path, oldS, newS, ['object']);
  for (const [from, to] of likelyRenames(gone, fresh, oldProps, newProps)) {
    const [a, b] = [typeOf(oldProps[from]), typeOf(newProps[to])];
    const types = a === b ? (a ? `both ${a}` : 'both untyped') : `${a || 'any'} → ${b === 'array' ? `array of ${typeOf(newProps[to].items ?? {}) || 'any'}` : b || 'any'}`;
    say(w, 'diff/param-renamed', `${path}.${from}`, ` → ${code(to)} looks like a rename`, `${code(from)} was removed and ${code(to)} is new and required (${types}). Both stay breaking for existing calls.`, [oldProps[from], newProps[to]], {
      fix: `If it is a rename, accept ${code(from)} for one more release and treat it as ${code(to)}; either way, name the rename in the release notes.`,
      confidence: 'unsure',
    });
  }
}

/**
 * Removed parameters that look renamed to a new required one next to them: a
 * close name (case, separators, a plural, one or two letters) and the same
 * type, or an array of it. Only one-to-one: a name close to two others is no
 * guess.
 */
function likelyRenames(gone: string[], fresh: string[], oldProps: Record<string, JsonSchema>, newProps: Record<string, JsonSchema>): [string, string][] {
  const fits = (from: string, to: string) => closeNames(from, to) && sameKind(oldProps[from], newProps[to]);
  const pairs: [string, string][] = [];
  for (const from of gone) {
    const to = fresh.filter((n) => fits(from, n));
    if (to.length === 1 && gone.filter((g) => fits(g, to[0])).length === 1) pairs.push([from, to[0]]);
  }
  return pairs;
}

function closeNames(a: string, b: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[-_.\s]/g, '');
  const [x, y] = [norm(a), norm(b)];
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (long === `${short}s` || long === `${short}es` || (short.endsWith('y') && long === `${short.slice(0, -1)}ies`)) return true;
  if (short.length < 5) return false;
  return editDistance(x, y) <= (long.length >= 10 ? 2 : 1);
}

/** The same type, or one side an array of the other's type. */
function sameKind(a: JsonSchema, b: JsonSchema): boolean {
  const [x, y] = [typeOf(a), typeOf(b)];
  if (x === y) return true;
  if (y === 'array') return typeOf(b.items ?? {}) === x;
  if (x === 'array') return typeOf(a.items ?? {}) === y;
  return false;
}

/**
 * A schema as an object. JSON Schema allows `true` (anything) and `false` (nothing)
 * as a whole schema (`"items": true`, figma-mcp-rs); a broken server may send null or
 * a string. Those are wrapped, not dropped, so a change to them still shows.
 */
export function asSchema(node: unknown): JsonSchema {
  if (node === true) return {};
  if (node === false) return { not: {} };
  if (node && typeof node === 'object' && !Array.isArray(node)) return node as JsonSchema;
  return { 'x-toolmenu-not-a-schema': node } as JsonSchema;
}

/** Accepts no value at all: `false`, written as a schema, or a union of nothing its own type takes. */
function acceptsNothing(s: JsonSchema): boolean {
  if (canonical(s.not) === '{}') return true;
  const options = s.type === undefined ? undefined : unionOptions(s);
  return !!options?.length && options.every((o) => within(asSchema(o), typesOf({ type: s.type } as JsonSchema)) === undefined);
}

/** Accepts every value: no keyword that limits one, or an anyOf with such an option. */
function takesAnything(s: JsonSchema): boolean {
  const { anyOf, oneOf, ...rest } = undescribed(s);
  // A oneOf takes anything only when its one option does: two would both match.
  const open = (l: unknown, most = Infinity) => l === undefined || (Array.isArray(l) && l.length <= most && l.some((o) => takesAnything(asSchema(o))));
  return Object.keys(rest).every(limitsNothing) && open(anyOf) && open(oneOf, 1);
}

/** Any object at all: a type, and nothing that limits one. */
function anyObject(s: JsonSchema): boolean {
  const { type, ...rest } = undescribed(s);
  return (Array.isArray(type) ? type : [type]).includes('object') && Object.keys(rest).every((k) => limitsNothing(k) || (k === 'additionalProperties' && rest[k] === true) || ((k === 'properties' || k === 'required') && !Object.keys((rest[k] ?? {}) as object).length));
}

/** Is one of these an option any object fits, whatever this one asked for? */
const freeBeside = (o: JsonSchema, others: JsonSchema[]) => typesOf(o)?.join() === 'object' && others.some(anyObject);
const ANY_BESIDE = 'Another option of the union takes any object, so calls that send it still validate.';

/** A schema without an anyOf that has an option taking anything: only the keywords beside it say something. */
function withoutOpen(s: JsonSchema): JsonSchema {
  if (!Array.isArray(s.anyOf) || !s.anyOf.some((o) => takesAnything(asSchema(o)))) return s;
  const { anyOf: _a, ...rest } = s;
  return rest as JsonSchema;
}

/** A schema with every $ref left in it (a recursive one) taking anything, and without its text. */
function refsOpened(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(refsOpened);
  if (!node || typeof node !== 'object') return node;
  if ('$ref' in node) return {};
  return Object.fromEntries(
    Object.entries(node)
      .filter(([k]) => !DESCRIPTIVE.has(k))
      .map(([k, v]) => [k, DATA_KEYWORDS.has(k) ? v : SCHEMA_MAPS.has(k) && v && typeof v === 'object' && !Array.isArray(v) ? mapValues(v as Record<string, unknown>, refsOpened) : refsOpened(v)]),
  );
}

/** Keywords that turn values away without saying which: a limit that got tighter may take nothing they left. */
const UNNAMED = ['not', 'if', 'contains', 'propertyNames', 'dependentSchemas', 'dependentRequired', 'dependencies', 'allOf', 'unevaluatedItems', 'unevaluatedProperties'];

/** Bounds, pattern, multipleOf and uniqueness, for the value types both sides take (`types`: only these). */
function compareBounds(w: Walk, at: string, before: JsonSchema, after: JsonSchema, types: string[]): void {
  const changes = boundsChange(before, after, types);
  // One finding for what got tighter at this place, one for what got looser.
  for (const tighter of [true, false]) {
    const some = changes.filter((c) => c.tighter === tighter);
    if (!some.length) continue;
    const what = some.map((c) => c.what).join(', ');
    if (tighter && UNNAMED.some((k) => before[k] !== undefined)) {
      const limits = Object.fromEntries(['type', ...BOUND_KEYS].filter((k) => after[k] !== undefined).map((k) => [k, after[k]])) as JsonSchema;
      if (!lostValue(before, limits, w.open, (w.asked ??= { answers: [], left: MAX_TRIALS, steps: MAX_STEPS, values: budget() }).values, hints(before, after))) {
        unsure(w, at, `: ${what}`, [before, after]);
        continue;
      }
    }
    if (tighter) say(w, 'diff/constraint-tightened', at, `: ${what}`, `Calls that send ${some.map((c) => c.lost).join(', or ')} fail validation.`, [before, after], { fix: `Keep accepting what the old limit did for one release, or ${BREAKING_RELEASE}.` });
    else say(w, 'diff/constraint-relaxed', at, `: ${what}`, '', [before, after]);
  }
}

/**
 * One schema against its next version, anywhere in a tool: its type, allowed
 * values, bounds and description; array items, object fields and union options, each
 * compared the same way; and whatever's left, as one "review it". `at` is its
 * path, and the path nested fields hang off: `gen.rows[]` for array items,
 * `gen.block(kind="text")` for a union option, `gen.labels.*` for a map's values.
 */
function compareSchema(w: Walk, at: string, rawBefore: JsonSchema, rawAfter: JsonSchema, depth: number): void {
  const before = asSchema(rawBefore);
  const after = asSchema(rawAfter);
  // In a trial, each comparison comes off what the tool may spend.
  if (w.trial && w.asked && w.asked.steps-- <= 0) {
    say(w, 'diff/schema-other', at, ' refers to definitions further than toolmenu compares', '', undefined);
    return;
  }
  // Past the limit, a change is said as such, not passed off as an unclassified one.
  if (depth >= MAX_DEPTH) {
    if (canonical(sameTypes(before)) !== canonical(sameTypes(after))) {
      say(w, 'diff/schema-other', at, ` changed more than ${MAX_DEPTH} levels deep, below where toolmenu compares field by field`, '', [before, after], { fix: 'Review it by hand.' });
    }
    return;
  }
  if (acceptsNothing(before) !== acceptsNothing(after)) {
    if (acceptsNothing(before)) say(w, 'diff/type-widened', at, ' accepted no value and now does', '', [before, after]);
    else say(w, 'diff/param-type', at, ' no longer accepts any value', 'Calls that send it fail validation.', [before, after], { fix: `Restore the old type, or ${BREAKING_RELEASE}.` });
    return;
  }
  // A $ref left as one (a recursive definition) on one side only, or to another place: opened,
  // and the two compared, unless the other side is a union with that same $ref as an option.
  const holds = (u: JsonSchema, r: JsonSchema) => typeof r.$ref === 'string' && !!unionOf(u)?.some((o) => asSchema(o).$ref === r.$ref);
  if (typeof before.$ref === 'string' && before.$ref === after.$ref && !w.memory?.refs.has(before.$ref)) w.memory?.refs.set(before.$ref, at);
  if ((typeof before.$ref === 'string' || typeof after.$ref === 'string') && before.$ref !== after.$ref && !holds(before, after) && !holds(after, before)) {
    const pair = [before, after].map((s) => (typeof s.$ref === 'string' ? `${s.$ref} ${digest(undescribed({ ...s, $ref: undefined } as unknown as JsonSchema))}` : digest(s))).join('\u0000');
    const pairs = (w.memory ??= memory()).pairs;
    // Text beside the $ref is this place's own.
    const [ta, tb] = [before.description, after.description];
    if (typeof before.$ref === 'string' && typeof after.$ref === 'string' && ta !== tb) {
      say(w, 'diff/description', at, ': the description changed', 'Agents read it to fill in the value.', [before, after], { detail: textDiff(String(ta ?? ''), String(tb ?? '')) });
    }
    // Said where it was first met, or the same question met again inside.
    if (pairs.has(pair)) return;
    const inside = (s: JsonSchema, i: 0 | 1) => {
      if (typeof s.$ref !== 'string') return s;
      const target = w.open?.[i](s.$ref);
      const { $ref: _ref, ...own } = s;
      if (!target || Object.keys(own).length) return target && (unspelled(refMerged(target, own)) as JsonSchema);
      // The same object each time, so what was found out about it isn't asked again.
      if (!openedPlain.has(target)) openedPlain.set(target, unspelled(refMerged(target, own)) as JsonSchema);
      return openedPlain.get(target);
    };
    const [a, b] = [inside(before, 0), inside(after, 1)];
    if (a && b && pairs.size < MAX_PAIRS) {
      pairs.set(pair, [before, after]);
      w.memory.queue.push(() => {
        // Into the same list: what this one meets through a $ref is queued in turn, and reports there too.
        const from = w.out.length;
        compareSchema(w, at, a, b, 1);
        // Its text was compared where the definition was first reached.
        w.out.splice(from, Infinity, ...w.out.slice(from).filter((r) => r.rule !== 'diff/description'));
      });
      return;
    }
    const to = (s: JsonSchema) => (typeof s.$ref === 'string' ? code(s.$ref) : 'its own schema');
    say(w, 'diff/schema-other', at, ` changed from ${to(before)} to ${to(after)}, which toolmenu doesn't compare`, '', [before, after], { fix: 'Review it by hand: the new one may reject what the old one took.' });
    return;
  }
  // The same union on both sides, whatever overlaps in it: nothing changed here. Not past a $ref, whose definition may have.
  // Whether one covers the other, their text says nothing about.
  const text = (s: JsonSchema) => canonical(w.trial ? shape(undescribed(s)) : s);
  if ((unionOf(before) || before.allOf) && text(before) === text(after) && !canonical(before).includes('"$ref"')) return;
  // Fields beside a union that stayed as it was: a result is compared by them.
  const unions = (s: JsonSchema) => canonical([s.anyOf, s.oneOf]);
  if (w.results && unionOf(before) && unions(before) === unions(after) && hasProperties(before) && hasProperties(after)) {
    const [a, b] = [before, after].map(({ anyOf: _any, oneOf: _one, ...own }) => own as JsonSchema);
    if (typeOf(a) === typeOf(b)) return compareSchema(w, at, a, b, depth);
  }
  // Beside a union, a schema with an allOf is one option among others.
  if (canonical(before.allOf) !== canonical(after.allOf) && !unionOf(before) === !unionOf(after)) return compareAllOf(w, at, before, after, depth);
  const oldOptions = unionOf(before);
  const newOptions = unionOf(after);
  // anyOf/oneOf whose options are more than a type: zod's unions, discriminated
  // unions, and .nullable() on anything but a primitive. A side that isn't a union
  // is one option.
  const union = oldOptions !== undefined || newOptions !== undefined;
  // The values the old side lists, looked up one by one: what they are, their types say nothing more about.
  const listed = union ? undefined : allowedValues(before);
  const kept = union ? undefined : allowedValues(after);
  const refused = listed && !kept ? listed.filter((v) => passes(v, after) === false && passes(v, before) !== false) : [];
  const lostType = refused.some((v) => !ofType(v, typesOf(after)));
  const oldType = typeOf(before);
  const newType = typeOf(after);
  if (union && takesAnything(before) !== takesAnything(after)) {
    // The limits stand beside a union that takes anything: they changed, not the options.
    const limited = takesAnything(after) ? before : after;
    if (withoutOpen(limited) !== limited) return compareSchema(w, at, withoutOpen(before), withoutOpen(after), depth);
    const options = (s: JsonSchema) => {
      const labels = [...optionLabels(optionsOf(s), discriminator(optionsOf(s))).values()];
      return labels.slice(0, 8).map(code).join(', ') + (labels.length > 8 ? `, and ${labels.length - 8} more` : '');
    };
    const listed = Array.isArray(after.oneOf) ? (after.oneOf as JsonSchema[]).map(asSchema) : [];
    const any = listed.find(takesAnything);
    if (any && !takesAnything(after)) {
      // One option takes anything, so what the others take is taken twice.
      const others = optionLabels(listed.filter((o) => o !== any), undefined);
      say(w, 'diff/constraint-tightened', at, `: now a oneOf with an option that takes any value, so it refuses what the others take (${[...others.values()].slice(0, 8).map(code).join(', ')})`, 'A oneOf takes a value only when exactly one option does.', [before, after], { fix: 'Use anyOf.' });
    } else if (takesAnything(after)) say(w, 'diff/type-widened', at, ` now accepts any value, not only ${options(before)}`, '', [before, after]);
    else if (takesAnything(unspelled(refsOpened(after)) as JsonSchema)) {
      // A JSON value spelled out: an array of itself, an object of itself.
      say(w, 'diff/schema-other', at, ' accepted any value and now a union that refers back to itself, further than toolmenu follows', '', [before, after], { fix: 'Review it by hand: if every type is in the union, it still accepts any value.' });
    }
    else {
      say(w, 'diff/param-type', at, ` accepted any value and now only ${options(after)}`, 'Calls that send anything else fail validation.', [before, after], {
        fix: `Keep accepting other values for one release, or ${BREAKING_RELEASE}.`,
      });
    }
  } else if (union) {
    // The plain side's description is the node's, compared below, not an option's.
    // So are keywords only one of two unions has beside it.
    const alone = !(oldOptions && newOptions) || ownLimits(before) !== ownLimits(after);
    // A union that became one option of another (a pydantic field made optional) is that option:
    // a union among the other side's options that takes all this side does, or that this side
    // shares no option with the rest of.
    const nested = (s: JsonSchema) => (unionOptions(s) ?? []).map(asSchema).filter((o) => o.anyOf || o.oneOf);
    const whole = (s: JsonSchema, other: JsonSchema) => {
      const unions = nested(other);
      if (!unionOf(s) || !unions.length) return optionsOf(s, alone);
      if (s === before && (w.trial ?? 0) < 2 && coveredBy(w, undescribed(s), unions, depth)) return [undescribed(s)];
      if (nested(s).length) return optionsOf(s, alone);
      const theirs = new Set(optionsOf(other).map((o) => canonical(undescribed(o))));
      return optionsOf(s).some((o) => theirs.has(canonical(undescribed(o)))) ? optionsOf(s, alone) : [undescribed(s)];
    };
    const wider = compareUnion(w, at, whole(before, after), whole(after, before), depth, before, Array.isArray(before.oneOf) || Array.isArray(after.oneOf));
    compareOverlaps(w, at, before, after, depth, wider);
    // The other way: what two options took was refused, and gets through now.
    if (!w.trial && Array.isArray(before.oneOf) && !Array.isArray(after.oneOf) && Array.isArray(after.anyOf)) {
      const options = before.oneOf.map(asSchema);
      const kept = after.anyOf.some((o) => Array.isArray(asSchema(o).oneOf));
      if (!kept && options.length <= MAX_COVER && options.some((a, i) => options.slice(i + 1).some((b) => !disjoint(a, b)))) {
        say(w, 'diff/schema-other', at, ' was a oneOf and is now an anyOf', 'A value that two of its options take was refused, and may get through now.', [before, after], { fix: 'Check that the server handles a value that fits more than one option.' });
      }
    }
  } else {
    if (oldType !== newType && !(listed && (kept || !lostType))) {
      // Widening (boolean → boolean|string, object → any) accepts every call that
      // worked before; only a narrower or different type breaks callers.
      const pair = `${oldType || 'any'} → ${newType || 'any'}`;
      if (accepts(after, before)) say(w, 'diff/type-widened', at, ` now accepts more types: ${pair}`, '', [before, after]);
      else {
        // Only the types the new schema no longer takes: null|string → string loses null.
        const newTypes = new Set(typesOf(after) ?? []);
        const lost = [...new Set(typesOf(before) ?? [])].filter((t) => !newTypes.has(t) && !(t === 'integer' && newTypes.has('number'))).sort().join(' or ');
        say(w, 'diff/param-type', at, ` changed type: ${pair}`, `Calls that send ${lost ? `${article(lost)} ${lost}` : 'any other type'} fail validation.`, [before, after], {
          fix: oldType && newType ? `Accept both (${[...new Set([...oldType.split('|'), ...newType.split('|')])].join('|')}) for one release, or ${BREAKING_RELEASE}.` : `Restore the old type, or ${BREAKING_RELEASE}.`,
        });
      }
    }
    if (listed && !kept && !lostType && oldType !== newType && accepts(after, before)) say(w, 'diff/type-widened', at, ` now accepts more types: ${oldType || 'any'} → ${newType || 'any'}`, '', [before, after]);
    const e = enumChange(before, after);
    if (e) say(w, e.rule, at, e.head, e.tail, [before, after], e.fix ? { fix: e.fix } : {});
  }
  // Array items: compared like a parameter of their own (no items schema = any element).
  const isArray = (s: JsonSchema) => typesOf(s)?.includes('array') ?? false;
  const arrays = !union && !listed && isArray(before) && isArray(after);
  if (arrays) compareItems(w, at, before, after, depth + 1);
  // A union's options bring their own descriptions, compared pair by pair above.
  const own = (s: JsonSchema) => (typeof s.description === 'string' ? s.description : '');
  const [da, db] = union ? [own(before), own(after)] : [describedAs(before), describedAs(after)];
  if (da !== db) {
    say(w, 'diff/description', at, ': the description changed', 'Agents read it to fill in the value.', [before, after], { detail: textDiff(da, db) });
  }
  // An object on both sides, with fields, required names or a map's value schema on either.
  const isObject = (s: JsonSchema) => hasProperties(s) || (typesOf(s)?.includes('object') ?? false);
  const says = (s: JsonSchema) => hasProperties(s) || (Array.isArray(s.required) && s.required.length > 0) || s.additionalProperties !== undefined;
  const object = !union && !listed && isObject(before) && isObject(after) && (says(before) || says(after));
  if (object) compareObject(w, at, before, after, depth + 1);
  // What no rule above covers. A breaking type change already covers a reshaped
  // schema: no duplicate notice. A widened type can still bring new constraints.
  // A union against a plain schema is covered by its options entirely.
  // A default is the value a call that leaves the parameter out gets: said with both
  // values, not as an unclassified keyword (a date default built from the clock).
  const shown = (v: unknown) => (v === undefined ? '(none)' : JSON.stringify(v));
  if (canonical(before.default) !== canonical(after.default)) {
    say(w, 'diff/param-default', at, `: the default changed: ${shown(before.default)} → ${shown(after.default)}`, 'Calls that leave it out now get the new value.', [before, after], {
      fix: 'If the default is built from the clock or the environment, give a fixed one or none, and say in the description what an absent value means.',
    });
  }
  if ((before.deprecated === true) !== (after.deprecated === true)) {
    say(w, 'diff/description', at, after.deprecated === true ? ' is now marked deprecated' : ' is no longer marked deprecated', 'It limits nothing a call can send.', [before, after]);
  }
  // A header the parameter is mirrored into: who routes on it changes, not the call.
  const [ha, hb] = [before['x-mcp-header'], after['x-mcp-header']];
  if (canonical(ha) !== canonical(hb)) {
    const header = (v: unknown) => `Mcp-Param-${String(v)}`;
    const [head, tail] =
      ha === undefined
        ? [`: now mirrored into the ${header(hb)} HTTP header`, 'Proxies, load balancers and WAFs can route on it from this release.']
        : hb === undefined
          ? [`: no longer mirrored into the ${header(ha)} HTTP header`, 'Anything that routes on that header stops seeing it.']
          : [`: its HTTP header was renamed, ${header(ha)} → ${header(hb)}`, 'Routing rules that match the old header stop matching.'];
    say(w, 'diff/x-mcp-header', at, head, tail, [before, after], {
      ...(ha === undefined
        ? {}
        : { fix: hb === undefined ? `If a proxy, load balancer or WAF rule matches ${header(ha)}, change it before this release ships.` : `Update proxy, load balancer and WAF rules from ${header(ha)} to ${header(hb)} when this release ships.` }),
    });
  }
  // A union against a plain schema is covered by its options entirely.
  if (union && (!(oldOptions && newOptions) || ownLimits(before) !== ownLimits(after))) return;
  // Bounds, where they can be judged.
  const compatible = union || !!listed || oldType === newType || accepts(after, before);
  // Listed values that still stand, against everything else the new schema says.
  const standing = (listed ?? []).filter((v) => passes(v, before) !== false).filter((v) => !kept || kept.some((k) => canonical(k) === canonical(v)));
  if (compatible && listed) {
    const { type: _t, enum: _e, const: _c, ...limits } = after as Record<string, unknown>;
    const lost = lostType ? [] : standing.filter((v) => passes(v, kept ? limits : after) === false);
    if (lost.length) say(w, 'diff/constraint-tightened', at, `: its limits no longer let through ${values(lost)}`, `Calls that send ${lost.length === 1 ? 'it' : 'them'} fail validation.`, [before, after], { fix: `Keep accepting ${lost.length === 1 ? 'it' : 'them'} for one release, or ${BREAKING_RELEASE}.` });
    // Listed all along, and now let through too.
    const gained = kept ? listed.filter((v) => passes(v, before) === false && passes(v, after) === true) : [];
    if (gained.length) say(w, 'diff/constraint-relaxed', at, `: its limits now let through ${values(gained)}`, '', [before, after]);
  } else if (compatible && !union && !kept) {
    // Limits that gave way to a list of values: the list says what's taken (enumChange).
    compareBounds(w, at, before, after, object ? ['string', 'number', 'array'] : ['string', 'number', 'array', 'object']);
  }
  const [textBefore, textAfter] = [described(residual(before) as Record<string, unknown>).text, described(residual(after) as Record<string, unknown>).text];
  if (canonical(textBefore) !== canonical(textAfter)) {
    const keys = [...new Set([...Object.keys(textBefore), ...Object.keys(textAfter)])].filter((k) => canonical(textBefore[k]) !== canonical(textAfter[k])).sort();
    say(w, 'diff/description', at, `: the ${keys.join(' and ')} changed`, 'It limits nothing a call can send.', [before, after], { detail: textDiff(textOf(textBefore, keys), textOf(textAfter, keys)) });
  }
  // What boundsChange judged isn't unclassified; what it couldn't (a pattern swapped for another) still is.
  // Every keyword can be read off listed values, unless one of them can't be told.
  const judged = union ? new Set<string>() : !compatible ? new Set(idle(before, after)) : !listed ? new Set(kept ? [...BOUND_KEYS, 'format'] : [...bounds(before, after), ...idle(before, after)]) : new Set([...BOUND_KEYS, 'format', 'items', 'prefixItems', 'additionalItems', 'properties', 'required', 'additionalProperties'].filter((k) => after[k] === undefined || standing.every((v) => passes(v, { [k]: after[k] }) !== undefined)));
  const rest = (s: JsonSchema) => {
    const r = described(residual(s, { object, items: arrays, union }) as Record<string, unknown>).rest;
    delete r.default;
    delete r['x-mcp-header'];
    delete r.deprecated;
    for (const k of judged) delete r[k];
    // A label takes nothing away from what an option covers.
    if (w.trial) for (const k of Object.keys(r)) if (limitsNothing(k)) delete r[k];
    return r;
  };
  if ((union || !!listed || oldType === newType || accepts(after, before)) && canonical(rest(before)) !== canonical(rest(after))) {
    say(w, 'diff/schema-other', at, ` changed in keywords toolmenu doesn't classify: ${changedKeys(rest(before), rest(after))}`, '', [before, after], {
      fix: 'Review it: a tighter constraint (a lower maximum, a new pattern or format) rejects calls that met the old one.',
    });
  }
}

/**
 * An allOf that couldn't be folded in, and changed (`if`/`then` rules): that part is for a
 * person. The rest of the schema is compared as ever, but for what a changed part speaks
 * of too: a field that moved into one wasn't removed.
 */
function compareAllOf(w: Walk, at: string, before: JsonSchema, after: JsonSchema, depth: number): void {
  const [a, b] = besideAllOf(before, after);
  compareSchema(w, at, a, b, depth);
  say(w, 'diff/schema-other', at, ` changed in keywords toolmenu doesn't classify: ${changedKeys({ allOf: before.allOf }, { allOf: after.allOf })}`, '', [before, after], {
    fix: 'Review it: a tighter constraint (a lower maximum, a new pattern or format) rejects calls that met the old one.',
  });
}

/** An object whose fields also hold what the parts of its allOf always ask of them. */
function withParts(s: JsonSchema): JsonSchema {
  if (!Array.isArray(s.allOf) || !hasProperties(s)) return s;
  const parts = (x: JsonSchema): JsonSchema[] => (Array.isArray(x.allOf) ? x.allOf.map(asSchema).flatMap((p) => [p, ...parts(p)]) : []);
  const said = parts(s);
  const fields = Object.entries(s.properties!).map(([p, field]) => {
    const more = said.filter((x) => x.properties && Object.hasOwn(x.properties, p)).map((x) => x.properties![p]);
    return [p, more.length ? unspelled({ allOf: [field, ...more] }) : field];
  });
  return { ...s, properties: Object.fromEntries(fields) as JsonSchema['properties'] };
}

/** Both schemas without their allOf, and without what a changed part of it speaks of. */
function besideAllOf(before: JsonSchema, after: JsonSchema): [JsonSchema, JsonSchema] {
  const parts = (s: JsonSchema) => (Array.isArray(s.allOf) ? s.allOf.map(asSchema) : []);
  const [a, b] = [parts(before), parts(after)].map((l) => new Map(l.map((p) => [canonical(p), p])));
  const changed = [...a, ...b].filter(([k]) => !a.has(k) || !b.has(k)).map(([, p]) => p);
  const speaksOf = (p: JsonSchema): string[] => [
    ...Object.keys(p.properties ?? {}),
    ...requiredNames(p),
    ...[p.anyOf, p.oneOf, p.allOf, p.then, p.else].flat().flatMap((o) => (o && typeof o === 'object' ? speaksOf(o as JsonSchema) : [])),
  ];
  const names = new Set(changed.flatMap(speaksOf));
  const keys = new Set(['allOf', ...changed.flatMap((p) => Object.keys(p)).filter((k) => k !== 'properties' && k !== 'required' && k !== 'default' && !DESCRIPTIVE.has(k))]);
  const types = [typesOf(before), typesOf(after)];
  const own = (s: JsonSchema, i: 0 | 1): JsonSchema => {
    const out = Object.fromEntries(Object.entries(s).filter(([k]) => !keys.has(k))) as JsonSchema;
    if (hasProperties(s)) {
      out.properties = Object.fromEntries(Object.entries(withParts(s).properties!).filter(([p]) => !names.has(p) || after.additionalProperties === false || [before, after].every((x) => Object.hasOwn(x.properties ?? {}, p))));
    }
    if (Array.isArray(s.required)) out.required = s.required.filter((p) => !names.has(p));
    const type = types[i] ?? (unionOf(before) || unionOf(after) ? undefined : types[1 - i]);
    if (type && !unionOf(s)) out.type = type as JsonSchema['type'];
    return out;
  };
  return [own(before, 0), own(after, 1)];
}

/** Two arrays' items: a tuple's places one by one, then the rest. */
function compareItems(w: Walk, at: string, before: JsonSchema, after: JsonSchema, depth: number): void {
  const places = (s: JsonSchema) => (Array.isArray(s.prefixItems) ? (s.prefixItems as JsonSchema[]) : []);
  const [a, b] = [places(before), places(after)];
  const [was, is] = [limit(before, 'maxItems'), limit(after, 'maxItems')];
  const tuples = Math.max(a.length, b.length);
  const rest = (s: JsonSchema) => (s.items ?? {}) as JsonSchema;
  // Past the last one either side takes there's nothing to compare: how many it takes is said below.
  for (let i = 0; i < Math.min(tuples, was, is); i++) compareSchema(w, `${at}[${i}]`, a[i] ?? rest(before), b[i] ?? rest(after), depth);
  if (!tuples || (was > tuples && is > tuples)) return compareSchema(w, `${at}[]`, rest(before), rest(after), depth);
  // maxItems says it itself where it changed (compareBounds).
  if (was === is || boundsChange(before, after, ['array']).some((c) => c.what.startsWith('maxItems'))) return;
  if (is < was) say(w, 'diff/constraint-tightened', at, `: now takes at most ${is} item${is === 1 ? '' : 's'}`, `Calls that send more fail validation.`, [before, after], { fix: `Keep accepting more for one release, or ${BREAKING_RELEASE}.` });
  else say(w, 'diff/constraint-relaxed', at, `: now takes more than ${was} item${was === 1 ? '' : 's'}`, '', [before, after]);
}

/** The changed text keywords as one string: a lone title as it is, the rest as JSON. */
function textOf(text: Record<string, unknown>, keys: string[]): string {
  return keys.map((k) => (text[k] === undefined ? '' : typeof text[k] === 'string' ? (text[k] as string) : JSON.stringify(text[k]))).filter(Boolean).join(' · ');
}

/**
 * A schema as a list of union options, when the other side is a union: its own
 * anyOf/oneOf options if it has any (one option, or type-only ones, included),
 * else itself, without its description (that's the node's, compared as the
 * node's), as the one option.
 */
function optionsOf(s: JsonSchema, alone = false): JsonSchema[] {
  const known = optionLists[alone ? 1 : 0].get(s);
  if (known) return known;
  const all = unionOptions(s)?.map(asSchema);
  // `type: string` beside the union: an option's null is taken by nothing.
  const real = all?.map((o) => within(o, typesOf({ type: s.type } as JsonSchema))).filter((o) => o !== undefined);
  const options = real?.length ? real : all;
  const out = options && options.length > 0 ? options.map((o) => beside(s, o, alone)).flatMap((o) => (Array.isArray(o.type) && !unionOf(o) ? byType(o) : [o])) : byType(undescribed(s));
  optionLists[alone ? 1 : 0].set(s, out);
  return out;
}

/** An option with only what these types, its node's own, let through. Undefined when that's nothing. */
function within(o: JsonSchema, types: string[] | undefined): JsonSchema | undefined {
  if (!types || typeof o.$ref === 'string') return o;
  const listed = allowedValues(o);
  if (listed) {
    const kept = listed.filter((v) => ofType(v, types));
    if (kept.length === listed.length) return o;
    if (!kept.length) return undefined;
    const { const: _c, type: _t, ...rest } = o as Record<string, unknown>;
    return { ...rest, enum: kept } as JsonSchema;
  }
  const own = typesOf(o);
  if (!own) return o;
  const kept = own.flatMap((t) => (types.includes(t) || (t === 'integer' && types.includes('number')) ? [t] : t === 'number' && types.includes('integer') ? ['integer'] : []));
  if (!kept.length) return undefined;
  return kept.join() === own.join() ? o : ({ ...o, type: kept.length === 1 ? kept[0] : kept } as JsonSchema);
}

/** Asked again and again for the same union, and answers about an option are kept by object. */
const optionLists = [new WeakMap<object, JsonSchema[]>(), new WeakMap<object, JsonSchema[]>()];

/**
 * An option with what the union's own node says too: the type, and, next to a schema with
 * no union to hold the same keywords against (`alone`), everything else.
 */
function beside(s: JsonSchema, o: JsonSchema, alone: boolean): JsonSchema {
  if (!alone) return s.type !== undefined && o.type === undefined && typeof o.$ref !== 'string' ? { type: s.type, ...o } : o;
  // OpenAPI's discriminator names the field that tells the options apart: the union's, not an option's.
  const { anyOf: _a, oneOf: _o, discriminator: _d, ...own } = undescribed(s) as Record<string, unknown>;
  return Object.keys(own).length ? (unspelled({ ...o, allOf: [...(Array.isArray(o.allOf) ? o.allOf : []), own] }) as JsonSchema) : o;
}

/** Does a union say more beside its options than a type and a text? */
function ownLimits(s: JsonSchema): boolean {
  const { anyOf: _a, oneOf: _o, type: _t, discriminator: _d, ...own } = undescribed(s) as Record<string, unknown>;
  return Object.keys(own).some((k) => !limitsNothing(k));
}

/** A schema with a list of types as one per type. */
function byType(s: JsonSchema): JsonSchema[] {
  // `type: [string, null], maxLength: 5` against anyOf [{string, maxLength: 5}, {null}]: one
  // option per type, each with the keywords that mean something for it.
  const types = Array.isArray(s.type) ? [...new Set(s.type)] : [];
  if (types.length < 2 || !types.every((t) => t in TYPE_KEYWORDS)) return [s];
  const others = (t: string) => new Set(Object.entries(TYPE_KEYWORDS).flatMap(([k, words]) => (k === t || words === TYPE_KEYWORDS[t] ? [] : words)));
  const listed = allowedValues(s);
  const taken = types.filter((t) => !listed || listed.some((v) => ofType(v, t)));
  return (taken.length ? taken : types).map((t) => {
    const drop = others(t);
    const own = Object.fromEntries(Object.entries(t === types[0] ? s : undescribed(s)).filter(([k]) => !drop.has(k)));
    const values = Array.isArray(own.enum) ? own.enum.filter((v) => jsonTypes(v).includes(t)) : undefined;
    // null's one value says no more than its type.
    if (t === 'null') delete own.enum;
    return { ...own, type: t, ...(values && t !== 'null' ? { enum: values } : {}) } as JsonSchema;
  });
}

const NUMERIC = ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf'];
/** The keywords that only mean something for one type. */
const TYPE_KEYWORDS: Record<string, string[]> = {
  string: ['minLength', 'maxLength', 'pattern', 'format', 'contentEncoding', 'contentMediaType'],
  integer: NUMERIC,
  number: NUMERIC,
  array: ['items', 'prefixItems', 'additionalItems', 'minItems', 'maxItems', 'uniqueItems', 'contains'],
  object: ['properties', 'required', 'additionalProperties', 'patternProperties', 'propertyNames', 'minProperties', 'maxProperties', 'dependentRequired', 'dependentSchemas'],
  boolean: [],
  null: [],
};

/** The JSON Schema types a value has: 1 is an integer and a number. */
function jsonTypes(v: unknown): string[] {
  if (v === null) return ['null'];
  if (Array.isArray(v)) return ['array'];
  if (typeof v === 'number') return Number.isInteger(v) ? ['integer', 'number'] : ['number'];
  return [typeof v];
}

/**
 * What a schema says about itself: its description, or, for a type written as
 * anyOf/oneOf alternatives, the descriptions its options carry. Sentry writes a
 * nullable string as anyOf [{type: string, description}, {type: null}]; a
 * description moved from the option to the node is the same one.
 */
function describedAs(s: JsonSchema): string {
  const own = typeof s.description === 'string' ? s.description : '';
  if (!typeAlternatives(s)) return own;
  // Its own text and its options', each once: a change to either is seen, even
  // when the field has a description of its own (review of #15, sentry-both).
  const texts = [own, ...((s.anyOf ?? s.oneOf) as JsonSchema[]).map((o) => (typeof o.description === 'string' ? o.description : ''))].filter(Boolean);
  return [...new Set(texts)].join(' ');
}

/** A oneOf where a value one option lists is taken by another too, so it's refused: more than the sum of its options. */
const clashing = new WeakMap<object, boolean>();
function clashes(oneOf: unknown): boolean {
  if (!Array.isArray(oneOf)) return false;
  const known = clashing.get(oneOf);
  if (known !== undefined) return known;
  const options = oneOf.map(asSchema);
  // What an option lists, or the options it's made of do.
  const listed = (o: JsonSchema): unknown[] => allowedValues(o) ?? [o.anyOf, o.oneOf].flatMap((l) => (Array.isArray(l) ? l.flatMap((x) => listed(asSchema(x))) : []));
  const yes = options.some((o) => listed(o).some((v) => passes(v, o) === true && options.some((x) => x !== o && passes(v, x) === true)));
  clashing.set(oneOf, yes);
  return yes;
}

/** The options of an anyOf/oneOf that isn't just a list of types. */
function unionOf(s: JsonSchema): JsonSchema[] | undefined {
  const options = unionOptions(s);
  if (!options || options.length === 0 || typeAlternatives(s)) return undefined;
  return options;
}

/**
 * anyOf/oneOf options, with an option that is itself only a union (a $ref to
 * one, expanded: Notion's `parent` is anyOf [parentRequest, string], and
 * parentRequest is anyOf of objects) flattened into its options: the same values
 * are accepted either way.
 */
function unionOptions(s: JsonSchema): JsonSchema[] | undefined {
  const options = (s.anyOf ?? s.oneOf) as unknown;
  if (!Array.isArray(options)) return undefined;
  return (options as JsonSchema[]).flatMap((o) => {
    const inner = o && typeof o === 'object' ? ((o.anyOf ?? o.oneOf) as unknown) : undefined;
    const pure = Array.isArray(inner) && Object.keys(o).every((k) => k === 'anyOf' || k === 'oneOf' || limitsNothing(k));
    return pure && !clashes(o.oneOf) ? (unionOptions(o) ?? [o]) : [o];
  });
}

/**
 * A schema with the spellings that accept the same input written one way, the ones
 * schema generators switch between (zod 3 → 4 did both in chrome-devtools-mcp
 * 1.9.0 → 1.10.1, 61 "review it"s): `additionalProperties: {}` is `true`, and an
 * integer's `maximum: 2^53 − 1` / `minimum: −(2^53 − 1)` (zod 4 adds them to every
 * `.int()`) exclude nothing a call can send.
 */
function unspelled(node: unknown, fold = true): unknown {
  if (Array.isArray(node)) return node.map((n) => unspelled(n));
  if (!node || typeof node !== 'object') return node;
  const s = node as Record<string, unknown>;
  const out: Record<string, unknown> = Object.fromEntries(
    Object.entries(s).map(([k, v]) => [k, DATA_KEYWORDS.has(k) ? v : SCHEMA_MAPS.has(k) && v && typeof v === 'object' && !Array.isArray(v) ? mapValues(v as Record<string, unknown>, unspelled) : unspelled(v)]),
  );
  // additionalProperties absent, true and {} all allow any extra property: written
  // as absent. false stays (compareObject says when it comes or goes).
  const a = out.additionalProperties;
  if (a === true || (a && typeof a === 'object' && !Array.isArray(a) && Object.keys(a).length === 0)) delete out.additionalProperties;
  // {not: {}} takes nothing, as false does.
  else if (takesNone(a)) out.additionalProperties = false;
  // Every name matches: the map's values (TypeBox writes a record `{"^(.*)$": …}`).
  const byName = out.patternProperties as Record<string, unknown> | undefined;
  if (byName && typeof byName === 'object' && Object.keys(byName).length === 1 && !Object.keys((out.properties ?? {}) as object).length && letsAllThrough(Object.keys(byName)[0])) {
    out.additionalProperties = Object.values(byName)[0];
    delete out.patternProperties;
    if (takesAnything(asSchema(out.additionalProperties))) delete out.additionalProperties;
  }
  // Property names are strings anyway (zod 4 adds this to z.record).
  const names = out.propertyNames as Record<string, unknown> | undefined;
  if (names && typeof names === 'object' && Object.keys(names).length === 1 && names.type === 'string') delete out.propertyNames;
  // draft-04: `exclusiveMinimum: true` opens the minimum beside it.
  for (const [open, closed] of [['exclusiveMinimum', 'minimum'], ['exclusiveMaximum', 'maximum']]) {
    if (typeof out[open] !== 'boolean') continue;
    const at = out[open] && typeof out[closed] === 'number' ? out[closed] : undefined;
    delete out[open];
    if (at === undefined) continue;
    delete out[closed];
    out[open] = at;
  }
  const integer = s.type === 'integer' || (Array.isArray(s.type) && s.type.includes('integer'));
  if (integer && out.maximum === Number.MAX_SAFE_INTEGER) delete out.maximum;
  if (integer && out.minimum === Number.MIN_SAFE_INTEGER) delete out.minimum;
  // allOf: [X] is X (pydantic wrapped every $ref with a description that way until 2.9),
  // and a union of literals is an enum (z.union([z.literal("a"), z.literal("b")])).
  return everyType(uniformTuple(typedLiteral(literalUnion(mergePlainParts(mergeAllOf(fold ? onlyOption(tuple(out)) : tuple(out)))))));
}

/** A schema without what belongs to the node (its text, default and header), for comparing it as one option among others. */
function undescribed(s: JsonSchema): JsonSchema {
  return Object.fromEntries(Object.entries(s).filter(([k]) => !DESCRIPTIVE.has(k) && k !== 'default' && k !== 'x-mcp-header')) as JsonSchema;
}

/**
 * A union's options, paired old with new (pairOptions), each pair compared like
 * any schema. An option gone is breaking; a new one widens.
 */
function compareUnion(outer: Walk, at: string, oldOptions: JsonSchema[], newOptions: JsonSchema[], depth: number, before: JsonSchema, one = false): JsonSchema[] {
  // Findings about the union, and inside its options, group by the union itself:
  // one union definition shared by fields of different objects (a heading's
  // content and a table cell's) is one change, whatever the objects around it.
  const w: Walk = { ...outer, at, scope: digest([shape(oldOptions), shape(newOptions)]) };
  const d = discriminator(oldOptions);
  const key = d && d === discriminator(newOptions) ? d : undefined;
  // Each option against each: what a trial spends grows with them.
  if (w.trial && w.asked) w.asked.steps -= Math.floor((oldOptions.length * newOptions.length) / 4);
  const { pairs, gone, fresh } = pairOptions(oldOptions, newOptions, key);
  // Values an option took may still be taken by another one (integer, beside number): then
  // nothing is lost. A discriminator's options never overlap, so they aren't asked.
  const covered = (o: JsonSchema, by: JsonSchema[], from = w) => key === undefined && (w.trial ?? 0) < 2 && by.length <= MAX_COVER && coveredBy(from, o, by, depth);
  const back = opening(w, 1, 0);
  const oldLabels = optionLabels(oldOptions, key);
  const newLabels = optionLabels(newOptions, key);
  for (const o of gone) {
    if (covered(o, newOptions)) {
      w.memory?.dropped.push(at);
      if (!w.trial && freeBeside(o, newOptions)) say(w, 'diff/schema-other', at, `: no longer lists the ${code(oldLabels.get(o)!)} option`, ANY_BESIDE, o, { fix: 'Check that the server still handles it.' });
      continue;
    }
    // Of a result, asResults asks it, and of the option's items too.
    if (!w.results && tried(w, before, o, newOptions) === 'kept') {
      unsure(w, at, `: the ${code(oldLabels.get(o)!)} option is written another way`, [o, newOptions]);
      continue;
    }
    say(w, 'diff/param-type', at, `: no longer accepts the ${code(oldLabels.get(o)!)} option`, 'Calls that send it fail validation.', o, { fix: `Keep accepting that option for one release, or ${BREAKING_RELEASE}.` });
  }
  for (const o of fresh) if (!covered(o, oldOptions, back)) say(w, 'diff/type-widened', at, ` now also accepts ${article(newLabels.get(o)!)} ${code(newLabels.get(o)!)} option`, '', o);
  const wider = [...fresh];
  for (const [prev, next] of pairs) {
    const k = newLabels.get(next)!;
    const from = w.out.length;
    // With what it reaches through $refs, so another option can cover that too.
    const own: Walk = w.memory ? { ...w, memory: { ...w.memory, queue: [], pairs: new Map(w.memory.pairs) } } : w;
    compareSchema(own, `${at}(${k})`, prev, next, depth + 1);
    drain(own);
    const breaks = (r: Raw) => DIFF_RULES[r.rule].class === 'breaking';
    // Values another option of the old union listed: nothing new gets through.
    if (allowedValues(next)?.every((v) => passes(v, before, w.open?.[0]) === true)) w.out.splice(from, Infinity, ...w.out.slice(from).filter((r) => r.rule !== 'diff/enum-widened'));
    // A field added to a closed option is a call it refused; to an open one, a narrower option.
    if (w.out.slice(from).some((r) => WIDER.has(r.rule) || (r.rule === 'diff/param-added' && prev.additionalProperties === false))) wider.push(next);
    // An option that lost its fields and takes any object now doesn't make up for them itself.
    if (w.out.slice(from).some(breaks) && covered(prev, anyObject(next) && !anyObject(prev) ? newOptions.filter((o) => o !== next) : newOptions)) {
      w.memory?.dropped.push(at);
      const narrower = w.trial || !freeBeside(prev, newOptions.filter((o) => o !== next)) ? [] : w.out.slice(from).filter(breaks);
      w.out.splice(from, Infinity, ...w.out.slice(from).filter((r) => !breaks(r)));
      // What changed is still said, and why it breaks no call.
      for (const r of narrower) say(w, 'diff/schema-other', r.place ?? at, r.head ?? ' changed', ANY_BESIDE, r.node, { ...(r.detail ? { detail: r.detail } : {}), fix: 'Check that the server still handles what the option took.' });
      // What it took is still taken; what it takes now may be new, and only the dropped finding said it changed.
      wider.push(next);
      if (!covered(next, oldOptions, back)) say(w, 'diff/type-widened', at, ` now also accepts ${article(k)} ${code(k)} option`, '', next);
      // A oneOf refuses what two options take: where they overlapped, the value may get through now.
      else if (one) say(w, 'diff/schema-other', at, `: the ${code(k)} option changed where another oneOf option takes the same values`, '', [prev, next], { fix: 'Review it by hand: a oneOf refuses a value two options take.' });
    } else if (w.out.slice(from).some(breaks) && allowedValues(prev) && tried(w, before, prev, newOptions) === 'kept') {
      w.out.splice(from, Infinity, ...w.out.slice(from).filter((r) => !breaks(r)));
      unsure(w, at, `: the values of the ${code(k)} option are listed another way`, [prev, newOptions]);
    } else for (const [pair, both] of own.memory?.pairs ?? []) w.memory?.pairs.set(pair, both);
  }
  return wider;
}

/** Values one option of `whole` took, tried on the new ones: 'lost' when one is refused, 'kept' when none is, 'none' when there was nothing to try. */
function tried(w: Walk, whole: JsonSchema, option: JsonSchema, by: JsonSchema[]): 'lost' | 'kept' | 'none' {
  const spend = (w.asked ??= { answers: [], left: MAX_TRIALS, steps: MAX_STEPS, values: budget() }).values;
  const after = { anyOf: by } as JsonSchema;
  // One another option of a oneOf took too was refused.
  const own = allowedValues(option)?.filter((v) => passes(v, option) !== false) ?? witnesses(option, hints(option, after), w.open?.[0], spend, fieldNames(whole));
  const values = own.filter((v) => passes(v, whole, w.open?.[0], spend) !== false);
  const answers = values.map((v) => passes(v, after, w.open?.[1], spend));
  if (answers.includes(false)) return 'lost';
  // Built values it can't look up (a definition it couldn't open) show nothing.
  if (!allowedValues(option) && answers.includes(undefined)) return 'none';
  return (values.length || allowedValues(option)) && spend.left > 0 ? 'kept' : 'none';
}

/** What reads as a break, and no value tried shows. */
function unsure(w: Walk, at: string, head: string, node: unknown): void {
  say(w, 'diff/schema-other', at, head, 'No value toolmenu tried is refused, and it can\'t tell for all of them.', node, { fix: 'Review it by hand: the new schema may reject what the old one took.' });
}

/** One schema twice, their text aside. */
const same = (a: JsonSchema, b: JsonSchema) => a === b || plainText(a) === plainText(b);
const plainTexts = new WeakMap<object, string>();
const writtenTexts = new WeakMap<object, string>();
/** canonical(), kept: for definitions that are asked about again and again. */
function written(s: JsonSchema | undefined): string | undefined {
  if (!s) return undefined;
  let text = writtenTexts.get(s);
  if (text === undefined) writtenTexts.set(s, (text = canonical(s)));
  return text;
}
/** A schema without its text, as one string: asked for the same options again and again. */
function plainText(s: JsonSchema): string {
  let text = plainTexts.get(s);
  if (text === undefined) plainTexts.set(s, (text = canonical(shape(undescribed(s)))));
  return text;
}

/** What says a schema takes values it didn't. */
const WIDER = new Set(['diff/constraint-relaxed', 'diff/enum-widened', 'diff/type-widened', 'diff/param-relaxed', 'diff/param-dropped', 'diff/properties-opened']);

/** Can no value be taken by both? True only where it's certain. */
function disjoint(a: JsonSchema, b: JsonSchema, depth = 0): boolean {
  for (const [x, y] of [[a, b], [b, a]]) {
    const listed = allowedValues(x);
    if (listed) return listed.every((v) => passes(v, y) === false);
  }
  if (depth > 4 || typeof a.$ref === 'string' || typeof b.$ref === 'string') return false;
  for (const [x, y] of [[a, b], [b, a]]) {
    if (unionOptions(x)?.length && optionsOf(x).every((o) => disjoint(o, y, depth + 1))) return true;
  }
  const [s, t] = [typesOf(a), typesOf(b)];
  if (s && t && !s.some((x) => t.some((y) => x === y || (/^(number|integer)$/.test(x) && /^(number|integer)$/.test(y))))) return true;
  if (apart(a, b)) return true;
  if (!hasProperties(a) || !hasProperties(b) || s?.join() !== 'object' || t?.join() !== 'object') return false;
  const [p, q] = [requiredNames(a), requiredNames(b)];
  const lacks = (o: JsonSchema, names: string[]) => o.additionalProperties === false && !o.patternProperties && names.some((n) => !Object.hasOwn(o.properties!, n));
  if (lacks(a, q) || lacks(b, p)) return true;
  return p.some((n) => q.includes(n) && Object.hasOwn(a.properties!, n) && Object.hasOwn(b.properties!, n) && disjoint(asSchema(a.properties![n]), asSchema(b.properties![n]), depth + 1));
}

/** Unions with more options than this aren't searched for one option covering another. */
const MAX_COVER = 40;

/**
 * Is every value `option` takes taken by one of `by`? Answered by comparing the two as if
 * one became the other: nothing breaking, and nothing to review by hand. Listed values
 * are looked up one at a time, since different options may take them; so are the values of
 * an object's required field (@sentry/mcp-server split one option's `stage` list over two).
 */
function coveredBy(w: Walk, option: JsonSchema, by: JsonSchema[], depth: number): boolean {
  const level = w.trial ?? 0;
  const asked = (w.asked ??= { answers: [], left: MAX_TRIALS, steps: MAX_STEPS, values: budget() });
  const answers = (asked.answers[level] ??= new WeakMap());
  const fits = (o: JsonSchema) =>
    by.some((b) => {
      if (takesAnything(b) || (anyObject(b) && typesOf(o)?.every((t) => t === 'object')) || holdsMore(o, b)) return true;
      if (!mayCover(o, b)) return false;
      const known = answers.get(o)?.get(b);
      if (known !== undefined) return known;
      if (asked.left-- <= 0) return false;
      const settle = (yes: boolean) => {
        if (!answers.has(o)) answers.set(o, new WeakMap());
        answers.get(o)!.set(b, yes);
        return yes;
      };
      const trial: Walk = { tool: w.tool, out: [], trial: level + 1, asked, memory: memory(w.memory?.refs), ...(w.open ? { open: w.open } : {}) };
      compareSchema(trial, w.at ?? w.tool, o, b, depth + 1);
      drain(trial);
      const covers = !trial.out.some((r) => DIFF_RULES[r.rule].class === 'breaking' || NOT_COVER.has(r.rule));
      // Tried on values too: a "yes" is what lets a break go unsaid.
      return settle(covers && !lostValue(o, b, w.open, asked.values));
    });
  // A range split over several options: 1 to 5, and 6 up.
  if (rangesCover(option, by)) return true;
  const listed = allowedValues(option)?.filter((v) => passes(v, option) !== false);
  if (!listed || listed.length > MAX_COVER) {
    // A union for an option: each of its own may be covered by another.
    return fits(option) || splits(option).some((parts) => parts.every(fits)) || (!!unionOf(option) && optionsOf(option, true).every((o) => o !== option && coveredBy(w, o, by, depth + 1)));
  }
  return listed.every((v) => by.some((b) => passes(v, b) === true) || (by.some((b) => passes(v, b) === undefined) && fits(oneValue(option, v))));
}

/** How many comparisons one tool may spend on options covering options. Past it, an option counts as not covered. */
const MAX_TRIALS = 5_000;
/** And how many schemas those may compare: definitions that name each other are met again in every one. */
const MAX_STEPS = 5_000;

/** The walk with $refs looked up in the old (0) or the new (1) schema, for each of its two sides. */
const opening = (w: Walk, a: 0 | 1, b: 0 | 1): Walk => (w.open ? { ...w, open: [w.open[a], w.open[b]] } : w);

/** Could `b` take all `o` does? No, at a glance, when a type, a required name or a fixed value rules it out. */
function mayCover(o: JsonSchema, b: JsonSchema): boolean {
  if (typeof o.$ref === 'string' || typeof b.$ref === 'string' || unionOf(o) || unionOf(b)) return true;
  if (typesOf(b) && !allowedValues(o) && !accepts(b, o)) return false;
  if (!Array.isArray(b.required) || !hasProperties(o) || !hasProperties(b)) return true;
  const has = new Set(Array.isArray(o.required) ? o.required : []);
  return b.required.every((p) => {
    if (!has.has(p)) return false;
    const [x, y] = [fixedValue(o.properties![p]), fixedValue(b.properties![p])];
    return x === undefined || y === undefined || canonical(x) === canonical(y);
  });
}

/** Keywords that read others beside them: the same one may say something else in another schema. */
const READS_OTHERS = new Set(['additionalProperties', 'items', 'additionalItems', 'contains', 'if', 'then', 'else', 'unevaluatedItems', 'unevaluatedProperties', '$ref']);

/** Does `o` say all that `b` does, and maybe more? Then `b` takes whatever `o` does. A keyword for types `o` doesn't take says nothing to it. */
function holdsMore(o: JsonSchema, b: JsonSchema): boolean {
  const types = typesOf(o);
  const idleHere = (k: string) => {
    const readers = Object.keys(TYPE_KEYWORDS).filter((t) => TYPE_KEYWORDS[t].includes(k));
    return !!types && readers.length > 0 && !types.some((t) => readers.includes(t));
  };
  return Object.entries(undescribed(b)).every(([k, x]) => limitsNothing(k) || idleHere(k) || (!READS_OTHERS.has(k) && o[k] !== undefined && canonical(o[k]) === canonical(x)));
}

/** Not breaking, but not covering either: unknown, or an open object that takes a field without knowing it. */
const NOT_COVER = new Set(['diff/schema-other', 'diff/param-dropped']);

/** An object schema as one per value of a required field that lists its values: each way to split it. */
function splits(option: JsonSchema): JsonSchema[][] {
  const properties = option.properties;
  if (!properties || !Array.isArray(option.required)) return [];
  return option.required.flatMap((name) => {
    const field = Object.hasOwn(properties, name) ? asSchema(properties[name]) : undefined;
    const listed = field && allowedValues(field);
    if (!listed || listed.length < 2 || listed.length > MAX_COVER) return [];
    return [listed.map((v) => ({ ...option, properties: { ...properties, [name]: oneValue(field, v) } }))];
  });
}

function oneValue(option: JsonSchema, v: unknown): JsonSchema {
  const { const: _const, ...rest } = option as Record<string, unknown>;
  return { ...rest, enum: [v] } as JsonSchema;
}

const unionLists = new WeakMap<object, JsonSchema[]>();
/** A schema with the options of its unions, and theirs. */
function unionsIn(s: JsonSchema): JsonSchema[] {
  let list = unionLists.get(s);
  if (!list) unionLists.set(s, (list = [s, ...[s.anyOf, s.oneOf].flatMap((l) => (Array.isArray(l) ? l.flatMap((x) => unionsIn(asSchema(x))) : []))]));
  return list;
}

/**
 * A oneOf takes a value only when exactly one option does. Widening one option over the
 * values of another (a plain string next to the literals it listed) turns those away.
 */
function compareOverlaps(w: Walk, at: string, before: JsonSchema, after: JsonSchema, depth: number, wider: JsonSchema[], whole = after): void {
  const lost = new Map<string, unknown>();
  // Its own oneOf, or one an option is made of.
  const exclusive = (o: JsonSchema): boolean => Array.isArray(o.oneOf) || (Array.isArray(o.anyOf) && (o.anyOf as JsonSchema[]).some((x) => exclusive(asSchema(x))));
  if (exclusive(after)) {
    const options = optionsOf(after);
    for (const v of optionsOf(before).flatMap((o) => allowedValues(o) ?? [])) {
      if (passes(v, whole) === false && passes(v, before) === true && options.filter((o) => passes(v, o)).length > 1) lost.set(canonical(v), v);
    }
  }
  if (!lost.size) {
    // A oneOf that is an option of another union: what it refuses, another option may take.
    const there = [...unionsIn(before), ...(unionOptions(before) ?? []).map(asSchema)];
    // What a trial spends grows with the options it looks through.
    if (w.trial && w.asked && (w.asked.steps -= Math.floor(there.length / 4)) <= 0) {
      say(w, 'diff/schema-other', at, ' refers to definitions further than toolmenu compares', '', undefined);
      return;
    }
    const outer = Array.isArray(after.oneOf) ? after.oneOf : Array.isArray(after.anyOf) ? after.anyOf : [];
    for (const o of outer.map(asSchema)) {
      // Only one that wasn't there, as the whole or as one of its options.
      if (!exclusive(o) || there.some((x) => same(x, o))) continue;
      const own: Walk = { ...w, out: [] };
      compareOverlaps(own, at, before, o, depth, wider, whole);
      for (const r of own.out.slice(0, 1)) {
        say(w, 'diff/schema-other', at, r.rule === 'diff/schema-other' || r.head!.endsWith('option of the union') ? r.head! : `${r.head!}, inside one option of the union`, r.tail!, [before, after], { fix: 'Review it by hand, or use anyOf.' });
      }
      if (own.out.length) return;
    }
    if (!Array.isArray(after.oneOf) || after.oneOf.length > MAX_COVER || (w.trial ?? 0) > 1) return;
    // An option that sits inside another: nothing it takes gets through.
    // The type beside the union is each option's, as compareUnion read them.
    const typed = (s: JsonSchema) => (s.oneOf as JsonSchema[]).map((o) => beside(s, asSchema(o), false));
    const next = typed(after);
    // As written, so two options of a union inside an option aren't taken for two of the oneOf's.
    const old = Array.isArray(before.oneOf) ? typed(before) : optionsOf(before);
    // A recursive definition that changed below: what it takes may have grown.
    const redefined = (n: JsonSchema) => typeof n.$ref === 'string' && old.some((o) => o.$ref === n.$ref) && written(w.open?.[0](n.$ref)) !== written(w.open?.[1](n.$ref));
    const [back, among] = [opening(w, 1, 0), opening(w, 1, 1)];
    const takers = (options: JsonSchema[], o: JsonSchema) => options.filter((b) => coveredBy(options === old ? back : among, o, [b], depth)).length;
    // Said to be wider (perhaps with what stands beside the oneOf), or a union with an option that is.
    const isWider = (n: JsonSchema) =>
      redefined(n) || [n, beside(after, n, true), ...(unionOf(n) ? optionsOf(n) : optionsOf({ oneOf: [n] }))].some((o) => wider.some((x) => same(x, o)));
    const labels = optionLabels(next, discriminator(next));
    const opened = (n: JsonSchema) => (typeof n.$ref === 'string' ? (w.open?.[1](n.$ref) ?? n) : n);
    // Where nothing was exclusive, whatever two options take got through before.
    const added = !exclusive(before);
    const twin = next.find((n, i) => (isWider(n) || (added && takers(old, n) > 0)) && next.some((m, j) => j !== i && same(m, n)) && old.some((o) => old.filter((x) => same(x, o)).length === 1 && coveredBy(w, o, [n], depth)));
    const inside = twin ?? next.find((n, i) => takers(next.filter((_, j) => j !== i), n) > 0 && !allowedValues(n) && (added ? takers(old, n) > 0 : takers(old, n) === 1));
    // Two options that took the same values refused them before, too.
    const took = inside ? witnesses(inside, hints(inside, before), w.open?.[1], (w.asked ??= { answers: [], left: MAX_TRIALS, steps: MAX_STEPS, values: budget() }).values) : [];
    const refused = took.length > 0 && !took.some((v) => passes(v, before, w.open?.[0]) !== false && passes(v, whole, w.open?.[1]) === false);
    if (inside && !refused) {
      const name = code(labels.get(inside)!);
      say(w, 'diff/constraint-tightened', at, `: another oneOf option now takes everything the ${name} option does`, 'A oneOf takes a value only when exactly one option does, so calls that send one of those values fail validation.', [before, after], {
        fix: 'Use anyOf, or drop the options another one now covers.',
      });
    } else {
      const both = next.flatMap((o, i) => (added || isWider(o) ? next.filter((n, j) => j !== i && !disjoint(opened(o), opened(n))).map((n) => [o, n]) : []))[0];
      if (both) {
        const [x, y] = both.map((o) => code(labels.get(o) ?? typeOf(o)));
        say(w, 'diff/schema-other', at, added ? `: now a oneOf, whose ${x} option may overlap the ${y} one` : `: the ${x} option takes more than it did, and may now overlap the ${y} one`, 'A oneOf refuses a value two options take.', [before, after], { fix: 'Review it by hand, or use anyOf.' });
      }
    }
    return;
  }
  const them = lost.size === 1 ? 'it' : 'them';
  say(w, 'diff/constraint-tightened', at, `: ${values([...lost.values()])} now ${lost.size === 1 ? 'matches' : 'match'} more than one oneOf option`, `A oneOf takes a value only when exactly one option does, so calls that send ${them} fail validation.`, [before, after], {
    fix: 'Use anyOf, or drop the options another one now covers.',
  });
}

function article(word: string): string {
  return /^[aeiou]/i.test(word) ? 'an' : 'a';
}

/**
 * Which old option became which new one. With a discriminator every option fixes
 * (`kind: "text"`), by its value. Without one (a plain z.union of objects, an
 * option that's an unexpanded $ref): identical options first, so a reorder or an
 * option added in front changes nothing else; then options of the same type,
 * objects by how many property names they share, best match first. An object
 * option that shares no property name with any other is gone or new, not a
 * reshaped one. Pairs come back in the new schema's order.
 */
function pairOptions(oldOptions: JsonSchema[], newOptions: JsonSchema[], key: string | undefined): { pairs: [JsonSchema, JsonSchema][]; gone: JsonSchema[]; fresh: JsonSchema[] } {
  const oldLeft = new Set(oldOptions.keys());
  const newLeft = new Set(newOptions.keys());
  const pairs: [number, number][] = [];
  const take = (i: number, j: number) => {
    pairs.push([i, j]);
    oldLeft.delete(i);
    newLeft.delete(j);
  };
  // Old options by fingerprint, each computed once: matching is a lookup, not a
  // scan (a 1,500-option union took 36 s).
  const match = (fingerprint: (o: JsonSchema) => string) => {
    const byPrint = new Map<string, number[]>();
    oldOptions.forEach((o, i) => {
      if (!oldLeft.has(i)) return;
      const f = fingerprint(o);
      byPrint.set(f, [...(byPrint.get(f) ?? []), i]);
    });
    for (const j of newOptions.keys()) {
      if (!newLeft.has(j)) continue;
      const i = byPrint.get(fingerprint(newOptions[j]))?.shift();
      if (i !== undefined) take(i, j);
    }
  };
  if (key) {
    // An option that's a $ref (unexpanded: a recursive one) has no discriminator
    // value of its own: it pairs by its ref.
    match((o) => (typeof o.$ref === 'string' ? `$ref ${o.$ref}` : canonical(fixedValue(o.properties?.[key]))));
  } else {
    match((o) => canonical(sameTypes(o)));
    const names = new Map([...oldOptions, ...newOptions].map((o) => [o, new Set(Object.keys(o.properties ?? {}))]));
    const types = new Map([...oldOptions, ...newOptions].map((o) => [o, typeOf(o)]));
    const candidates: [number, number, number][] = [];
    for (const i of oldLeft) {
      for (const j of newLeft) {
        const [a, b] = [oldOptions[i], newOptions[j]];
        if (types.get(a) !== types.get(b)) continue;
        // A range goes with a range before it goes with a listed value.
        let score = !allowedValues(a) === !allowedValues(b) ? 0.5 : 0.4;
        if (hasProperties(a) || hasProperties(b)) {
          const [x, y] = [names.get(a)!, names.get(b)!];
          const all = new Set([...x, ...y]).size;
          // Two objects with no properties at all have the same shape.
          score = all === 0 ? 1 : [...x].filter((n) => y.has(n)).length / all;
        }
        if (score > 0) candidates.push([score, i, j]);
      }
    }
    candidates.sort((p, q) => q[0] - p[0] || p[1] - q[1] || p[2] - q[2]);
    for (const [, i, j] of candidates) if (oldLeft.has(i) && newLeft.has(j)) take(i, j);
    // As many options left on each side: the ones that were edited (a type
    // changed, an option emptied or given its first field). Paired in order,
    // compared inside, rather than said as one removed and one added. Not two
    // objects that each have fields and share none: that's one option replaced by
    // another (pair-replace in the review of #15).
    if (oldLeft.size > 0 && oldLeft.size === newLeft.size) {
      const [olds, news] = [[...oldLeft].sort((a, b) => a - b), [...newLeft].sort((a, b) => a - b)];
      const filled = (o: JsonSchema) => names.get(o)!.size > 0;
      olds.forEach((i, n) => {
        if (!(filled(oldOptions[i]) && filled(newOptions[news[n]]))) take(i, news[n]);
      });
    }
  }
  pairs.sort((p, q) => p[1] - q[1]);
  return {
    pairs: pairs.map(([i, j]) => [oldOptions[i], newOptions[j]]),
    gone: [...oldLeft].map((i) => oldOptions[i]),
    fresh: [...newLeft].sort((a, b) => a - b).map((j) => newOptions[j]),
  };
}

/**
 * Each option's name in messages and paths: its discriminator value, or its shape
 * (`object{path,url}`, the first three property names). Two options that would
 * share a name get all their property names, then a number.
 */
function optionLabels(options: JsonSchema[], key: string | undefined): Map<JsonSchema, string> {
  const label = (o: JsonSchema, all: boolean): string => {
    if (key && hasProperties(o)) return `${key}=${JSON.stringify(fixedValue(o.properties![key]))}`;
    if (typeof o.$ref === 'string') return `$ref ${o.$ref}`;
    const type = typeOf(o) || 'untyped';
    if (!hasProperties(o)) return type;
    const names = Object.keys(o.properties!).sort();
    return all || names.length <= 3 ? `${type}{${names.join(',')}}` : `${type}{${names.slice(0, 3).join(',')},…}`;
  };
  const short = options.map((o) => label(o, false));
  const count = (labels: string[]) => {
    const times = new Map<string, number>();
    for (const l of labels) times.set(l, (times.get(l) ?? 0) + 1);
    return times;
  };
  const shorts = count(short);
  const named = options.map((o, i) => (shorts.get(short[i])! > 1 ? label(o, true) : short[i]));
  const times = count(named);
  const seen = new Map<string, number>();
  return new Map(
    options.map((o, i) => {
      const n = (seen.get(named[i]) ?? 0) + 1;
      seen.set(named[i], n);
      return [o, times.get(named[i])! > 1 ? `${named[i]} #${n}` : named[i]];
    }),
  );
}

/**
 * The same change, said at several places of one tool (a shared definition five
 * block types use), as one finding that lists them: one change, one line, the
 * same classification everywhere.
 */
function collapsePlaces(out: Raw[], from: number): void {
  const groups = new Map<string, Raw[]>();
  for (const r of out.slice(from)) {
    if (r.group === undefined) continue;
    groups.set(r.group, [...(groups.get(r.group) ?? []), r]);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const [first, ...rest] = list;
    // Same field, same schema, in identical enclosing objects: one definition,
    // reached from several places.
    const more = `The same change at ${rest.length} more place${rest.length === 1 ? '' : 's'}, in the same definition.`;
    const rel = (r: Raw) => (r.place!.startsWith(r.tool!) ? r.place!.slice(r.tool!.length).replace(/^\./, '') : r.place!);
    const original = first.detail;
    first.message = sentence(code(first.place!) + first.head, first.tail!, more);
    first.detail = [...(original ?? []), ...rest.slice(0, 10).map((r) => `also at ${rel(r)}`), ...(rest.length > 10 ? [`…and ${rest.length - 10} more`] : [])];
    first.places = list.map((r) => r.place!);
    first.across = pathAcross(first.rule, rel(first), first.head!, first.tail!, first.node, original, more, list.map(rel).join('\u0000'));
    for (const r of rest) out.splice(out.indexOf(r), 1);
  }
  // Grouping across tools goes by place (`place` stays until the finding is finished).
  for (const r of out.slice(from)) {
    delete r.group;
    delete r.node;
  }
}

/** A property every option is an object with, and fixes to one value. */
function discriminator(options: JsonSchema[]): string | undefined {
  // A $ref option (a recursive definition left unexpanded) says nothing either way.
  const own = options.filter((o) => typeof o.$ref !== 'string');
  if (own.length === 0 || !own.every(hasProperties)) return undefined;
  const names = Object.keys(own[0].properties!).sort();
  return names.find((n) => own.every((o) => fixedValue(o.properties![n]) !== undefined));
}

function fixedValue(raw: JsonSchema | undefined): unknown {
  if (raw === undefined) return undefined;
  const s = asSchema(raw);
  if ('const' in s) return s.const;
  return Array.isArray(s.enum) && s.enum.length === 1 ? s.enum[0] : undefined;
}


function hasProperties(s: JsonSchema | undefined): boolean {
  return !!s && typeof s.properties === 'object' && s.properties !== null && !Array.isArray(s.properties);
}

/** Nodes a $ref expansion may produce before it gives up and compares the schema as spelled. */
const MAX_EXPANDED_NODES = 50_000;

/** How many times one $ref is followed inside itself: a recursive schema unrolled this deep. */
const MAX_UNROLL = 1;

/**
 * The schema with local $refs (`#/$defs/…`, `#/definitions/…`) replaced by what
 * they point to, and the root $defs dropped: two spellings of one schema compare
 * equal. A recursive definition is unrolled MAX_UNROLL level, then left as a
 * $ref: a change to it shows in the levels above, and its $defs entry needn't be
 * kept (keeping it made a recursive schema compare unequal to its own refactor,
 * with nothing reported). A $ref toolmenu can't follow (another document) stays as
 * it is. Text next to a $ref wins over the target's; its other keywords hold as well.
 */
export function resolveRefs(schema: JsonSchema | undefined): JsonSchema | undefined {
  return expandRefs(schema).schema;
}

/**
 * resolveRefs, saying whether it finished: past MAX_EXPANDED_NODES the schema
 * comes back as written, and `expanded` is false. With `at`, only what that $ref of the root points to.
 * Without `fold`, a union of one option at the root stays one.
 */
function expandRefs(schema: JsonSchema | undefined, at?: string, fold = true): { schema: JsonSchema | undefined; expanded: boolean } {
  if (!schema || typeof schema !== 'object') return { schema, expanded: true };
  let nodes = 0;
  // The resolver spec/ref uses: pointers, anchors and $id resources alike, and only
  // refs where a schema goes (a "$ref" inside enum or default is data). Each ref
  // resolves against the resource it's written in.
  const index = indexSchema(schema);
  const bases = new Map<object, string>(index.refs.map((r) => [r.node, r.base]));
  const walk = (node: unknown, stack: string[]): unknown => {
    if (++nodes > MAX_EXPANDED_NODES) throw new Error('too large');
    if (Array.isArray(node)) return node.map((x) => walk(x, stack));
    if (!node || typeof node !== 'object') return node;
    const o = node as Record<string, unknown>;
    if (typeof o.$ref === 'string') {
      const base = bases.get(o) ?? (o === rest ? bases.get(schema) : o === from ? LOCAL : undefined);
      const target = base !== undefined ? index.resolve(o.$ref, base)?.value : undefined;
      if (target && typeof target === 'object' && !Array.isArray(target) && stack.filter((r) => r === o.$ref).length < MAX_UNROLL) {
        const { $ref: _ref, ...siblings } = o;
        const inner = walk(target, [...stack, o.$ref]) as Record<string, unknown>;
        const own = walk(siblings, stack) as Record<string, unknown>;
        return refMerged(inner, own);
      }
    }
    // A $ref left as a $ref (a recursive definition past MAX_UNROLL): `definitions` and `$defs` are one
    // place under two spellings, and the root pool is dropped below, so the reference reads the same.
    // Left as written, a generator upgrade that renames the pool made every recursive $ref look like a
    // different option ("no longer accepts #/definitions/x" beside the unchanged #/$defs/x).
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === '$ref' && typeof v === 'string' ? v.replace(/^#\/definitions\//, '#/$defs/') : walk(v, stack)]));
  };
  const { $defs: _defs, definitions: _definitions, ...rest } = schema as Record<string, unknown>;
  const from = at === undefined ? rest : { $ref: at };
  try {
    return { schema: unspelled(walk(from, []), fold) as JsonSchema, expanded: true };
  } catch {
    return { schema, expanded: false };
  }
}

type Item = Record<string, unknown>;

/** The arguments a prompt requires. */
function requiredArguments(p: Item): string[] {
  return (Array.isArray(p.arguments) ? (p.arguments as Item[]) : []).filter((a) => a.required === true).map((a) => String(a.name));
}

/**
 * snapshot --lists: prompts, resource templates and resources between two menus.
 * A list only one menu read isn't compared (everything would read as added or removed).
 */
function compareLists(before: Menu, after: Menu): Raw[] {
  const out: Raw[] = [];
  const unread: string[] = [];
  const pair = (key: 'prompts' | 'resources' | 'resourceTemplates', label: string): [Item[], Item[]] | undefined => {
    const a = before[key];
    const b = after[key];
    if (!a && !b) return undefined;
    if (!a || !b) {
      unread.push(`${label} (${a ? 'the old' : 'the new'} menu has them, the ${a ? 'new' : 'old'} one wasn't read with --lists)`);
      return undefined;
    }
    return [a, b];
  };

  const prompts = pair('prompts', 'prompts');
  if (prompts) {
    const [a, b] = prompts;
    const oldBy = new Map(a.map((p) => [String(p.name), p]));
    const newBy = new Map(b.map((p) => [String(p.name), p]));
    for (const [name] of oldBy) {
      if (!newBy.has(name)) out.push({ rule: 'diff/prompt-removed', message: `Prompt ${code(name)} was removed. Users and clients that invoke it by name (a slash command, a saved workflow) now get an error.`, fix: `Keep ${code(name)} for one release, or ${BREAKING_RELEASE}.` });
    }
    for (const [name, p] of newBy) {
      const old = oldBy.get(name);
      if (!old) {
        out.push({ rule: 'diff/prompt-added', message: `Prompt ${code(name)} is new.` });
        continue;
      }
      const required = requiredArguments(p).filter((r) => !requiredArguments(old).includes(r));
      if (required.length) {
        out.push({ rule: 'diff/prompt-argument-required', message: `Prompt ${code(name)} now requires ${required.map(code).join(', ')}. Invocations that don't pass ${required.length === 1 ? 'it' : 'them'} now fail.`, fix: `Make ${required.length === 1 ? 'it' : 'them'} optional, or ${BREAKING_RELEASE}.` });
      } else if (JSON.stringify(old) !== JSON.stringify(p)) {
        out.push({ rule: 'diff/prompt-changed', message: `Prompt ${code(name)} changed (its description or arguments), and nothing it requires.` });
      }
    }
  }

  const templates = pair('resourceTemplates', 'resource templates');
  if (templates) {
    const [a, b] = templates;
    const oldSet = new Set(a.map((t) => String(t.uriTemplate)));
    const newSet = new Set(b.map((t) => String(t.uriTemplate)));
    for (const t of oldSet) if (!newSet.has(t)) out.push({ rule: 'diff/resource-template-removed', message: `Resource template ${code(t)} was removed. Clients that read resources through it now get an error.`, fix: `Keep ${code(t)} for one release, or ${BREAKING_RELEASE}.` });
    for (const t of newSet) if (!oldSet.has(t)) out.push({ rule: 'diff/resource-template-added', message: `Resource template ${code(t)} is new.` });
  }

  const resources = pair('resources', 'resources');
  if (resources) {
    const [a, b] = resources;
    const oldSet = new Set(a.map((r) => String(r.uri)));
    const newSet = new Set(b.map((r) => String(r.uri)));
    const gone = [...oldSet].filter((u) => !newSet.has(u));
    const fresh = [...newSet].filter((u) => !oldSet.has(u));
    if (gone.length || fresh.length) {
      out.push({
        rule: 'diff/resources',
        message: `The resources list changed: ${[fresh.length ? `${fresh.length} new` : '', gone.length ? `${gone.length} gone` : ''].filter(Boolean).join(', ')}. Resources are often data that changes between runs; a resource clients rely on by URI going away is worth a look.`,
        detail: [...gone.slice(0, 5).map((u) => `gone: ${u}`), ...fresh.slice(0, 5).map((u) => `new: ${u}`), ...(gone.length + fresh.length > 10 ? ['…'] : [])],
      });
    }
  }

  if (unread.length) {
    out.push({ rule: 'diff/lists-unread', message: `Not compared: ${unread.join('; ')}.`, fix: 'Snapshot both releases with the same --lists to compare them.' });
  }
  return out;
}

/** What the operations are behind: the search tool or router by name, or "the command routers" as words. */
function catalogSource(c: NonNullable<Menu['catalog']>): string {
  return (c.routers?.length ?? 0) > 1 ? c.tool : code(c.tool);
}

/** Operations behind a search tool, compared like tools where both runs found them. */
function compareCatalogs(before: Menu['catalog'], after: Menu['catalog'], ignored: (name: string) => boolean): Raw[] {
  if (!before && !after) return [];
  if (!before || !after) {
    return [
      {
        rule: 'diff/catalog-queries',
        message: `Only the ${before ? 'older' : 'newer'} snapshot has a catalog (snapshot --catalog), so the operations behind ${catalogSource((before ?? after)!)} weren't compared.`,
        fix: 'Snapshot both versions with --catalog.',
      },
    ];
  }
  const out: Raw[] = [];
  const where = `behind ${catalogSource(after)}`;
  if (JSON.stringify(before.queries) !== JSON.stringify(after.queries)) {
    out.push({
      rule: 'diff/catalog-queries',
      message: "The two catalogs were read with different queries, so an operation found on one side only may just not have matched the other side's queries.",
      fix: 'Pin the queries with catalog.queries in the config, and snapshot both again.',
    });
  }
  const partial = [before, after].filter((c) => c.failed?.length);
  if (partial.length) {
    out.push({
      rule: 'diff/catalog-queries',
      message: `${partial.length === 2 ? 'Both catalogs are' : `The ${partial[0] === before ? 'older' : 'newer'} catalog is`} partial: some queries failed (rate limits or errors), so operations found on one side only say even less.`,
      fix: 'Snapshot again with --catalog once the rate limit has reset.',
    });
  }
  const oldOps = new Map(before.operations.filter((o) => !ignored(o.name)).map((o) => [o.name, o]));
  const newOps = new Map(after.operations.filter((o) => !ignored(o.name)).map((o) => [o.name, o]));
  for (const [name, op] of newOps) {
    const old = oldOps.get(name);
    if (!old) {
      out.push({ rule: 'diff/catalog-added', tool: name, message: `${code(name)} (${where}) is new, or newly found by the same queries.` });
      continue;
    }
    for (const r of compareTool(old, op)) out.push({ ...r, message: `Behind ${catalogSource(after)}: ${r.message}`, behind: after.tool });
  }
  const missing = [...oldOps.keys()].filter((n) => !newOps.has(n));
  if (missing.length) {
    out.push({
      rule: 'diff/catalog-missing',
      message: `${missing.length} operation${missing.length === 1 ? '' : 's'} ${where} weren't returned by the same queries this time: removed, renamed, or ranked lower. ${shortList(missing)}.`,
      ...(missing.length > LIST_SHORT ? { detail: [`operations: ${missing.join(', ')}`] } : {}),
      fix: 'Search for them by name before relying on them.',
    });
  }
  return out;
}

const TOOL_FIELDS = new Set(['name', 'description', 'inputSchema', 'outputSchema', 'annotations', 'tokens']);

/** Of a result whose map became an object that says nothing of further fields. */
const UNLISTED = ' says nothing of the fields it does not list';

/** How `across` keys of findings about results start. */
const OF_RESULTS = 'output\u0000';

/**
 * What a tool returns, across releases. An input schema breaks callers when it takes less;
 * an output schema breaks readers when it allows more. So the two are compared as inputs
 * the other way round, new against old, and what comes out is said about results.
 */
function compareOutput(old: MenuTool, t: MenuTool): Raw[] {
  try {
    return compareResults(old, t);
  } catch (err) {
    // Thousands of levels deep. One result nobody can compare doesn't stop the menu.
    if (!(err instanceof RangeError)) throw err;
    return [{
      rule: 'diff/schema-other',
      tool: t.name,
      message: `${code(t.name)}: the output schema changed, and is nested deeper than toolmenu compares.`,
      fix: 'Review it by hand.',
    }];
  }
}

function compareResults(old: MenuTool, t: MenuTool): Raw[] {
  // A serializer that writes null for "none" declares none.
  const [before, after] = [old.outputSchema ?? undefined, t.outputSchema ?? undefined] as (JsonSchema | undefined)[];
  if (canonical(before) === canonical(after)) return [];
  const name = t.name;
  if (before !== undefined && after !== undefined && !describes(before) !== !describes(after)) {
    // `{}`: still declared, so clients still ask for structured content, of any shape.
    const [rule, what, why, fix] = describes(after)
      ? ['diff/schema-other', 'now says what the result holds, where it allowed anything', 'Clients that validate structured output will check results against it.', 'Check that what the tool returns matches it.']
      : ['diff/output-changed', 'no longer says what the result holds: it allows anything', 'Code that relied on the fields described has nothing to go by.', `Keep describing them, or ${BREAKING_RELEASE}.`];
    const across = { key: `${OF_RESULTS}${what}`, say: (count: string, list: string) => `The output schema ${what}, in ${count}: ${list}. ${why}` };
    return [{ rule, tool: name, message: `${code(name)}: the output schema ${what}. ${why}`, fix, across }];
  }
  if (before === undefined || after === undefined) {
    const [rule, what, whats, why, fix] = after !== undefined
      ? ['diff/schema-other', 'now declares an outputSchema', 'now declare an outputSchema', 'Clients that validate structured output will check results against it.', 'Check that what the tool returns matches it.']
      : ['diff/output-changed', 'no longer declares an outputSchema', 'no longer declare an outputSchema', 'Clients that relied on structured output get none described.', `Keep declaring it, or ${BREAKING_RELEASE}.`];
    const across = { key: `${OF_RESULTS}${what}`, say: (count: string, list: string) => `${count[0].toUpperCase()}${count.slice(1)} ${whats}: ${list}. ${why}` };
    return [{ rule, tool: name, message: `${code(name)} ${what}. ${why}`, fix, across }];
  }
  const as = (inputSchema: JsonSchema) => ({ name, inputSchema }) as MenuTool;
  const compared = (x: JsonSchema, y: JsonSchema) => compareTool(as(x), as(y), { results: true });
  // Two plain objects are compared by their fields; anything else as a field is, whole.
  const [is, was] = [asField(after), asField(before)];
  const fields = byFields(before, after);
  const raw = is && was && !fields ? compared(is, was) : compared(after, before);
  // What the fields don't show (a pattern's values, an allOf beside them): tried on the whole.
  if (is && was && fields) {
    const leftover = (r: Raw) => r.place === undefined && !r.across?.key.startsWith(OF_RESULTS) && !['diff/schema-dialect', 'diff/schema-equivalent', 'diff/description'].includes(r.rule);
    const apart = (r: Raw) => !raw.some((o) => o.rule === 'diff/output-changed' && (r.place === name || o.place === r.place));
    const more = raw.some(leftover) ? compared(is, was).filter((r) => r.rule === 'diff/output-changed' && apart(r)) : [];
    if (more.length) raw.splice(0, raw.length, ...raw.filter((r) => !leftover(r)), ...more);
  }
  if (is && was && !fields && [before, after].every(plainObject)) {
    const more = besideUnions(compared(after, before), raw, name, [before, after]);
    // The field says it better than a whole result with it.
    if (more.length) raw.splice(0, raw.length, ...raw.filter((r) => !(r.place === name && r.head?.startsWith(': can now be '))));
    raw.push(...more);
  }
  const found = raw.map((r) => {
    // Findings about a field were reworded by asResults; these are about the schema as a whole.
    if (r.place !== undefined || r.across?.key.startsWith(OF_RESULTS)) return r;
    const whole = (rule: string, head: string, fix?: string): Raw => ({
      rule,
      tool: name,
      message: `${code(name)}: the output schema ${head}.`,
      ...(fix ? { fix } : {}),
      across: { key: `${OF_RESULTS}${rule}\u0000${head}`, say: (count, list) => `The output schema ${head} in ${count}: ${list}.` },
    });
    if (r.rule === 'diff/schema-dialect') return whole(r.rule, `declares a different JSON Schema dialect ($schema ${show(before.$schema)} → ${show(after.$schema)})`);
    if (r.rule === 'diff/schema-equivalent') return whole(r.rule, 'was restructured or respelled but describes the same results');
    if (r.rule === 'diff/description') return whole(r.rule, 'changed its own text, and allows the same results');
    return whole('diff/schema-other', "changed in a way toolmenu doesn't classify", 'Review it by hand: results may no longer look the way the old schema said.');
  });
  const once = found.filter((r, i) => found.findIndex((o) => o.message === r.message) === i);
  // "Allows the same results" is only so when nothing else changed.
  const ownText = ' changed its own text, and allows the same results';
  return once.length < 2 ? once : once.map((r) => (r.rule === 'diff/description' && r.place === undefined && r.message.includes(ownText) ? { ...r, message: r.message.replace(ownText, ' changed its own text'), across: undefined } : r));
}

/** Does an outputSchema say anything of a result? `{}` and `true` allow all, as does a title alone. */
function describes(s: unknown): boolean {
  if (s === null || s === undefined || s === true) return false;
  return typeof s !== 'object' || Array.isArray(s) || !Object.keys(s).every((k) => limitsNothing(k) || k === '$schema' || k === '$defs' || k === 'definitions');
}

/** The name a whole result is compared under when it isn't one plain object: a list, a union of objects. */
const WHOLE = '\u0001';

/** An object said by its fields, as compareTool compares: not a list, one that may be null, nor a union with nothing beside it. */
function plainObject(s: JsonSchema): boolean {
  const root = resolveRefs(s);
  return !!root && (root.type === undefined || root.type === 'object') && (hasProperties(root) || (root.type === 'object' && root.anyOf === undefined && root.oneOf === undefined));
}

/** What a union at the root says, before one of a single option is folded into the fields. */
function rootUnions(s: JsonSchema): unknown[] {
  const { schema } = expandRefs(s, undefined, false);
  return [schema?.anyOf, schema?.oneOf];
}

/** Two objects, with the same unions beside their fields or none. */
function byFields(before: JsonSchema, after: JsonSchema): boolean {
  return plainObject(before) && plainObject(after) && canonical(rootUnions(before)) === canonical(rootUnions(after));
}

/**
 * Breaks of single fields a comparison of the whole result left out, a union beside the
 * fields having changed too. Only of fields neither union speaks of: `kind` moved from
 * the root into every option is still there.
 */
function besideUnions(fields: Raw[], whole: Raw[], name: string, schemas: JsonSchema[]): Raw[] {
  const spoken = new Set(schemas.flatMap((s) => fieldNames(rootUnions(s)).concat(unionRequired(rootUnions(s)))));
  // `t(object{id,n}).n` and `t.n` are one field.
  const plain = (r: Raw) => `${r.place!.replace(OPTION, '')}\u0000`;
  const known = new Set(whole.filter((r) => r.place !== undefined && r.rule === 'diff/output-changed').map(plain));
  // By the longest name that fits: `x.k` is a field of its own, not one inside `x`.
  const names = [...new Set([...spoken, ...schemas.flatMap((s) => Object.keys(resolveRefs(s)?.properties ?? {}))])].sort((x, y) => y.length - x.length);
  const field = (r: Raw) => names.find((p) => r.place === `${name}.${p}` || (r.place!.startsWith(`${name}.${p}`) && /^[.[(]/.test(r.place!.slice(name.length + 1 + p.length))));
  return fields.filter((r) => r.rule === 'diff/output-changed' && r.place?.startsWith(`${name}.`) && !known.has(plain(r)) && !spoken.has(field(r) ?? ''));
}

function unionRequired(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(unionRequired);
  if (!node || typeof node !== 'object') return [];
  const { required, anyOf, oneOf, allOf } = node as Record<string, unknown>;
  return [...(Array.isArray(required) ? required.filter((p): p is string => typeof p === 'string') : []), ...unionRequired([anyOf, oneOf, allOf].filter(Array.isArray))];
}

/**
 * The whole result as one field, its definitions left at the root and its references to
 * itself pointed at the field. Undefined when it refers to itself some other way.
 */
function asField(s: JsonSchema, again = false): JsonSchema | undefined {
  if (typeof s !== 'object' || Array.isArray(s)) return undefined;
  const { $schema, $defs, definitions, $id: _id, ...whole } = structuredClone(s) as Record<string, unknown>;
  const out = Object.fromEntries(Object.entries({ type: 'object', properties: { [WHOLE]: whole }, required: [WHOLE], $schema, $defs, definitions }).filter(([, v]) => v !== undefined)) as JsonSchema;
  const index = indexSchema(out);
  // Named by an $anchor or an $id: written in place instead, if that leaves no reference.
  if (index.refs.some(({ node, base }) => !('$ref' in node) || (base === LOCAL && !/^#($|\/)/.test(String((node as { $ref: unknown }).$ref))))) {
    if (again) return undefined;
    const { schema, expanded } = expandRefs(s, undefined, false);
    return schema && expanded && !indexSchema(schema).refs.length ? asField(schema, true) : undefined;
  }
  for (const { node, base } of index.refs) {
    const at = node as { $ref?: unknown };
    // One inside a resource of its own (a nested $id) means that resource.
    if (base !== LOCAL) continue;
    if (typeof at.$ref !== 'string' || !/^#($|\/)/.test(at.$ref)) return undefined;
    if (!/^#\/(\$defs|definitions)\//.test(at.$ref)) at.$ref = `#/properties/${WHOLE}${at.$ref.slice(1)}`;
  }
  return out;
}

/** What asResults asks of the schemas themselves. */
interface Shown {
  /** Is this break only read off them? */
  guessed: (r: Raw) => boolean;
  /** A value the new schema takes and the old one's fields, types and listed values rule out: where a finding is, or in a whole top-level field. */
  proof: (at: Raw | string) => { value: unknown; node: unknown; cut?: boolean } | undefined;
  /** Fields whose shape changed and that weren't tried on values: too many of them. */
  untried: () => number;
  /** Do values say no to a break read off one part of a schema: what stands beside it still rules it out, or the old one allowed it? */
  disproved: (r: Raw) => boolean;
  /** The top-level field a finding is about. */
  of: (place: string | undefined) => string | undefined;
}

/** How many places of one tool are tried on values, and how many of its top-level fields. */
const MAX_PROOFS = 60;
const MAX_FIELDS_PROVED = 200;
/** How many steps the search for values may take for one tool's results in all: a second or two. */
const MAX_RESULT_VALUES = 2_000_000;

/** `now` and `was` are the new and the old output schema, as the swapped comparison (compareOutput) reads them. */
function shownBy(w: Walk, now: JsonSchema, was: JsonSchema): Shown {
  const of = parameterOf(w.tool, now, was);
  const open: [Opener | undefined, Opener | undefined] = [w.open?.[0], w.open?.[1]];
  // What the old side allows, each schema worked out once. A new field is no break, so a proof
  // reads closed objects as open; another option is asked as it's written.
  const memo = <T>(make: (k: T) => JsonSchema): ((k: T) => JsonSchema) => {
    const known = new Map<T, JsonSchema>();
    return (k) => known.get(k) ?? (known.set(k, make(k)), known.get(k)!);
  };
  const free = memo((s: JsonSchema) => loosened(s) as JsonSchema);
  const closed = memo((s: JsonSchema) => loosened(s, true) as JsonSchema);
  const opener = (of: (s: JsonSchema) => JsonSchema): Opener | undefined => open[1] && memo((ref: string) => {
    const target = open[1]!(ref);
    return target === undefined ? (undefined as unknown as JsonSchema) : of(target);
  });
  const freely: [Opener | undefined, Opener | undefined] = [open[0], opener(free)];
  const opened: [Opener | undefined, Opener | undefined] = [open[0], opener(closed)];
  const isSchema = (s: unknown): s is JsonSchema => !!s && typeof s === 'object' && !Array.isArray(s);
  const left = { places: MAX_PROOFS, fields: MAX_FIELDS_PROVED, claims: MAX_FIELDS_PROVED };
  const total: Budget = { left: MAX_RESULT_VALUES };
  // One search, out of what the tool has left.
  const spend = <T>(search: (b: Budget) => T): T => {
    const b = { left: Math.min(budget().left, Math.max(0, total.left)) };
    const from = b.left;
    const found = search(b);
    total.left -= from - Math.max(0, b.left);
    return found;
  };
  let untried = 0;
  // Limits alone changed: nothing the old fields, types and listed values rule out.
  const sameShape = ([a, b]: [JsonSchema, JsonSchema]) => canonical(loosened(a)) === canonical(loosened(b));
  // What holds at a finding's place, where an allOf splits it over its parts: one part alone says too little.
  const split = (r: Raw): [JsonSchema[], JsonSchema[]] | undefined => {
    const [a, b] = [now, was].map((s) => partsAt(s, r.place!.slice(w.tool.length)));
    if (!a.length || !b.length || ![...a, ...b].some((parts) => parts.length > 1)) return undefined;
    const together = (ways: JsonSchema[][]) => ways.map((parts) => (parts.length > 1 ? { allOf: parts } : parts[0]) as JsonSchema);
    return [together(a), together(b)];
  };
  const both = (place: string): [JsonSchema, JsonSchema] | undefined => {
    const [a, b] = [now, was].map((s) => partsAt(s, place).map((parts) => (parts.length > 1 ? { allOf: parts } : parts[0]) as JsonSchema));
    return a.length && b.length ? [a.length > 1 ? { anyOf: a } : a[0], b.length > 1 ? { anyOf: b } : b[0]] : undefined;
  };
  const union = (s: JsonSchema): boolean => !!(s.anyOf || s.oneOf || (Array.isArray(s.allOf) && s.allOf.some((p) => union(asSchema(p)))));
  // The one schema at a place; undefined when a union on the way doesn't say which option is meant.
  const held = new Map<JsonSchema, Map<string, JsonSchema | undefined>>([[now, new Map()], [was, new Map()]]);
  const only = (s: JsonSchema, place: string): JsonSchema | undefined => {
    const known = held.get(s)!;
    if (!known.has(place)) {
      const ways = partsAt(s, place);
      known.set(place, ways.length !== 1 ? undefined : ways[0].length > 1 ? ({ allOf: ways[0] } as JsonSchema) : ways[0][0]);
    }
    return known.get(place);
  };
  // The steps of a place, each with where it starts. A field may have a dot in its name (`@odata.type`).
  const stepsOf = (place: string): { at: number; step: string }[] => {
    const out: { at: number; step: string }[] = [];
    let at = 0;
    while (at < place.length) {
      const rest = place.slice(at);
      const names = rest[0] !== '.' ? [] : [now, was].flatMap((s) => partsAt(s, place.slice(0, at)).flat()).flatMap((p) => Object.keys(p.properties ?? {}));
      const name = names.filter((n) => rest === `.${n}` || (rest.startsWith(`.${n}`) && /^[.[(]/.test(rest.slice(n.length + 1)))).sort((x, y) => y.length - x.length)[0];
      const step = name !== undefined ? `.${name}` : new RegExp(`^(?:${STEP.source})`).exec(rest)?.[0];
      if (!step) return [];
      out.push({ at, step });
      at += step.length;
    }
    return out;
  };
  const sampled = new Map<string, unknown[]>();
  /** Values the new schema takes, a few from every option of its unions: the first ones alone would fill the list. */
  const samples = (s: JsonSchema, pool: unknown[], depth = 0): unknown[] => {
    const key = `${canonical(s)}\u0000${JSON.stringify(pool)}`;
    const known = sampled.get(key);
    if (known) return known;
    const options = depth > 3 ? [] : unionsAt(s).flat();
    const each = options.flatMap((o) => samples(o, pool, depth + 1).slice(0, 6)).filter((v) => passes(v, s, open[0], total) === true);
    const all = [...each, ...spend((b) => witnesses(s, pool, open[0], b))];
    sampled.set(key, all);
    return all;
  };
  // Of these results, does the new schema take any, and which of those does the old one rule out? A few of them will do.
  const judge = (results: Iterable<unknown>, next: JsonSchema, old: JsonSchema | undefined): { taken: boolean; refused: unknown[]; unsure: boolean } => {
    const out = { taken: false, refused: [] as unknown[], unsure: false };
    for (const v of results) {
      const answer = passes(v, next, open[0], total);
      if (answer === undefined) out.unsure = true;
      if (answer !== true) continue;
      out.taken = true;
      if (old && passes(v, closed(old), opened[1], total) === true) continue;
      if (out.refused.push(v) >= 4) break;
    }
    return out;
  };
  // What the old schema says of these results of a place, each put into results of what stands
  // around it, out to the whole: a union around may have allowed them all along. 'unknown'
  // where none could be made.
  const fate = (place: string, results: unknown[]): 'allowed' | 'refused' | 'unknown' => {
    let [values, under]: [unknown[], string[]] = [results, []];
    const steps = stepsOf(place);
    for (const [i, { at, step }] of [...steps.entries()].reverse()) {
      under = step[0] === '(' ? under : [step, ...under];
      const [a, b] = [now, was].map((s) => only(s, place.slice(0, at)));
      if (!a) return 'unknown';
      if (step[0] !== '(' && steps[i - 1]?.step[0] !== '(' && !union(a) && !(b && union(b))) continue;
      const [x, y] = b && step[0] === '.' ? trimmed(a, b, step.slice(1)) : [a, b];
      const around = under.length ? samples(x, hints(x, y ?? {})) : [undefined];
      const candidates = function* () {
        for (const o of around) for (const v of values) yield* under.length ? putUnder(o, under, v) : [v];
      };
      const { taken, refused } = judge(candidates(), x, y);
      if (!taken) return 'unknown';
      if (!refused.length) return 'allowed';
      values = refused;
      under = [];
    }
    return 'refused';
  };
  /** Does a union around this place, whole, take only what the old one took? Every kind of value it has is tried. */
  const noWider = (place: string): boolean => {
    for (const { at, step } of stepsOf(place).reverse()) {
      if (step[0] !== '(') continue;
      const [a, b] = [now, was].map((s) => only(s, place.slice(0, at)));
      if (!a || !b || left.claims-- <= 0) continue;
      const old = closed(b);
      const values = samples(a, hints(a, b));
      if (covers(a, values, open[0]) && values.every((v) => passes(v, old, opened[1], total) === true)) return true;
    }
    return false;
  };
  return {
    of,
    // Two parts of an allOf that both limit a field say more together than either does: there
    // the parts are tried together, on values.
    guessed(r) {
      const parts = split(r);
      if (!parts || parts[0].some((x) => parts[1].some((y) => spend((b) => lostValue(x, y, open, b))))) return false;
      // No value of its own says nothing.
      // Unless its parts have no kind of value in common: then the field never had one.
      const kinds = (part: JsonSchema) => new Set(samples(part, hints(part)).map((v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v)));
      const never = (x: JsonSchema) => {
        const each = (Array.isArray(x.allOf) ? x.allOf.map(asSchema) : []).map(kinds);
        return each.length > 1 && each.every((k) => k.size) && ![...each[0]].some((k) => each.every((o) => o.has(k)));
      };
      return parts[0].some((x) => samples(x, hints(x)).length > 0) || parts[0].every(never);
    },
    untried: () => untried,
    // Only on evidence: with a value of the very option, or for every option beside the field.
    // Where none could be made, what the comparison read stands.
    disproved(r) {
      const place = r.place!.slice(w.tool.length);
      if (/^: no longer accepts the `.+` option$/.test(r.head!)) {
        const whole = only(was, place);
        if (!whole || left.claims-- <= 0) return false;
        const [option, old] = trimmed(asSchema(r.node as JsonSchema), whole);
        const pool = hints(option, old);
        const values = samples(option, pool);
        return covers(option, values, open[0]) && values.every((v) => passes(v, closed(old), opened[1], total) === true);
      }
      const last = stepsOf(place).at(-1);
      // A name neither schema's options go by, or an option or item itself: the unions around it, whole.
      if (!last || last.step[0] !== '.' || !only(now, place.slice(0, last.at))) return noWider(place);
      const [field, parent] = [last.step.slice(1), place.slice(0, last.at)];
      const [a, b] = [now, was].map((s) => only(s, parent));
      // Only a union or an allOf around the field can say more of it.
      if (!a || !(place.includes('(') || [a, b].some((s) => s && (s.allOf || union(s)))) || left.claims-- <= 0) return false;
      const required = r.rule === 'diff/param-required';
      if (required && [a, ...((a.allOf as JsonSchema[] | undefined) ?? [])].some((p) => requiredNames(asSchema(p)).includes(field))) return true;
      const pair = r.node as unknown[];
      let lost: unknown[] = [undefined];
      if (!required) {
        if (!Array.isArray(pair) || !pair.every(isSchema)) return false;
        const old = free(pair[1]);
        lost = spend((x) => witnesses(pair[0], hints(...pair), open[0], x)).filter((v) => passes(v, old, freely[1], total) === false).slice(0, 4);
        if (!lost.length) return false;
      }
      const [x, y] = b ? trimmed(a, b, field) : [a, b];
      const objects = samples(x, hints(x, y ?? {})).filter(isPlain);
      const every = unionsAt(x).every((options) => options.every((o) => acceptsNothing(o) || objects.some((v) => passes(v, o, open[0], total) === true)));
      if (!objects.length || !every) return false;
      const next = lost.flatMap((v) => objects.map((o) => {
        const { [field]: _was, ...others } = o;
        return required ? others : { ...others, [field]: v };
      }));
      const { taken, refused, unsure } = judge(next, x, y);
      // None taken: what stands beside it still rules it out.
      if (!taken) return !unsure;
      return !refused.length || fate(parent, refused) === 'allowed';
    },
    proof(at) {
      const top = (p: string): [JsonSchema, JsonSchema] | undefined => {
        const [a, b] = [now, was].map((s) => (s.properties && Object.hasOwn(s.properties, p) ? asSchema(s.properties[p]) : undefined));
        return a && b && [a, b];
      };
      if (typeof at === 'string') {
        const pair = top(at);
        if (!pair || sameShape(pair)) return undefined;
        if (left.fields-- <= 0) {
          untried++;
          return undefined;
        }
        const [a, b] = trimmed(...pair);
        if (total.left <= 0) untried++;
        const lost = spend((x) => lostValue(a, free(b), freely, x));
        return lost && fate(`.${at}`, [lost.value]) === 'refused' ? { value: lost.value, node: pair, cut: a !== pair[0] && canonical(a) !== canonical(pair[0]) } : undefined;
      }
      const place = at.place!.slice(w.tool.length);
      const option = place.includes('(');
      const here = both(place);
      // An option of a union says nothing without the others: the value found for it is put
      // into a value of the whole union.
      const pair = option && isSchema((at.node as unknown[] | undefined)?.[0]) && isSchema((at.node as unknown[])[1]) && !split(at) ? (at.node as [JsonSchema, JsonSchema]) : here;
      if (!pair || sameShape(pair) || left.places-- <= 0) return undefined;
      const [a, b] = option ? pair : trimmed(...pair);
      const lost = spend((x) => lostValue(a, free(b), freely, x));
      if (!lost) return undefined;
      return fate(place, [lost.value]) === 'refused' ? { value: lost.value, node: pair, cut: a !== pair[0] && canonical(a) !== canonical(pair[0]) } : undefined;
    },
  };
}

/** Findings of a swapped comparison that say a result can break its reader. */
const BREAKS_RESULTS = new Set(['diff/param-required', 'diff/param-type', 'diff/enum-narrowed']);

/**
 * Both schemas without the fields that are the same in each and that nothing beside them
 * speaks of: values are looked for in what changed, however many fields stand around it.
 */
function trimmed(a: JsonSchema, b: JsonSchema, keep?: string, depth = 0): [JsonSchema, JsonSchema] {
  if (depth > 20) return [a, b];
  if (isPlain(a.items) && isPlain(b.items) && !a.prefixItems && !b.prefixItems) {
    const [x, y] = trimmed(a.items as JsonSchema, b.items as JsonSchema, undefined, depth + 1);
    [a, b] = [{ ...a, items: x }, { ...b, items: y }];
  }
  if (!hasProperties(a) || !hasProperties(b)) return [a, b];
  const beside = JSON.stringify([a, b].map(({ properties: _p, required: _r, ...others }) => others));
  const [ra, rb] = [a, b].map((s) => new Set(requiredNames(s)));
  const [pa, pb] = [{ ...a.properties }, { ...b.properties }] as Record<string, JsonSchema>[];
  const cut = new Set<string>();
  for (const p of Object.keys(pa)) {
    if (!Object.hasOwn(pb, p) || p === keep) continue;
    if (canonical(pa[p]) !== canonical(pb[p])) {
      const [x, y] = trimmed(asSchema(pa[p]), asSchema(pb[p]), undefined, depth + 1);
      for (const [into, s] of [[pa, x], [pb, y]] as const) Object.defineProperty(into, p, { value: s, enumerable: true, configurable: true, writable: true });
    } else if (ra.has(p) === rb.has(p) && !beside.includes(JSON.stringify(p))) {
      cut.add(p);
      delete pa[p];
      delete pb[p];
    }
  }
  const without = (s: JsonSchema, properties: Record<string, JsonSchema>) => ({ ...s, properties, ...(Array.isArray(s.required) ? { required: requiredNames(s).filter((p) => !cut.has(p)) } : {}) }) as JsonSchema;
  return [without(a, pa), without(b, pb)];
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** An option of a union in a finding's place: `(object{id,n})`. */
const OPTION = /\([^()]*(?:\([^()]*\)[^()]*)*\)/g;
/** One step of a place: an option, an item, a field. */
const STEP = /\([^()]*(?:\([^()]*\)[^()]*)*\)|\[\d*\]|\.[^.[(]+/g;

/** The unions of a schema and of the parts of its allOf, each as its options. */
function unionsAt(s: JsonSchema): JsonSchema[][] {
  return [s, ...(Array.isArray(s.allOf) ? s.allOf.map(asSchema) : [])].flatMap((p) => [p.anyOf, p.oneOf]).filter(Array.isArray).map((l) => (l as JsonSchema[]).map(asSchema).slice(0, 200));
}

/** This value with another at a place under it: none where it has no such place. */
function putUnder(whole: unknown, steps: string[], value: unknown): unknown[] {
  const copy = structuredClone(whole);
  let at = copy as Record<string, unknown>;
  for (const [i, step] of steps.entries()) {
    const key = step.startsWith('[') ? step.slice(1, -1) || '0' : step === '.*' ? 'key' : step.slice(1);
    if (!at || typeof at !== 'object' || Array.isArray(at) !== step.startsWith('[')) return [];
    if (i === steps.length - 1) Object.defineProperty(at, key, { value, enumerable: true, configurable: true, writable: true });
    else at = (Object.hasOwn(at, key) ? at[key] : undefined) as Record<string, unknown>;
  }
  return [copy];
}

/** Do these values show all the schema has: each field, an item of each list, each option? An empty list says nothing of its items. */
function covers(s: JsonSchema, values: unknown[], open: Opener | undefined, depth = 0): boolean {
  if (acceptsNothing(s)) return true;
  if (!values.length) return false;
  // Past a definition that refers to itself, one value is enough.
  if (depth > 8 || typeof s.$ref === 'string') return true;
  if (Array.isArray(s.enum) && !s.enum.every((x) => values.some((v) => canonical(v) === canonical(x)))) return false;
  if (Array.isArray(s.type) && s.enum === undefined && !s.type.every((type) => values.some((v) => passes(v, { type }) === true))) return false;
  const go = (sub: unknown, found: unknown[]) => covers(asSchema(sub as JsonSchema), found, open, depth + 1);
  if (isPlain(s.items) && !go(s.items, values.filter(Array.isArray).flat())) return false;
  if (hasProperties(s) && !Object.entries(s.properties!).every(([p, sub]) => go(sub, values.filter(isPlain).filter((v) => Object.hasOwn(v, p)).map((v) => v[p])))) return false;
  if (isPlain(s.additionalProperties) && Object.keys(s.additionalProperties).length && !go(s.additionalProperties, values.filter(isPlain).flatMap((v) => Object.entries(v).filter(([p]) => !Object.hasOwn(s.properties ?? {}, p)).map(([, x]) => x)))) return false;
  if (Array.isArray(s.allOf) && !s.allOf.every((p) => go(p, values))) return false;
  return unionsAt({ anyOf: s.anyOf, oneOf: s.oneOf } as JsonSchema).every((options) => options.every((o) => go(o, values.filter((v) => passes(v, o, open) === true))));
}

/**
 * The schemas that hold at a place (`.rows[].state`), each with the other allOf parts that
 * speak of it: one list for each way there through a union's options. Empty when it isn't found.
 */
function partsAt(root: JsonSchema, place: string): JsonSchema[][] {
  const MOST = 64;
  // A schema and the parts of its allOf, a union of one read as its option.
  const flat = (s: unknown, depth = 0): JsonSchema[] => {
    if (!s || typeof s !== 'object' || Array.isArray(s) || depth > 20) return [];
    const { allOf, ...own } = s as JsonSchema;
    const parts = Array.isArray(allOf) ? allOf.flatMap((p) => flat(p, depth + 1)) : [];
    for (const k of ['anyOf', 'oneOf'] as const) {
      const union = own[k];
      if (!Array.isArray(union) || union.length !== 1) continue;
      delete own[k];
      parts.push(...flat(union[0], depth + 1));
    }
    return [...(Object.keys(own).some((k) => !limitsNothing(k)) ? [own] : []), ...parts];
  };
  let ways = [flat(root)];
  let rest = place;
  while (rest) {
    const index = /^\[(\d*)\]/.exec(rest);
    if (index) {
      ways = ways.map((parts) => parts.flatMap((p) => flat(index[1] ? (p.prefixItems as unknown[] | undefined)?.[Number(index[1])] : p.items)));
      rest = rest.slice(index[0].length);
    } else if (rest.startsWith('(')) {
      const end = /^\([^()]*(?:\([^()]*\)[^()]*)*\)/.exec(rest);
      if (!end) return [];
      ways = ways.flatMap((parts) => {
        const union = parts.find((p) => Array.isArray(p.anyOf) || Array.isArray(p.oneOf));
        if (!union) return [parts];
        // The option the place names, or each of them.
        const options = optionsOf(union);
        const labels = optionLabels(options, discriminator(options));
        const named = options.filter((o) => labels.get(o) === end[0].slice(1, -1));
        return (named.length === 1 ? named : options).map((o) => [...flat(o), ...parts.filter((p) => p !== union)]);
      });
      rest = rest.slice(end[0].length);
    } else {
      const names = [...new Set(ways.flat().flatMap((p) => Object.keys(p.properties ?? {})))].filter((n) => rest === `.${n}` || (rest.startsWith(`.${n}`) && /^[.[(]/.test(rest.slice(n.length + 1)))).sort((a, b) => b.length - a.length);
      const name = names[0];
      if (name === undefined && !/^\.\*(?=$|[.[(])/.test(rest)) return [];
      ways = ways.map((parts) => parts.flatMap((p) => flat(name === undefined ? p.additionalProperties : p.properties && Object.hasOwn(p.properties, name) ? p.properties[name] : undefined)));
      rest = rest.slice((name ?? '*').length + 1);
    }
    ways = ways.filter((parts) => parts.length).slice(0, MOST);
  }
  return ways;
}

/** Keywords that limit a value, and those that name conditions: not what a reader's code is written against. */
const NOT_SHAPE = new Set([
  'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'minLength', 'maxLength', 'pattern', 'format',
  'minItems', 'maxItems', 'uniqueItems', 'contains', 'minContains', 'maxContains', 'minProperties', 'maxProperties', 'propertyNames',
  'not', 'if', 'then', 'else', 'dependentRequired', 'dependentSchemas', 'dependencies', 'unevaluatedProperties', 'unevaluatedItems',
]);

/** A schema by its fields, types and listed values alone: no limits, any further field (unless `closed`: as it says), and a oneOf as an anyOf. */
function loosened(node: unknown, closed = false): unknown {
  const go = (n: unknown) => loosened(n, closed);
  if (Array.isArray(node)) return node.map(go);
  if (!node || typeof node !== 'object') return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) {
    // `not: {}` is zod's never: no limit, but no value at all.
    if (k === 'not' && (v === true || (isPlain(v) && !Object.keys(v).length))) {
      out[k] = v;
      continue;
    }
    if (NOT_SHAPE.has(k) || (v === false && !(closed && k === 'additionalProperties') && (k === 'additionalProperties' || k === 'additionalItems' || k === 'items'))) continue;
    if (k === 'enum' || k === 'const' || k === 'required' || k === 'default' || k === 'examples') out[k] = v;
    else if (SCHEMA_MAPS.has(k) && v && typeof v === 'object' && !Array.isArray(v)) out[k] = mapValues(v as Record<string, unknown>, go);
    else out[k] = go(v);
  }
  // A tuple's places are its fields: as many as were always there.
  const { minItems } = node as JsonSchema;
  const tuple = [out.prefixItems, out.items].find(Array.isArray) as unknown[] | undefined;
  if (tuple && typeof minItems === 'number') out.minItems = Math.min(minItems, tuple.length);
  // One of places that are all alike (`[lng, lat]`) is folded into a list of a fixed length.
  else if (typeof minItems === 'number' && minItems === (node as JsonSchema).maxItems) out.minItems = minItems;
  if (Array.isArray(out.oneOf) && out.anyOf === undefined) {
    out.anyOf = out.oneOf;
    delete out.oneOf;
  } else if (Array.isArray(out.oneOf)) {
    out.allOf = [...(Array.isArray(out.allOf) ? out.allOf : []), { anyOf: out.oneOf }];
    delete out.oneOf;
  }
  return out;
}

/**
 * A tool and the one it was paired with by parameters alone, which `get_invoice(id)` and
 * `get_quote(id)` are too: do their results share half the old one's fields, or more?
 */
function unlikeResults(from: MenuTool, to: MenuTool): boolean {
  if (!describes(from.outputSchema) || !describes(to.outputSchema)) return false;
  let [x, y] = [from, to].map((t) => resolveRefs(t.outputSchema));
  // Its fields, and those of a union's options.
  const names = (s: JsonSchema | undefined): string[] => [...new Set([...Object.keys(s?.properties ?? {}), ...[s?.anyOf, s?.oneOf].flatMap((l) => (Array.isArray(l) ? l.flatMap((o) => Object.keys(asSchema(o).properties ?? {})) : []))])];
  const wraps = (s: JsonSchema | undefined) => names(s).length === 1 && Object.keys(s?.properties ?? {}).length === 1;
  // A list, or the one field a result is wrapped in (FastMCP's `result`): what it holds is what they return.
  let wrapped = false;
  for (let i = 0; i < 8; i++) {
    if (x?.items && y?.items) [x, y] = [asSchema(x.items), asSchema(y.items)];
    else if (wraps(x) && wraps(y) && names(x)[0] === names(y)[0]) {
      [x, y] = [x, y].map((s) => asSchema(s!.properties![names(s)[0]]));
      wrapped = true;
    }
    else break;
  }
  const [a, b] = [names(x), names(y)];
  // The same one field, now of another type, is a change to say.
  const [tx, ty] = [typeOf(x ?? {}), typeOf(y ?? {})];
  if (!a.length || !b.length) return !wrapped && !!tx && !!ty && tx !== ty;
  const share = (p: string[], q: string[]) => p.filter((n) => q.includes(n)).length * 2 >= p.length;
  if (!share(a, b)) return true;
  // `items` and `next_cursor` are any list's: what the lists hold decides.
  const rows = (s: JsonSchema | undefined, p: string) => {
    const field = s?.properties?.[p];
    return field && isPlain(asSchema(field).items) ? names(asSchema(field).items as JsonSchema) : [];
  };
  const lists = a.map((p) => [rows(x, p), rows(y, p)]).filter(([p, q]) => p.length && q.length);
  return lists.length > 0 && lists.every(([p, q]) => !p.some((n) => q.includes(n)));
}

/**
 * Findings of a swapped comparison (compareOutput), about results. What readers can trip on
 * is said field by field; the rest is one line per tool, since a release that adds twelve
 * fields to a result has one thing to say.
 */
function asResults(name: string, raws: Raw[], shown: Shown): Raw[] {
  const w: Walk = { tool: name, out: [] };
  const gains = { 'new fields': new Set<string>(), 'now always there': new Set<string>(), 'narrower than before': new Set<string>() };
  const rest = { 'optional fields gone': new Set<string>(), 'limits changed': new Set<string>(), 'changed in a way toolmenu doesn\'t classify': new Set<string>() };
  const texts = new Set<string>();
  // A generator upgrade does this to every object of every tool: said once, without the places.
  const unlisted = new Set<string>();
  // A whole result compared as a field (compareOutput) is the result itself.
  const named = (place: string) => (place.startsWith(`${name}.${WHOLE}`) ? name + place.slice(name.length + 1 + WHOLE.length) : place);
  const rel = (place: string) => (place.startsWith(name) ? place.slice(name.length).replace(/^\./, '') : place) || 'the whole result';
  // From the swapped side: the new release's name for a field, by the old one's place.
  const renamed = new Map<string, string>();
  for (const r of raws) {
    const to = r.rule === 'diff/param-renamed' ? /^ → `(.+)` looks like a rename$/.exec(r.head!)?.[1] : undefined;
    if (!to) continue;
    const siblings = raws.filter((o) => o.rule === 'diff/param-required' && o.place!.endsWith(`.${to}`));
    // The nearest: a field of this name may be gone from the object around it too.
    const parent = siblings.map((o) => o.place!.slice(0, -to.length)).filter((p) => r.place!.startsWith(p)).sort((x, y) => y.length - x.length)[0];
    if (parent !== undefined) renamed.set(parent + to, r.place!.slice(parent.length));
  }
  for (const r of raws) {
    // About the schema, not a field of it (definitions of one too large to expand): compareOutput says it.
    if (r.place === undefined) {
      w.out.push(r);
      continue;
    }
    // Same field, same change, in another object: another change (collapsePlaces).
    w.scope = r.group;
    const [at, head, tail] = [named(r.place), r.head!, r.tail!];
    if ((r.rule === 'diff/param-type' || r.rule === 'diff/enum-narrowed') && shown.guessed(r)) {
      rest['changed in a way toolmenu doesn\'t classify'].add(rel(at));
      continue;
    }
    if (BREAKS_RESULTS.has(r.rule) && shown.disproved(r)) {
      rest['changed in a way toolmenu doesn\'t classify'].add(rel(at));
      continue;
    }
    const changed = (h: string, t: string, fix: string) => say(w, 'diff/output-changed', at, h, t, r.node, { fix: `${fix}, or ${BREAKING_RELEASE}.` });
    switch (r.rule) {
      case 'diff/param-required':
        if (head === ' is new and required') {
          const to = renamed.get(at);
          changed(' is no longer in the result', `It was always there, so whatever reads it gets nothing.${to ? ` ${code(to)} is new beside it, and may be its new name.` : ''}`, 'Keep returning it for one release');
        } else changed(' was always there and may now be left out', 'Whatever reads it without checking gets nothing.', 'Keep it in required if every result still has it');
        break;
      case 'diff/param-type': {
        const pair = /^ changed type: (.+) → (.+)$/.exec(head);
        const option = /^: no longer accepts the (`.+`) option$/.exec(head);
        const any = /^ accepted any value and now only (.+)$/.exec(head);
        const lost = /^Calls that send (an? .+) fail validation\.$/.exec(tail)?.[1];
        const fix = 'Keep to the old type for one release';
        if (pair) changed(` changed type: ${pair[2]} → ${pair[1]}`, `Results can now hold ${lost ?? 'another type'} there, which the old schema ruled out.`, fix);
        else if (option) changed(`: can now also be the ${option[1]} option`, 'The old schema ruled it out.', fix);
        else if (any) changed(` can now be any value, not only ${any[1]}`, 'The old schema ruled the others out.', fix);
        else changed(': can now hold values the old schema ruled out', '', fix);
        break;
      }
      case 'diff/enum-narrowed': {
        const more = /^: no longer accepts (.+)$/.exec(head)?.[1];
        const set = /^: now limited to (`.+)$/.exec(head)?.[1];
        const fix = 'Say so in the release notes';
        if (more) changed(`: can now also be ${more}`, 'Code that handles every listed value has none for it.', fix);
        else changed(set ? `: no longer limited to ${set}` : ': can now hold values the old schema ruled out', 'Code that handles every listed value has none for the others.', fix);
        break;
      }
      case 'diff/param-removed':
      case 'diff/param-dropped':
        gains['new fields'].add(rel(at));
        break;
      case 'diff/param-relaxed':
        gains['now always there'].add(rel(at));
        break;
      case 'diff/type-widened':
      case 'diff/enum-widened':
        gains['narrower than before'].add(rel(at));
        break;
      case 'diff/param-added':
        rest['optional fields gone'].add(rel(at));
        break;
      case 'diff/constraint-tightened':
      case 'diff/constraint-relaxed':
        rest['limits changed'].add(rel(at));
        break;
      case 'diff/properties-closed':
        unlisted.add(head === UNLISTED ? 'may now hold fields it doesn\'t list, of any type' : 'may now hold fields it doesn\'t list (additionalProperties: false removed)');
        break;
      case 'diff/properties-opened':
        unlisted.add('no longer holds fields it doesn\'t list (additionalProperties: false added)');
        break;
      case 'diff/description':
        texts.add(rel(at));
        break;
      case 'diff/param-renamed':
        break;
      default:
        // The old schema only said "an object".
        if (head.startsWith(': no longer says what fields it has')) for (const p of Object.keys((r.node as JsonSchema[])[0].properties ?? {})) gains['new fields'].add(`${rel(at)}.${p}`);
        else rest['changed in a way toolmenu doesn\'t classify'].add(rel(at));
    }
  }
  // What the comparison left at a limit or a "review it" can still be a break: tried on
  // values, where it was found and then in the whole field (named by its top-level field).
  w.scope = undefined;
  const broken = w.out.filter((r) => r.rule === 'diff/output-changed').map((r) => r.place!);
  const near = (place: string) => broken.some((b) => b === place || (b.startsWith(place) && /^[.[(]/.test(b.slice(place.length))) || (place.startsWith(b) && /^[.[(]/.test(place.slice(b.length))));
  const prove = (place: string, at: Raw | string) => {
    if (near(place)) return;
    const lost = shown.proof(at);
    if (!lost) return;
    broken.push(place);
    say(w, 'diff/output-changed', place, `: can now be ${values([lost.value])}${lost.cut ? ' (fields that stayed the same left out)' : ''}`, 'The old schema ruled it out.', lost.node, { fix: `Keep to the old shape for one release, or ${BREAKING_RELEASE}.` });
  };
  const unclear = raws.filter((r) => r.place !== undefined && ['diff/schema-other', 'diff/constraint-tightened', 'diff/constraint-relaxed', 'diff/param-type', 'diff/enum-narrowed'].includes(r.rule));
  for (const r of [...unclear].sort((x, y) => y.place!.length - x.place!.length)) prove(named(r.place!), r);
  for (const p of new Set(raws.filter((r) => r.rule !== 'diff/description').map((r) => shown.of(r.place)))) if (p !== undefined) prove(named(`${name}.${p}`), p);
  // Said once, as a break.
  for (const b of broken) gains['new fields'].delete(rel(b));
  const untried = shown.untried();
  if (untried) w.out.push({ rule: 'diff/schema-other', tool: name, message: `The result of ${code(name)} changed in too many places to try them all on values: ${untried} top-level field${untried === 1 ? '' : 's'} not checked.`, fix: 'Review the rest by hand.', across: { key: `${OF_RESULTS}untried`, say: (count, list) => `The results of ${count} (${list}) changed in too many places to try them all on values.` } });
  const written = (groups: Record<string, Set<string>>, show: (places: string[]) => string) => Object.entries(groups).filter(([, places]) => places.size).map(([what, places]) => `${what}${show([...places])}`);
  const line = (rule: string, groups: Record<string, Set<string>>, fix?: string) => {
    const what = written(groups, (places) => (places.length ? values(places) : '')).join('; ');
    if (!what) return;
    // A message lists eight; the rest are in detail, and the same change is one with the same whole list.
    const all = written(groups, (places) => places.join(', '));
    const cut = Object.values(groups).some((places) => places.size > 8);
    w.out.push({
      rule,
      tool: name,
      message: `The result of ${code(name)}: ${what}.`,
      ...(cut ? { detail: all } : {}),
      ...(fix ? { fix } : {}),
      across: { key: `${OF_RESULTS}${rule}\u0000${all.join('\u0000')}`, say: (count, list) => `The results of ${count} (${list}): ${what}.` },
    });
  };
  const colon = (groups: Record<string, Set<string>>) => Object.fromEntries(Object.entries(groups).map(([k, v]) => [`${k}: `, v]));
  line('diff/output-added', colon(gains));
  line('diff/schema-other', colon(rest));
  for (const what of unlisted) {
    const say = (whose: string) => `${whose} ${what}.`;
    w.out.push({ rule: 'diff/schema-other', tool: name, message: say(`The result of ${code(name)}`), across: { key: `${OF_RESULTS}${what}`, say: (count, list) => say(`The results of ${count} (${list}):`) } });
  }
  line('diff/description', { 'the description changed at ': texts });
  return w.out;
}

/** Output schema, annotations and any other fields (title, icons, _meta…). */
function compareRest(old: MenuTool, t: MenuTool): Raw[] {
  const out: Raw[] = [];
  const name = t.name;
  // Tool-level changes that read the same in any tool: said once for all of them.
  const same = (key: string, say: Across['say']): Across => ({ key, say });
  out.push(...compareOutput(old, t));

  const a = old.annotations ?? {};
  const b = t.annotations ?? {};
  // Compare effective hints, with the spec's defaults: readOnlyHint false,
  // destructiveHint true (meaningful only when not read-only).
  let safety = false;
  if (readOnly(a) && !readOnly(b)) {
    out.push({
      rule: 'diff/safety-hint',
      tool: name,
      message: `${code(name)} is no longer marked read-only (readOnlyHint ${show(a.readOnlyHint)} → ${show(b.readOnlyHint)}). Clients that auto-approve read-only tools will now ask first, or, if set to trust the server, call something that may write.`,
      fix: 'If the tool still only reads, restore readOnlyHint: true; if it writes now, say so in the release notes.',
    });
    safety = true;
  } else if (!readOnly(b) && !destructive(a) && destructive(b)) {
    out.push({
      rule: 'diff/safety-hint',
      tool: name,
      message: `${code(name)} was marked additive-only and is now destructive (destructiveHint ${show(a.destructiveHint)} → ${show(b.destructiveHint)}; unset means destructive). Clients that auto-approve additive tools may now ask first.`,
      fix: 'If the tool still never deletes or overwrites, set destructiveHint: false; if it does now, say so in the release notes.',
    });
    safety = true;
  }
  const changed = [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => canonical(a[k]) !== canonical(b[k]))
    .map((k) => `${k} ${show(a[k])} → ${show(b[k])}`);
  if (changed.length && !safety) {
    const what = changed.join(', ');
    out.push({
      rule: 'diff/annotations',
      tool: name,
      message: `${code(name)}: annotations changed (${what}).`,
      across: same(`annotations\u0000${what}`, (count, list) => `Annotations changed the same way (${what}) in ${count}: ${list}.`),
    });
  }

  out.push(...compareApps(old, t));
  // _meta.ui's URI and visibility are compareApps'; the rest of _meta is compared as any other field.
  const field = (tool: MenuTool, k: string) => (k === '_meta' ? withoutUi(tool._meta) : tool[k]);
  const others = [...new Set([...Object.keys(old), ...Object.keys(t)])].filter((k) => !TOOL_FIELDS.has(k) && canonical(field(old, k)) !== canonical(field(t, k))).sort();
  if (others.length) {
    const what = others.map((k) => {
      const pair = `${show(field(old, k))} → ${show(field(t, k))}`;
      return pair.length <= 60 ? `${k} ${pair}` : k;
    }).join(', ');
    out.push({
      rule: 'diff/other',
      tool: name,
      message: `${code(name)}: ${what} changed. Clients may show these; the agent may read them.`,
      across: same(`other\u0000${what}`, (count, list) => `The same fields changed (${what}) in ${count}: ${list}. Clients may show these; the agent may read them.`),
    });
  }
  return out;
}

/** _meta without MCP Apps' resourceUri, visibility and the deprecated ui/resourceUri; undefined when nothing else is left. */
function withoutUi(meta: unknown): unknown {
  if (typeof meta !== 'object' || meta === null || Array.isArray(meta)) return meta;
  const { ui, [LEGACY_URI_KEY]: _legacy, ...rest } = meta as Record<string, unknown>;
  // Only what compareApps says: the URI and visibility. The rest of _meta.ui (csp,
  // permissions, domain, prefersBorder) is still compared here, as any _meta field.
  if (typeof ui === 'object' && ui !== null && !Array.isArray(ui)) {
    const { resourceUri: _uri, visibility: _visibility, ...uiRest } = ui as Record<string, unknown>;
    if (Object.keys(uiRest).length) rest.ui = uiRest;
  } else if (ui !== undefined) {
    rest.ui = ui;
  }
  return Object.keys(rest).length ? rest : undefined;
}

/** Who sees the tool on an Apps host, as visibility says (default: both). */
function seenBy(tool: MenuTool): string[] {
  const v = uiMeta(tool)?.visibility;
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : ['model', 'app'];
}

/** MCP Apps: visibility and the UI a tool names. */
function compareApps(old: MenuTool, t: MenuTool): Raw[] {
  const out: Raw[] = [];
  const name = t.name;
  const a = seenBy(old);
  const b = seenBy(t);
  const pair = `${show(a)} → ${show(b)}`;
  if (a.includes('model') && !b.includes('model')) {
    out.push({
      rule: 'diff/apps-visibility',
      tool: name,
      message: `${code(name)} is no longer shown to the agent (MCP Apps visibility ${pair}). An Apps host leaves it out of the agent's tool list, so agents, saved prompts and evals that call it now fail there.`,
      fix: `Keep "model" in ${code(name)}'s visibility for one release, or ${BREAKING_RELEASE}.`,
      across: { key: `apps-visibility\u0000${pair}`, say: (count, list) => `${count[0].toUpperCase()}${count.slice(1)} are no longer shown to the agent (MCP Apps visibility ${pair}): ${list}. An Apps host leaves them out of the agent's tool list, so calls to them from agents, saved prompts and evals now fail there.` },
    });
  } else if (!a.includes('model') && b.includes('model')) {
    out.push({
      rule: 'diff/apps-visible',
      tool: name,
      message: `${code(name)} is now shown to the agent (MCP Apps visibility ${pair}, ~${fmt(t.tokens)} tokens, estimate).`,
    });
  } else if (canonical(a) !== canonical(b)) {
    out.push({ rule: 'diff/apps-ui', tool: name, message: `${code(name)}: MCP Apps visibility ${pair}. The agent sees it as before; ${b.includes('app') ? 'the app can now call it' : 'the app can no longer call it'}.` });
  }
  const ua = resourceUriOf(old);
  const ub = resourceUriOf(t);
  if (ua !== ub) {
    const what = ua === undefined ? `now names a UI (${ub})` : ub === undefined ? `no longer names a UI (was ${ua})` : `names another UI (${ua} → ${ub})`;
    out.push({
      rule: 'diff/apps-ui',
      tool: name,
      message: `${code(name)} ${what}. What an MCP Apps host renders for it changes; calls don't.`,
      across: { key: `apps-ui\u0000${ua === undefined ? 'added' : ub === undefined ? 'removed' : 'moved'}`, say: (count, list) => `${count[0].toUpperCase()}${count.slice(1)} ${ua === undefined ? 'now name a UI' : ub === undefined ? 'no longer name a UI' : 'name another UI'}: ${list}. What an MCP Apps host renders for them changes; calls don't.` },
    });
  }
  return out;
}

/** capabilities.extensions, compared. Menu files from before 0.23 didn't record them: not compared. */
function compareExtensions(before: Menu, after: Menu): Raw[] {
  const a = before.server.extensions;
  const b = after.server.extensions;
  if (!a || !b) return [];
  const out: Raw[] = [];
  for (const id of Object.keys(a)) {
    if (!(id in b)) {
      out.push({
        rule: 'diff/extension-removed',
        message: `The server no longer declares the ${code(id)} extension. Clients stop using what it adds${EXTENSION_USE[id] ? ` (${EXTENSION_USE[id]})` : ''}; core requests go on working.`,
        fix: `If it was dropped by mistake, declare ${code(id)} again; if on purpose, say so in the release notes, or ${BREAKING_RELEASE}.`,
      });
    } else if (canonical(a[id]) !== canonical(b[id])) {
      out.push({ rule: 'diff/extension-settings', message: `The ${code(id)} extension's settings changed (${show(a[id])} → ${show(b[id])}).` });
    }
  }
  for (const id of Object.keys(b)) if (!(id in a)) out.push({ rule: 'diff/extension-added', message: `The server now declares the ${code(id)} extension.` });
  return out;
}

/** What clients lose with an official extension, for the message. */
const EXTENSION_USE: Record<string, string> = {
  'io.modelcontextprotocol/ui': 'MCP Apps: the UI of tools that name one',
  'io.modelcontextprotocol/tasks': 'Tasks: long-running calls answered with a task to poll',
};

function readOnly(a: Record<string, unknown>): boolean {
  return a.readOnlyHint === true;
}

function destructive(a: Record<string, unknown>): boolean {
  return !readOnly(a) && a.destructiveHint !== false;
}

function hasDefault(schema: JsonSchema): boolean {
  return 'default' in asSchema(schema);
}

function show(value: unknown): string {
  return value === undefined ? '(unset)' : JSON.stringify(value);
}

function isEmptySchema(schema: JsonSchema | undefined): boolean {
  return !schema || (schema.type === undefined && schema.properties === undefined);
}

/** Removed + added tools with the same non-empty parameter names and required set. */
function findRenames(removed: MenuTool[], added: MenuTool[]): { from: MenuTool; to: MenuTool }[] {
  const pairs: { from: MenuTool; to: MenuTool }[] = [];
  const used = new Set<string>();
  for (const from of removed) {
    const key = paramKey(from);
    if (!key) continue;
    const matches = added.filter((to) => !used.has(to.name) && paramKey(to) === key);
    if (matches.length === 1) {
      pairs.push({ from, to: matches[0] });
      used.add(matches[0].name);
    }
  }
  return pairs;
}

function paramKey(t: MenuTool): string | undefined {
  const schema = resolveRefs(t.inputSchema);
  const props = Object.keys(schema?.properties ?? {}).sort();
  if (props.length === 0) return undefined;
  return canonical({ props: Object.fromEntries(props.map((p) => [p, typeOf(schema!.properties![p])])), required: [...(requiredNames(schema))].sort() });
}

/** Does `next` accept every value type that `prev` accepted? */
function accepts(next: JsonSchema, prev: JsonSchema): boolean {
  const types = (s: JsonSchema) => {
    const t = typesOf(s);
    return t && new Set(t);
  };
  const n = types(next);
  const p = types(prev);
  if (!n) return true; // no type: anything goes
  if (!p) return false;
  return [...p].every((t) => n.has(t) || (t === 'integer' && n.has('number')));
}

/**
 * A parameter's schema without the parts diff classifies itself: with `object`,
 * its properties, required list and additionalProperties (compareObject);
 * with `items`, its array items; with `union`, its options.
 */
function residual(schema: JsonSchema, nested: { object?: boolean; items?: boolean; union?: boolean } = {}): unknown {
  const { type: _t, enum: _e, const: _c, description: _d, ...rest } = schema as Record<string, unknown>;
  // A type written as anyOf/oneOf alternatives is compared as the type; a union's
  // options are compared one by one.
  if (typeAlternatives(schema) || nested.union) {
    delete rest.anyOf;
    delete rest.oneOf;
  }
  if (nested.object) {
    delete rest.properties;
    delete rest.required;
    delete rest.additionalProperties;
  }
  if (nested.items) {
    delete rest.items;
    delete rest.prefixItems;
  }
  return rest;
}

function typeOf(schema: JsonSchema): string {
  return [...new Set(typesOf(schema) ?? [])].sort().join('|');
}

/**
 * The types a schema accepts, undefined for any. `anyOf: [{type: string}, {type:
 * null}]` is the same as `type: [string, null]`: schema generators switch between
 * the two (zod did), and that isn't a change.
 */
function typesOf(schema: JsonSchema): string[] | undefined {
  if (schema.type !== undefined) return Array.isArray(schema.type) ? schema.type : [schema.type];
  // An allOf that couldn't be folded in: every part has to hold, so any part's type does.
  const part = Array.isArray(schema.allOf) ? (schema.allOf as JsonSchema[]).find((p) => p && typeof p === 'object' && p.type !== undefined) : undefined;
  return typeAlternatives(schema) ?? (part && typesOf(part));
}

/**
 * anyOf/oneOf whose branches only name a type (a description or title aside). Not a oneOf
 * that names one twice, or integer beside number: it refuses what both take.
 */
function typeAlternatives(schema: JsonSchema): string[] | undefined {
  const branches = (schema.anyOf ?? schema.oneOf) as unknown;
  if (!Array.isArray(branches) || branches.length === 0) return undefined;
  const types: string[] = [];
  for (const b of branches as JsonSchema[]) {
    if (!b || typeof b !== 'object' || b.type === undefined) return undefined;
    if (Object.keys(b).some((k) => !['type', 'description', 'title'].includes(k))) return undefined;
    types.push(...(Array.isArray(b.type) ? b.type : [b.type]));
  }
  const twice = new Set(types).size < types.length || (types.includes('integer') && types.includes('number'));
  if (twice && branches.length > 1 && !Array.isArray(schema.anyOf)) return undefined;
  return types;
}

/** The values a schema limits itself to: its enum, or a const as a one-value enum. */
function allowedValues(schema: JsonSchema): unknown[] | undefined {
  const s = asSchema(schema);
  const own = Array.isArray(s.enum) ? s.enum : 'const' in s ? [s.const] : undefined;
  // A value its type refuses ({type: string, enum: [a, null]}) never got through.
  return own?.filter((v) => ofType(v, s.type));
}

function enumChange(before: JsonSchema, after: JsonSchema): { rule: string; head: string; tail: string; fix?: string } | undefined {
  const a = allowedValues(before);
  const b = allowedValues(after);
  // {type: null} and {const: null}, a boolean and both its values, 1 to 3 and [1, 2, 3]: the same.
  const every = smallType(typesOf(before)) ?? few(before);
  if (!a && b && every?.every((v) => b.some((x) => x === v))) return undefined;
  const all = smallType(typesOf(after)) ?? few(after);
  if (a && !b && all?.every((v) => a.some((x) => x === v))) return undefined;
  if (!a && !b) return undefined;
  if (!a && b && !b.length) return { rule: 'diff/enum-narrowed', head: ': now limited to values its own type refuses', tail: 'Every call that sends it fails validation.', fix: 'Make the type and the listed values agree.' };
  if (!a && b) {
    return { rule: 'diff/enum-narrowed', head: `: now limited to ${values(b)}`, tail: 'Calls that send any other value fail validation.', fix: `Accept other values for one more release, or ${BREAKING_RELEASE}.` };
  }
  if (a && !b) return { rule: 'diff/enum-widened', head: ': no longer limited to a fixed set of values', tail: '' };
  // One another limit beside the list refused never got through.
  const gone = a!.filter((v) => !b!.some((w) => canonical(w) === canonical(v)) && passes(v, before) !== false);
  const fresh = b!.filter((v) => !a!.some((w) => canonical(w) === canonical(v)));
  if (gone.length) {
    return {
      rule: 'diff/enum-narrowed',
      head: `: no longer accepts ${values(gone)}`,
      tail: `Calls that send ${gone.length === 1 ? 'it' : 'them'} fail validation.`,
      fix: `Restore ${gone.length === 1 ? values(gone) : 'them'}, or ${BREAKING_RELEASE}.`,
    };
  }
  if (fresh.length) return { rule: 'diff/enum-widened', head: `: now also accepts ${values(fresh)}`, tail: '' };
  return undefined;
}

/**
 * A text change as two lines, whitespace flattened (a description's line breaks
 * would break the report's layout). A long text shows only where it changed,
 * with a few words around it: "- …for the currently selected page since…".
 */
function textDiff(before: string, after: string): string[] {
  const cut = (s: string) => (s.length > 240 ? s.slice(0, 237) + '…' : s);
  const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
  const [a, b] = [flat(before), flat(after)];
  // Only whitespace changed: show it.
  if (a === b) return [`- ${cut(JSON.stringify(before))}`, `+ ${cut(JSON.stringify(after))}`];
  if (a.length <= 160 && b.length <= 160) return [`- ${a || '(none)'}`, `+ ${b || '(none)'}`];
  const [wa, wb] = [a.split(' '), b.split(' ')];
  let start = 0;
  while (start < wa.length && start < wb.length && wa[start] === wb[start]) start++;
  let end = 0;
  while (end < wa.length - start && end < wb.length - start && wa[wa.length - 1 - end] === wb[wb.length - 1 - end]) end++;
  const context = 4;
  const from = Math.max(0, start - context);
  const excerpt = (words: string[]) => {
    const to = Math.min(words.length, words.length - end + context);
    const text = words.slice(from, to).join(' ');
    return `${from > 0 ? '…' : ''}${text || '(nothing)'}${to < words.length ? '…' : ''}`;
  };
  return [`- ${cut(a ? excerpt(wa) : '(none)')}`, `+ ${cut(b ? excerpt(wb) : '(none)')}`];
}

function tokenChange(before: MenuTool[], after: MenuTool[]): TokenChange {
  const names = new Set([...before, ...after].map((t) => t.name));
  const oldTokens = new Map(before.map((t) => [t.name, t.tokens]));
  const newTokens = new Map(after.map((t) => [t.name, t.tokens]));
  const tools = [...names]
    .map((name) => {
      const b = oldTokens.get(name) ?? 0;
      const a = newTokens.get(name) ?? 0;
      return { name, before: b, after: a, delta: a - b };
    })
    .filter((t) => t.delta !== 0)
    .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
  const total = (tools: MenuTool[]) => tools.reduce((sum, t) => sum + t.tokens, 0);
  return { before: total(before), after: total(after), delta: total(after) - total(before), tools };
}

const BUMP_RANK: Record<Bump, number> = { none: 0, patch: 1, minor: 2, major: 3 };

function bumpFor(classes: (ChangeClass | undefined)[]): Bump {
  if (classes.includes('breaking')) return 'major';
  if (classes.includes('minor')) return 'minor';
  if (classes.includes('notice')) return 'patch';
  return 'none';
}

/**
 * The smallest bump a release line needs for these changes. From 1.0.0, what
 * semver says. Under 1.0.0 each step is one lower, as npm's caret reads it
 * (^0.2.3 accepts any 0.2.x, never 0.3.0): breaking changes need a minor bump,
 * new features a patch. Under 0.1.0 (^0.0.3 accepts only 0.0.3) anything goes.
 */
function requiredBump(suggested: Bump, version: string | undefined): Bump {
  const v = parseSemver(version);
  if (!v || v.nums[0] !== 0) return suggested;
  if (v.nums[1] === 0) return 'none';
  return suggested === 'major' ? 'minor' : suggested === 'minor' ? 'patch' : suggested;
}

/** Why a bump can't be judged: not semver, calendar, prerelease, or backwards. */
function whyNotChecked(before: string, after: string): string {
  const a = parseSemver(before);
  const b = parseSemver(after);
  if (!a || !b) return 'not semver';
  if (isCalendar(a) || isCalendar(b)) return 'calendar version';
  if (a.pre || b.pre) return 'prerelease';
  return 'version went backwards';
}

export function versionBump(before: string | undefined, after: string | undefined): Bump | undefined {
  const a = parseSemver(before);
  const b = parseSemver(after);
  if (!a || !b) return undefined;
  // Calendar versions and prereleases make no compatibility promise to compare.
  if (isCalendar(a) || isCalendar(b) || a.pre || b.pre) return undefined;
  for (const [i, bump] of [[0, 'major'], [1, 'minor'], [2, 'patch']] as const) {
    if (b.nums[i] !== a.nums[i]) return b.nums[i] > a.nums[i] ? bump : undefined;
  }
  return 'none';
}

function ignoreMatcher(globs: string[] | undefined): (name: string) => boolean {
  const res = (globs ?? []).map((g) => new RegExp('^' + g.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$'));
  return (name) => res.some((re) => re.test(name));
}

function settle(raw: Raw[], options: DiffOptions): DiffFinding[] {
  const ignored = ignoreMatcher(options.ignore);
  const findings: DiffFinding[] = [];
  for (const r of raw) {
    const configured = options.rules?.[r.rule];
    if (configured === 'off') continue;
    if (r.tool && ignored(r.tool)) continue;
    const rule = DIFF_RULES[r.rule];
    findings.push({ ...r, severity: configured ?? rule.severity, ...(rule.class ? { class: rule.class } : {}) });
  }
  return findings.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
}

function fmt(n: number): string {
  return n.toLocaleString('en-US');
}
