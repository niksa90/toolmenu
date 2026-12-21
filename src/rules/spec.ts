import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Ajv } from 'ajv';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormatsImport from 'ajv-formats';
import { count, kept, names, type Rule, type RuleFinding } from './rule.js';
import { HIDDEN_SOURCE } from '../sanitize.js';
import { codeFinding, type SeenCode } from '../error-codes.js';
import { LIST_INFO } from '../lists.js';
import { eraOf } from '../menu.js';

// ajv-formats ships CommonJS; under NodeNext its default import is the module object.
const addFormats = ((addFormatsImport as unknown as { default?: unknown }).default ?? addFormatsImport) as (ajv: Ajv | Ajv2020) => void;

const SCHEMA_DIR = fileURLToPath(new URL('../../schemas/', import.meta.url));
const validators = new Map<string, ReturnType<Ajv['compile']> | null>();

/** A validator for one result type ($defs name) of a protocol version, or null when this toolmenu has no schema for it. */
export function resultValidator(version: string, result = 'ListToolsResult') {
  const key = `${version}\0${result}`;
  if (!validators.has(key)) {
    const file = `${SCHEMA_DIR}${version}.json`;
    if (!existsSync(file)) {
      validators.set(key, null);
    } else {
      const schema = JSON.parse(readFileSync(file, 'utf8'));
      // 2025-11-25 and later are draft 2020-12 with $defs; earlier ones are draft-07 with definitions.
      const modernDraft = String(schema.$schema).includes('2020-12');
      const pool = modernDraft ? schema.$defs : schema.definitions;
      if (!pool?.[result]) {
        validators.set(key, null);
      } else {
        const ajv = modernDraft ? new Ajv2020({ strict: false, allErrors: true }) : new Ajv({ strict: false, allErrors: true });
        addFormats(ajv);
        ajv.addSchema(schema, 'mcp');
        validators.set(key, ajv.compile({ $ref: `mcp#/${modernDraft ? '$defs' : 'definitions'}/${result}` }));
      }
    }
  }
  return validators.get(key) ?? null;
}

const listToolsValidator = (version: string) => resultValidator(version, 'ListToolsResult');

export const schema: Rule = {
  id: 'spec/schema',
  severity: 'error',
  summary: 'tools/list results match the official schema for their protocol version',
  run(ctx) {
    if (!ctx.protocolVersion) return [];
    const validate = listToolsValidator(ctx.protocolVersion);
    if (!validate) {
      return [
        {
          severity: 'info',
          message: `This toolmenu has no official schema for protocol ${ctx.protocolVersion}, so the tools/list result wasn't checked against one.`,
          fix: 'Nothing to change on the server; a newer toolmenu may bundle this version\'s schema.',
        },
      ];
    }
    const findings: RuleFinding[] = [];
    if (ctx.clientError && ctx.pages.every((page) => validate(page))) {
      const said = sdkIssues(ctx.clientError);
      findings.push({
        message: `The official MCP SDK client rejected the tools/list result, so ${sdkClients(narrowed(ctx, rejectedForResultType(ctx.protocolVersion, ctx.clientError)), legacyListed(ctx))} list no tools. The result does match the ${ctx.protocolVersion} schema; the SDK said: ${said.summary}`,
        ...(said.detail.length ? { detail: said.detail } : {}),
        fix: 'Fix what the SDK names above, then list the tools with the official client to confirm.',
      });
    }
    // Narrowed only when every page's schema errors are 2026-07-28 fields and the SDK's refusal
    // is resultType's: one page that fails for every client makes the listing fail for all.
    const pageErrors = ctx.pages.map((page) => (validate(page) ? [] : [...(validate.errors ?? [])]));
    const modernOnly = rejectedForResultType(ctx.protocolVersion, ctx.clientError)
      && pageErrors.flat().every((e) => !e.instancePath && e.params && 'missingProperty' in e.params && MODERN_FIELDS.has(String(e.params.missingProperty)));
    ctx.pages.forEach((page, i) => {
      const errors = pageErrors[i];
      if (!errors.length) return;
      const missing = [...new Set(errors.filter((e) => !e.instancePath && e.params && 'missingProperty' in e.params).map((e) => String(e.params.missingProperty)))];
      const first = errors[0];
      findings.push({
        message: `The tools/list result${ctx.pages.length > 1 ? ` (page ${i + 1})` : ''} doesn't match the official ${ctx.protocolVersion} schema${ctx.clientError ? `, and the official MCP SDK client rejects it, so ${sdkClients(narrowed(ctx, modernOnly), legacyListed(ctx))} list no tools` : ', so a strict client may refuse it'}.`,
        detail: errors.slice(0, 5).map((e) => `${e.instancePath || '(result)'} ${e.message}${e.params && 'missingProperty' in e.params ? `: ${e.params.missingProperty}` : ''}`)
          .concat(errors.length > 5 ? [`…and ${errors.length - 5} more`] : []),
        fix: missing.length
          ? `Add ${missing.join(', ')} to the tools/list result${missing.some((m) => m === 'ttlMs' || m === 'cacheScope') ? ` (${ctx.protocolVersion} requires cache hints on it, SEP-2549)` : ''}.`
          : `Fix ${first?.instancePath || 'the result'} first (${first?.message ?? 'see above'}), then rerun.`,
      });
    });
    return findings;
  },
};

