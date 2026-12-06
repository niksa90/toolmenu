/*
 * Which clients can reach the server (plan 0.31, phase 1): a 2025 client against a
 * 2026-07-28 server, the same tool on both protocols, version and method errors, and
 * a 2025 server that leaves server/discover unanswered. snapshot gathers what these
 * read (src/era.ts); they run only on what was gathered.
 */
import { eraDifferences, unstable, UNKNOWN_METHOD, UNSUPPORTED_VERSION, versionList } from '../era.js';
import { compareMenus } from '../compare.js';
import type { RawAnswer } from '../raw.js';
import { clip, count, names, type Rule } from './rule.js';

/** What the official TypeScript SDK client (2.4) does by default: versionNegotiation is 'legacy'. */
const SDK_DEFAULT = 'the official TypeScript SDK client (2.4) connects with initialize unless it is set to try 2026-07-28 first (versionNegotiation defaults to legacy)';

/** What a client meets when a request goes unanswered. */
const UNANSWERED = 'JSON-RPC says a server MUST answer every request: a client gets nothing back and waits out its own timeout.';

export const eraCoverage: Rule = {
  id: 'spec/era-coverage',
  severity: 'warn',
  since: '2026-07-28',
  summary: 'A 2026-07-28 server also answers the 2025 handshake',
  run(ctx) {
    const refused = ctx.legacyEra?.refused;
    if (!refused) return [];
    const how = [refused.code !== undefined ? String(refused.code) : '', refused.status !== undefined ? `HTTP ${refused.status}` : ''].filter(Boolean).join(', ');
    const said = refused.message ? `“${clip(refused.message, 160)}”` : 'an error';
    const named = refused.supported?.length
      ? ` The error names ${versionList(refused.supported)}, so a client can say what to upgrade to.`
      : ' The error doesn\'t name the versions the server supports, which the spec says a server that refuses initialize SHOULD do (-32022 with data.supported), so a client can\'t say what to upgrade to.';
    return [
      {
        message: `The server refused the 2025 handshake: initialize in protocol 2025-11-25 got ${said}${how ? ` (${how})` : ''}. Every client that connects with initialize fails here, and a 2025 client has no way to move up to 2026-07-28 on its own: ${SDK_DEFAULT}.${named}`,
        fix: refused.supported?.length
          ? 'Serve initialize as well as server/discover (the TypeScript SDK\'s serveStdio and createMcpHandler do, unless given legacy: \'reject\'), or keep refusing it if 2025 clients are left out on purpose.'
          : 'Serve initialize as well as server/discover (the TypeScript SDK\'s serveStdio and createMcpHandler do, unless given legacy: \'reject\'); if 2025 clients are left out on purpose, refuse it with -32022 and data: { supported: ["2026-07-28"] }.',
      },
    ];
  },
};

export const eraVariance: Rule = {
  id: 'menu/era-variance',
  severity: 'warn',
  since: '2026-07-28',
  summary: 'A tool listed on both protocols is defined the same on both',
  run(ctx) {
    const legacy = ctx.legacyEra;
    if (!legacy?.tools || !legacy.second) return [];
    // Each era's own menu must hold still, or the difference is that rule's, not this one's.
    if (ctx.secondList && compareMenus(ctx.menu.tools, ctx.secondList).length) return [];
    if (unstable(legacy.tools, legacy.second)) return [];
    // And across processes (stdio) or connections (HTTP): without a second one to compare
    // (--processes 1), a menu that differs per process would read as differing per protocol.
    if (!ctx.probes?.some((p) => p.tools)) return [];
    if (ctx.probes.some((p) => p.tools && unstable(ctx.menu.tools, p.tools))) return [];
    const { differ } = eraDifferences(ctx.menu.tools, legacy.tools);
    const shown = differ.filter((d) => !ctx.isIgnored?.(d.tool));
    if (!shown.length) return [];
    return [
      {
        ...(shown.length === 1 ? { tool: shown[0].tool } : {}),
        message: `${count(shown.length, 'tool')} ${shown.length === 1 ? 'is' : 'are'} listed on both protocols but defined differently on each: a 2025 client and a 2026-07-28 client get different tools under the same name, so a prompt, an eval or a scenario written with one client misfires on the other. Compared as clients read them (title, description, schemas, annotations), with a root $schema left out.`,
        detail: shown.slice(0, 10).map((d) => `${d.tool}: ${names(d.fields)} differ${d.fields.length === 1 ? 's' : ''}`).concat(shown.length > 10 ? [`…and ${shown.length - 10} more`] : []),
        fix: 'Build each tool once and serve that definition on both protocols. If a tool must work differently on one, give it another name there.',
      },
    ];
  },
};

/**
 * An answer that says nothing about the server's version or method handling: a refusal
 * for access or load, or no answer over HTTP (the network's as often as the server's).
 * Over stdio, with the control answered on the same process, no answer is the server's.
 */
function inconclusive(a: RawAnswer | undefined, transport: string | undefined, probes?: { timeoutMs?: number; connectMs?: number }): boolean {
  if (!a) return true;
  // Silence counts only when the main process started and answered in under half the
  // timeout: a fresh process is then unlikely to have been still starting.
  if (transport === 'stdio' && a.none === 'timeout') return !(probes?.timeoutMs && probes.connectMs !== undefined && probes.connectMs < probes.timeoutMs / 2);
  if (a.status !== undefined && [401, 403, 407, 408, 429, 502, 503, 504].includes(a.status)) return true;
  return a.none !== undefined && !(a.status !== undefined && a.status !== 200 && a.none === 'body');
}

/** How long a stdio probe went unanswered, and why the server, not the start, is the cause. */
function waited(p: { timeoutMs?: number; connectMs?: number } | undefined): string {
  const s = (ms: number) => `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;
  return `toolmenu waited its --timeout${p?.timeoutMs ? `, ${s(p.timeoutMs)}` : ''}, where the main process started and answered in ${p?.connectMs !== undefined ? s(p.connectMs) : 'less'}; a tools/list sent after it on the same process was answered`;
}

function said(a: RawAnswer): string {
  if (a.error) return `error ${typeof a.error.code === 'number' ? a.error.code : JSON.stringify(a.error.code)}${typeof a.error.message === 'string' && a.error.message ? ` (“${clip(a.error.message, 120)}”)` : ''}`;
  if (a.result !== undefined) return 'a result, as if nothing were wrong';
  if (a.status !== undefined) return `HTTP ${a.status} with no JSON-RPC answer in its body${a.headers?.['content-type'] ? ` (${clip(a.headers['content-type'], 40)})` : ''}`;
  if (a.none === 'timeout') return 'no answer';
  return 'no JSON-RPC answer';
}

export const versionError: Rule = {
  id: 'spec/version-error',
  severity: 'error',
  since: '2026-07-28',
  summary: 'A request in an unsupported version gets -32022 with data.supported',
  run(ctx) {
    const a = ctx.wireProbes?.control?.result !== undefined ? ctx.wireProbes.version : undefined;
    if (!a || inconclusive(a, ctx.transport, ctx.wireProbes)) return [];
    const http = ctx.transport === 'http';
    const wrong: string[] = [];
    let then: string;
    const code = a.error?.code;
    const supported = (a.error?.data as { supported?: unknown } | undefined)?.supported;
    const list = Array.isArray(supported) && supported.every((v) => typeof v === 'string') && supported.length ? (supported as string[]) : undefined;
    if (a.none === 'timeout') {
      wrong.push(`it was never answered (${waited(ctx.wireProbes)})`);
      then = UNANSWERED;
    } else if (code !== -32022) {
      wrong.push(`it got ${said(a)}, not -32022 UnsupportedProtocolVersion`);
      then = a.result !== undefined
        ? 'A client on a version the server doesn\'t speak is answered anyway, in a format it may misread, and never told.'
        : 'A dual-era client that meets this answer at server/discover (the official TypeScript SDK client 2.4, versionNegotiation auto) takes the server for a 2025 one and falls back to initialize, without learning which versions it speaks.';
    } else if (!list) {
      wrong.push('its -32022 has no data.supported list');
      then = 'A dual-era client that meets this answer at server/discover (the official TypeScript SDK client 2.4, versionNegotiation auto) can\'t retry in a version both speak, so it falls back to initialize.';
    } else if (ctx.protocolVersion && !list.includes(ctx.protocolVersion)) {
      wrong.push(`data.supported lists ${versionList(list)} but not ${ctx.protocolVersion}, which the server negotiated`);
      then = 'A client retries in a version data.supported names; one the server doesn\'t speak fails again, and the version it does speak is never tried.';
    } else then = '';
    if (http && a.status !== 400) {
      wrong.push(`over HTTP the status was ${a.status}, not 400`);
      if (!then) then = `The transport says a server MUST answer an unsupported version with 400 and the version error. The official TypeScript SDK client reads the JSON-RPC body whatever the status, but a client or proxy that goes by the status takes HTTP ${a.status} for ${a.status! < 300 ? 'a success' : 'another failure'}.`;
    }
    if (!wrong.length) return [];
    return [
      {
        message: `A request in protocol ${UNSUPPORTED_VERSION} (tools/list, ${http ? 'the MCP-Protocol-Version header and _meta agreeing' : 'in _meta'}) wasn't refused as the spec says: ${wrong.join('; ')}. ${then}`.trim(),
        fix: `Answer a request in a version the server doesn't speak with -32022 UnsupportedProtocolVersion and data: { supported: [${JSON.stringify(ctx.protocolVersion ?? '2026-07-28')}], requested }${http ? ', with HTTP 400' : ''}. The TypeScript SDK's serveStdio and createMcpHandler do.`,
      },
    ];
  },
};