export const toolsCapability: Rule = {
  id: 'spec/tools-capability',
  severity: 'error',
  summary: 'The server declares the tools capability',
  run(ctx) {
    if ('tools' in ctx.capabilities) return [];
    return [
      {
        message: `The server doesn't declare the tools capability, so clients don't ask for its tools: the official MCP SDK client returns an empty list without sending tools/list${ctx.menu.tools.length ? '' : ', and that is the menu toolmenu got'}.`,
        fix: 'Declare "tools": {} in the capabilities the server sends at initialize.',
      },
    ];
  },
};

export const duplicateName: Rule = {
  id: 'menu/duplicate-name',
  severity: 'error',
  summary: 'Every tool in the menu has its own name',
  run(ctx) {
    const positions = new Map<string, number[]>();
    ctx.menu.tools.forEach((t, i) => positions.set(t.name, [...(positions.get(t.name) ?? []), i]));
    return [...positions]
      .filter(([, at]) => at.length > 1)
      .map(([name, at]): RuleFinding => ({
        tool: name,
        message: `${at.length} tools are named ${name} (positions ${at.join(', ')}). A call names the tool, so only one of them can be reached; clients may keep either, or reject the whole list (Claude's API refuses duplicate tool names).`,
        fix: `Give each ${name} its own name, or drop the copy if it's the same tool listed twice.`,
      }));
  },
};

/** The tool-name format the spec recommends from 2025-11-25 (SEP-986): 1 to 128 of A-Z a-z 0-9 _ - . */
const TOOL_NAME = /^[A-Za-z0-9_.-]{1,128}$/;
/** The characters reports show as escapes (sanitize.ts): one class, so what's flagged is what's escaped. */
const HIDDEN = new RegExp(HIDDEN_SOURCE, 'u');
const codePoint = (c: string) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;

/**
 * What's wrong with a tool name, or undefined when it fits the spec's format. `hidden`:
 * it has characters that act on a terminal or can't be seen, so it can pass for
 * another name or for none.
 */
export function toolNameProblem(name: string): { why: string; hidden: boolean } | undefined {
  if (TOOL_NAME.test(name)) return undefined;
  const chars = [...name];
  if (chars.length === 0) return { why: 'it is empty', hidden: false };
  const hidden = [...new Set(chars.filter((c) => HIDDEN.test(c)))];
  const other = [...new Set(chars.filter((c) => !HIDDEN.test(c) && !/[A-Za-z0-9_.-]/.test(c)))];
  // Printable ASCII as itself; anything else by code point too, so a lookalike can't hide.
  const shown = other.map((c) => (c === ' ' ? 'a space' : /^[!-~]$/.test(c) ? `"${c}"` : `${codePoint(c)} "${c}"`));
  const parts = [
    ...(hidden.length ? [`characters a terminal acts on or a reader can't see (${hidden.map(codePoint).join(', ')}: controls, invisible or text-direction characters)`] : []),
    ...(shown.length ? [shown.join(', ')] : []),
  ];
  const long = chars.length > 128 ? `${chars.length} characters long, over 128` : '';
  return { why: parts.length ? `it has ${parts.join('; and ')}${long ? `, and is ${long}` : ''}` : `it is ${long}`, hidden: hidden.length > 0 };
}

export const toolName: Rule = {
  id: 'spec/tool-name',
  severity: 'warn',
  summary: "Tool names fit the format the spec recommends: 1 to 128 of A-Z, a-z, 0-9, _, - and .",
  run(ctx) {
    const bad = kept(ctx.menu.tools, ctx).flatMap((t) => {
      const p = toolNameProblem(t.name);
      return p ? [{ tool: t.name, ...p }] : [];
    });
    if (!bad.length) return [];
    // Hidden characters are an error on any protocol: the name can pass for another tool's.
    // Otherwise a recommendation from 2025-11-25 on; before that the spec gave no format.
    const hidden = bad.filter((b) => b.hidden);
    const older = !!ctx.protocolVersion && ctx.protocolVersion < '2025-11-25';
    return [
      {
        ...(bad.length === 1 ? { tool: bad[0].tool } : {}),
        ...(hidden.length ? { severity: 'error' as const } : older ? { severity: 'info' as const } : {}),
        message:
          `${bad.length === 1 ? `The tool name ${bad[0].tool} doesn't` : `${bad.length} tool names don't`} fit the tool name format the MCP spec recommends from 2025-11-25 (1 to 128 characters, A-Z, a-z, 0-9, _, - and .)` +
          `${older ? `; this server speaks ${ctx.protocolVersion}, which gave no format, so it's for the move to 2025-11-25` : ''}. ` +
          (hidden.length
            ? `${hidden.length === 1 ? (bad.length === 1 ? 'It has' : 'One has') : `${hidden.length} have`} characters that are hidden or act on the screen, so what an agent or a person reads isn't the name the server takes. `
            : '') +
          'Clients may refuse such a tool, rename it, or pass it to a model API that refuses it.',
        detail: bad.slice(0, 12).map((b) => `${b.tool}: ${b.why}`).concat(bad.length > 12 ? [`and ${bad.length - 12} more`] : []),
        fix: 'Name tools with letters, digits, _, - and . only (files_read or files.read, not "files read"), at most 128 characters.',
      },
    ];
  },
};

export const discover: Rule = {
  id: 'spec/discover',
  severity: 'info',
  summary: 'Reports when the server only speaks the 2025-era protocol',
  run(ctx) {
    if (ctx.era !== 'legacy') return [];
    // A refused server/discover is spec/discover-refused's, said once there.
    if (ctx.discoverRefused) return [];
    // Held to 2025 (the flag or the config): server/discover was never tried, so the run
    // says nothing about whether the server has it.
    if (ctx.pinned === 'legacy') {
      return [
        {
          message: `This run was held to the 2025 handshake (protocol ${ctx.protocolVersion}) by --protocol legacy or "protocol": "legacy" in the config, so server/discover wasn't tried and whether the server speaks 2026-07-28 wasn't checked. Rules for 2026-07-28 were skipped.`,
          fix: 'Rerun with --protocol auto (or modern) to check the server as a 2026-07-28 client meets it.',
        },
      ];
    }
    // A later process got 2026-07-28: this one's server/discover probe went unanswered in
    // time, and the SDK falls back to 2025 then (stdio). The server does speak 2026-07-28.
    if (ctx.laterModern) {
      return [
        {
          message: `This connection fell back to protocol ${ctx.protocolVersion}: its server/discover probe got no usable answer (on stdio the official SDK falls back to the 2025 handshake after a timeout too). A later process got 2026-07-28, so the server speaks it, but this run was checked as a 2025 server.`,
          fix: 'Rerun with a longer --timeout (the server may start slowly, or this machine was busy), or --protocol modern to require 2026-07-28.',
        },
      ];
    }
    return [
      {
        message: `The server answered with protocol ${ctx.protocolVersion} and no working server/discover, so it isn't on 2026-07-28 yet. Rules for 2026-07-28 were skipped.`,
        fix: 'Nothing to do on 2025; when the server moves to 2026-07-28, implement server/discover and rerun for the 2026 checks.',
      },
    ];
  },
};