export const unknownMethod: Rule = {
  id: 'spec/unknown-method',
  severity: 'error',
  since: '2026-07-28',
  summary: 'An unknown method gets -32601 (HTTP 404)',
  run(ctx) {
    const a = ctx.wireProbes?.control?.result !== undefined ? ctx.wireProbes.method : undefined;
    if (!a || inconclusive(a, ctx.transport, ctx.wireProbes)) return [];
    const http = ctx.transport === 'http';
    const codeRight = a.error?.code === -32601;
    const statusRight = !http || a.status === 404;
    if (codeRight && statusRight) return [];
    const wrong = [...(codeRight ? [] : [a.none === 'timeout' ? `it was never answered (${waited(ctx.wireProbes)})` : `it got ${said(a)}, not -32601 Method not found`]), ...(statusRight ? [] : [`over HTTP the status was ${a.status}, not 404`])];
    const then = codeRight
      ? `The JSON-RPC error is right; the status isn't, and the transport says a server MUST answer an unknown method with 404 and -32601. A client that goes by the status first takes HTTP ${a.status} for something other than a missing method.`
      : a.none === 'timeout'
      ? UNANSWERED
      : `A client that sends a method the server lacks (a newer revision's, or an extension's) can't tell that apart from ${a.result !== undefined ? 'a method that worked' : 'another failure'}, so it can't fall back.`;
    return [
      {
        message: `A request for a method no revision defines (${UNKNOWN_METHOD}, in 2026-07-28) wasn't answered as the spec says: ${wrong.join('; ')}. ${then}`,
        fix: `Answer methods the server doesn't implement with -32601 Method not found${http ? ' and HTTP 404' : ''}.`,
      },
    ];
  },
};

export const discoverSilentRule: Rule = {
  id: 'spec/discover-silent',
  severity: 'warn',
  summary: 'A 2025 stdio server answers server/discover, if only with an error',
  run(ctx) {
    const silent = ctx.discoverSilent;
    if (!silent) return [];
    const s = (ms: number) => `${Math.round(ms / 1000)} s`;
    return [
      {
        message: `server/discover went unanswered: toolmenu waited for it until its --timeout (${s(silent.timeoutMs)}) ran out, then fell back to initialize, and a second process answered initialize while server/discover stayed unanswered. JSON-RPC says a server MUST answer every request. A client that tries 2026-07-28 first (the official TypeScript SDK client 2.4 with versionNegotiation auto) waits out its probe timeout, 60 s unless set, before every start of this server.`,
        fix: 'Answer server/discover, like any method the server doesn\'t know, with a JSON-RPC error (-32601 Method not found): clients read that as "use 2025" at once.',
      },
    ];
  },
};