export const discoverRefused: Rule = {
  id: 'spec/discover-refused',
  severity: 'warn',
  summary: 'server/discover refused with 401 or 403 while the 2025 handshake serves the menu',
  run(ctx) {
    const status = ctx.discoverRefused;
    if (!status) return [];
    const without = ctx.usedAuth ? 'with the same credentials' : 'without credentials';
    return [
      {
        message: `server/discover got HTTP ${status} while the 2025 handshake (initialize) served the menu ${without}. A client that tries 2026-07-28 first stops at the ${status} and treats the server as one that ${status === 401 ? 'needs a login' : 'refuses access'}: the official TypeScript SDK client (2.4) with versionNegotiation auto fails with "Version negotiation failed: the server ${status === 401 ? 'requires authorization' : 'denied access'} (HTTP ${status})". Its default (legacy) never asks, so this bites as clients move to 2026-07-28. toolmenu fell back to 2025 and checked that.`,
        fix: `Answer server/discover as initialize is answered: ${ctx.usedAuth ? 'with the same credentials' : 'without credentials, since the menu is open'}. A server that doesn't speak 2026-07-28 yet can answer it with the JSON-RPC error a 2025 server sends (method not found), which clients read as "use 2025".`,
      },
    ];
  },
};

export const deprecated: Rule = {
  id: 'spec/deprecated',
  severity: 'info',
  since: '2026-07-28',
  summary: 'Advertises the deprecated logging capability',
  run(ctx) {
    // Of the features 2026-07-28 deprecates, logging is the one a server advertises.
    // Sampling and roots are the client's to declare; a server that asks for them is
    // session/undeclared-input's.
    if ('logging' in ctx.capabilities) {
      return [
        {
          message: 'The server advertises the logging capability, which 2026-07-28 deprecates (SEP-2577), so clients may stop asking for its logs. It can be removed in the first revision released on or after 2027-07-28.',
          fix: 'Stop advertising logging; log to stderr or through OpenTelemetry instead.',
        },
      ];
    }
    return [];
  },
};

/**
 * serverInfo { name, version } is required in the handshake (both protocol
 * generations). Without them reports say "unknown server", and clients and logs
 * can't tell which server or release answered (Netlify sends neither).
 */
export const serverInfo: Rule = {
  id: 'spec/server-info',
  severity: 'warn',
  summary: 'The handshake names the server and its version',
  run(ctx) {
    if (!ctx.serverInfo) return [];
    const { name, version } = ctx.serverInfo;
    // undefined: not sent; '': sent empty (a string, so it passes the schema).
    const gaps = [
      name === undefined ? 'no name' : name === '' ? 'an empty name' : '',
      version === undefined ? 'no version' : version === '' ? 'an empty version' : '',
    ].filter(Boolean);
    if (!gaps.length) return [];
    const who = !name && !version ? 'server or release' : !name ? 'server' : 'release';
    // 2026-07-28 moved serverInfo to each result's _meta, where it is a SHOULD ("Servers
    // SHOULD include this field on every response"); the 2025 handshake requires it.
    const modern = ctx.era === 'modern';
    const absent = name === undefined && version === undefined;
    const named = name ? ` (${name})` : '';
    const cant = `Clients, logs and this report can't tell which ${who} answered.`;
    const message = modern
      ? absent
        ? `The server sends no serverInfo, which 2026-07-28 says servers SHOULD include on every response (io.modelcontextprotocol/serverInfo). ${cant}`
        : `The server's serverInfo has ${gaps.join(' and ')}${named}. ${gaps.every((g) => g.startsWith('an empty')) ? 'Valid, since it is a string, but' : 'The schema requires both when serverInfo is sent, and'} ${cant[0].toLowerCase()}${cant.slice(1)}`
      : `The server's handshake has ${gaps.join(' and ')}${named}, which ${absent ? "the 2025 handshake requires (initialize's serverInfo)" : 'the 2025 handshake requires to be filled'}. ${cant}`;
    return [
      {
        ...(modern ? { severity: 'info' as const } : {}),
        message,
        fix: 'Set serverInfo { name, version } where the server is created, the version from its package.',
      },
    ];
  },
};

export const cacheHints: Rule = {
  id: 'spec/cache-hints',
  severity: 'info',
  since: '2026-07-28',
  summary: 'Cache metadata recommendations (not correctness errors)',
  run(ctx) {
    const findings: RuleFinding[] = [];
    const meta = ctx.menu.listMeta ?? {};
    if (meta.ttlMs === 0) {
      findings.push({
        message: 'tools/list says ttlMs: 0, so clients treat the list as stale the moment it arrives and may fetch it again before every use. Valid per spec, and the default in the official TypeScript SDK v2.',
        fix: 'If the tool set is stable, set a positive ttlMs on tools/list (3600000 is an hour).',
      });
    }
    // With --as identities, spec/cache-scope-public answers this with evidence instead.
    if (meta.cacheScope === 'public' && ctx.usedAuth && (ctx.identities?.length ?? 0) < 2) {
      findings.push({
        message: 'tools/list says cacheScope: "public" on a server that took credentials. Public lets shared caches serve the list to other callers, across authorization contexts. Fine only if the tool set never depends on who is asking.',
        fix: 'If tools depend on the caller\'s account or scopes, set cacheScope: "private" on tools/list.',
      });
    }
    return findings;
  },
};

/**
 * 2026-07-28 stdio, Shutdown: "Servers SHOULD exit promptly when their standard input is
 * closed or reads return end-of-file. This is the primary graceful-shutdown signal and the
 * only portable one." 2025-11-25 has the client close stdin and then signal, and asks
 * nothing of the server, so the rule starts at 2026-07-28. Measured on the main process,
 * as the official SDK client (2.4) closes it: stdin ended, 2 s, then SIGTERM.
 */
export const stdinExit: Rule = {
  id: 'spec/stdin-exit',
  severity: 'warn',
  since: '2026-07-28',
  summary: 'A stdio server exits when its stdin closes',
  run(ctx) {
    const c = ctx.stdinClose;
    if (!c || c.exited) return [];
    return [
      {
        ...(ctx.wrapper ? { confidence: 'unsure' as const } : {}),
        message: `The server didn't exit within 2 s of its stdin closing, so toolmenu's client (the official TypeScript SDK client, 2.4, which waits that long) sent it SIGTERM. The 2026-07-28 stdio transport says servers SHOULD exit promptly when stdin closes: it's the primary graceful-shutdown signal and the only portable one. Every client waits on each session end, and one that doesn't follow up with a signal leaves the process behind.${ctx.wrapper ? ' toolmenu started it through a container (docker run …), so the wait may be the container\'s.' : ''}`,
        fix: "Exit when stdin ends: in Node, process.stdin.on('end', () => process.exit(0)); in Python, return from the read loop at EOF. Timers, open sockets and file watchers otherwise keep the process alive.",
      },
    ];
  },
};

/** The extensions a server declares, by id (capabilities.extensions). */
export function declaredExtensionIds(capabilities: Record<string, unknown>): string[] {
  const e = capabilities.extensions;
  return e && typeof e === 'object' && !Array.isArray(e) ? Object.keys(e) : [];
}

/**
 * 2026-07-28's error-code policy (src/error-codes.ts), on the codes snapshot saw: the lists
 * and resource reads. The version and method probes' codes are said by spec/version-error
 * and spec/unknown-method, which fire on any code but the right one.
 */
export const errorCode: Rule = {
  id: 'spec/error-code',
  severity: 'error',
  since: '2026-07-28',
  summary: 'Error codes are ones 2026-07-28 allows: not -32002 or -32042, nothing undefined in -32020..-32099',
  run(ctx) {
    const seen: SeenCode[] = [];
    for (const r of ctx.lists?.read ?? []) {
      for (const read of [r.first, r.second, r.probe]) if (typeof read?.code === 'number') seen.push({ code: read.code, where: LIST_INFO[r.kind].method });
    }
    for (const r of ctx.resourceReads?.reads ?? []) if (typeof r.code === 'number') seen.push({ code: r.code, where: `resources/read ${r.uri}` });
    for (const r of ctx.appResources ?? []) if (typeof r.code === 'number') seen.push({ code: r.code, where: `resources/read ${r.uri}` });
    const f = codeFinding(seen, ctx.era, declaredExtensionIds(ctx.capabilities));
    return f ? [{ message: f.message, ...(f.detail ? { detail: f.detail } : {}), fix: f.fix }] : [];
  },
};

/**
 * 2026-07-28 caching: servers MUST apply the same cacheScope to all pages of a list. A page
 * with none fails the schema (spec/schema, lists/schema), so only values that differ count.
 */
export const cacheScopePages: Rule = {
  id: 'spec/cache-scope-pages',
  severity: 'error',
  since: '2026-07-28',
  summary: 'Every page of a list carries the same cacheScope',
  run(ctx) {
    const lists: { method: string; pages: Record<string, unknown>[] }[] = [
      { method: 'tools/list', pages: ctx.pages },
      ...(ctx.lists?.read ?? []).filter((r) => !r.first.error).map((r) => ({ method: LIST_INFO[r.kind].method, pages: r.first.pages })),
    ];
    const findings: RuleFinding[] = [];
    for (const { method, pages } of lists) {
      const scopes = pages.map((p) => (typeof p.cacheScope === 'string' ? p.cacheScope : undefined));
      const values = [...new Set(scopes.filter((v): v is string => v !== undefined))];
      if (values.length < 2) continue;
      const byValue = values.map((v) => `${JSON.stringify(v)} on page${scopes.filter((x) => x === v).length === 1 ? '' : 's'} ${scopes.flatMap((x, i) => (x === v ? [i + 1] : [])).join(', ')}`);
      const shared = values.includes('public');
      findings.push({
        message: `${method}'s ${pages.length} pages carry different cacheScope values: ${byValue.join('; ')}. Servers MUST apply the same cacheScope to all pages of a list, so a client can cache the list as one.${shared ? ' A shared cache may serve the "public" pages to other callers while the rest stay private to this one.' : ''}`,
        fix: `Set one cacheScope for the whole ${method} result and send it on every page${shared ? ': "private" if any page depends on the caller' : ''}.`,
      });
    }
    return findings;
  },
};

// _meta key rules, which extension identifiers follow "with a mandatory prefix"
// (2026-07-28 ServerCapabilities.extensions; MetaObject): labels that start with a
// letter and end with a letter or digit, dots between, then a slash and a name that
// starts and ends alphanumeric.
const LABEL = '[A-Za-z](?:[A-Za-z0-9-]*[A-Za-z0-9])?';
const EXTENSION_ID = new RegExp(`^${LABEL}(?:\\.${LABEL})*/[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$`);

/**
 * The extensions a server declares: each key an identifier in _meta key form with a
 * vendor prefix (io.modelcontextprotocol/ui), each value a settings object ({} for none).
 * A client looks an extension up by its exact identifier, so one spelled otherwise reads
 * as not declared.
 */
export const extensionId: Rule = {
  id: 'spec/extension-id',
  severity: 'warn',
  summary: 'Declared extensions are identified as the spec says: vendor-prefix/name, with a settings object',
  run(ctx) {
    const e = ctx.capabilities.extensions;
    if (e === undefined) return [];
    if (typeof e !== 'object' || e === null || Array.isArray(e)) {
      return [
        {
          message: `capabilities.extensions is ${Array.isArray(e) ? 'a list' : JSON.stringify(e)}, not an object of extension identifiers, so clients find none of the extensions it means to declare.`,
          fix: 'Declare extensions as an object: { "io.modelcontextprotocol/ui": {} }, one key per extension, {} when it has no settings.',
        },
      ];
    }
    // One entry per extension: its identifier, its settings, or both.
    const named: string[] = [];
    const unset: string[] = [];
    for (const [id, settings] of Object.entries(e as Record<string, unknown>)) {
      if (!EXTENSION_ID.test(id)) named.push(`"${id}": ${id.includes('/') ? 'not in vendor-prefix/name form (labels start with a letter; the name starts and ends alphanumeric)' : 'no vendor prefix (the spec makes one mandatory: io.modelcontextprotocol/ui, com.example/feature)'}`);
      else if (typeof settings !== 'object' || settings === null || Array.isArray(settings)) unset.push(`"${id}": its settings are ${JSON.stringify(settings)}, not an object ({} for none)`);
    }
    const out: RuleFinding[] = [];
    if (named.length) {
      const one = named.length === 1;
      out.push({
        message: `${one ? 'An extension the server declares is' : `${named.length} extensions the server declares are`} not identified as the spec says, so a client that looks ${one ? 'it' : 'them'} up by identifier finds ${one ? 'it' : 'them'} not declared: ${named[0]}${one ? '.' : '…'}`,
        ...(one ? {} : { detail: named }),
        fix: 'Use the identifier the extension\'s spec gives (io.modelcontextprotocol/ui for MCP Apps, io.modelcontextprotocol/tasks for Tasks), or your reverse-DNS prefix for your own, with {} or a settings object as the value.',
      });
    }
    if (unset.length) {
      const one = unset.length === 1;
      out.push({
        message: `${one ? 'An extension the server declares has' : `${unset.length} extensions the server declares have`} settings that aren't an object, which the 2026-07-28 schema requires (a settings object per extension, {} for none), so a client that reads ${one ? 'its' : 'their'} settings may reject or ignore ${one ? 'it' : 'them'}: ${unset[0]}${one ? '.' : '…'}`,
        ...(one ? {} : { detail: unset }),
        fix: 'Give each extension an object as its value: {} when it has no settings.',
      });
    }
    return out;
  },
};

export const taskRequired: Rule = {
  id: 'spec/task-required',
  severity: 'info',
  summary: 'Tools that only run as tasks (execution.taskSupport: "required")',
  run(ctx) {
    const required = kept(ctx.menu.tools, ctx).filter((t) => {
      const e = t.execution as { taskSupport?: unknown } | undefined;
      return typeof e === 'object' && e !== null && e.taskSupport === 'required';
    });
    if (!required.length) return [];
    const list = required.map((t) => t.name);
    const one = list.length === 1;
    const modern = ctx.era === 'modern';
    return [
      {
        ...(one ? { tool: list[0] } : {}),
        message: modern
          ? `${one ? `${list[0]} is` : `${names(list, 6)} are`} marked execution.taskSupport: "required", a 2025-11-25 field. 2026-07-28 moved Tasks to the io.modelcontextprotocol/tasks extension, where the server decides per request whether to answer with a task, so clients on 2026-07-28 ignore it.`
          : `${one ? `${list[0]} runs` : `${names(list, 6)} run`} only as a task (execution.taskSupport: "required"), so a client without Tasks support can't call ${one ? 'it' : 'them'}: the call is refused, not run. Most clients don't support Tasks yet.`,
        ...(one ? {} : { detail: [list.join(', ')] }),
        fix: modern
          ? 'Drop execution from the tool definitions; answer with a task only when the request declares the io.modelcontextprotocol/tasks extension.'
          : `If ${one ? 'it' : 'they'} can also answer in one go, mark ${one ? 'it' : 'them'} "optional", so clients without Tasks can call ${one ? 'it' : 'them'}; otherwise say in the README which clients can.`,
      },
    ];
  },
};

/**
 * Who a rejection by the official SDK client reaches. `modernOnly`: the rejection is about
 * something only 2026-07-28 asks for (resultType, a -32020 header check), so it reaches the
 * clients that negotiate that revision, which the SDK does only when asked: its
 * versionNegotiation defaults to 'legacy', the 2025 handshake ("The default is 'legacy'",
 * its ClientOptions docs in @modelcontextprotocol/client 2.4 to 2.6, read 2026-12-20).
 * Whether default clients get through depends on the server speaking 2025 too, so that's
 * said only with `legacyTools`: what a 2025 connection in this run listed (legacyListed).
 * Anything else (a tool without inputSchema) fails on either handshake.
 */
export function sdkClients(modernOnly: boolean, legacyTools?: number): string {
  if (!modernOnly) return 'clients built on it';
  const legacy = legacyTools ? `; on the SDK's default, the 2025 handshake, this server listed ${count(legacyTools, 'tool')}` : '';
  return `clients built on it that negotiate 2026-07-28 (versionNegotiation 'auto' or a pin${legacy})`;
}

/** snapshot on a 2026-07-28 server: how many tools a 2025 connection listed, when it listed some and the SDK client took them. */
export function legacyListed(ctx: { legacyEra?: import('../era.js').LegacyEra }): number | undefined {
  const legacy = ctx.legacyEra;
  return legacy?.tools?.length && !legacy.sdkRejected ? legacy.tools.length : undefined;
}

/**
 * A rejection narrowed to 2026-07-28 clients only on what this run saw: a 2025 connection
 * listed tools and the SDK client took them, so the default clients get through. Refused,
 * rejected, inconclusive or not tried (--protocol, the era rules off): the message names
 * every client, as before.
 */
export const narrowed = (ctx: { legacyEra?: import('../era.js').LegacyEra }, modernOnly: boolean): boolean =>
  modernOnly && legacyListed(ctx) !== undefined;

/** Result fields 2026-07-28 added; a 2025 handshake never asks for them. */
const MODERN_FIELDS = new Set(['resultType', 'ttlMs', 'cacheScope']);

/**
 * The SDK client refused a 2026-07-28 result over resultType alone, which it checks on that
 * revision only: its one-line errors "Invalid result for tools/list: missing required
 * resultType — …" and "Unsupported result type 'done' for resources/read". A multi-line
 * error is a list of schema issues, which may name more than resultType.
 */
export function rejectedForResultType(protocolVersion: string | undefined, clientError: string | undefined): boolean {
  const said = (clientError ?? '').trim();
  // resources/read keeps only the error's first line; an issue list's first line ends in "[",
  // which neither pattern matches, so the patterns alone keep it out.
  return eraOf(protocolVersion) === 'modern' && !said.includes('\n')
    && (/Invalid result for \S+: missing required resultType\b/.test(said) || /Unsupported result type '[^']*' for \S+$/.test(said));
}

/**
 * The SDK's rejection, readable: "Invalid result for tools/list: [ {...zod issues...} ]"
 * spans many lines, and its first line alone said only "…tools/list: [" (the
 * @pipeworx servers, bench 2026-11-09). Each issue becomes a detail line, "path: message".
 */
export function sdkIssues(error: string): { summary: string; detail: string[] } {
  const at = error.indexOf('[');
  if (at !== -1) {
    try {
      const issues = JSON.parse(error.slice(at)) as { path?: unknown[]; message?: string }[];
      if (Array.isArray(issues) && issues.length) {
        const detail = issues.slice(0, 10).map((i) => `${(i.path ?? []).join('.') || '(the result)'}: ${i.message ?? 'invalid'}`);
        if (issues.length > 10) detail.push(`…and ${issues.length - 10} more`);
        return { summary: `${error.slice(0, at).trim().replace(/:$/, '')}, ${issues.length === 1 ? 'one problem' : `${issues.length} problems`}.`, detail };
      }
    } catch {
      // Not JSON after all: said as text below.
    }
  }
  const flat = error.replace(/\s+/g, ' ').trim();
  return { summary: flat.length > 300 ? `${flat.slice(0, 297)}…` : flat, detail: [] };
}

