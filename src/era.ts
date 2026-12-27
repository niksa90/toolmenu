/*
 * Which clients can reach the server (plan 0.31, phase 1). After a 2026-07-28
 * connection: one more as a 2025 client (era coverage), and a request in a version
 * the server can't speak and one with a method it doesn't know (version and method
 * errors). After a 2025 stdio connection whose server/discover went unanswered: one
 * process that shows it was the server's silence, not a slow start.
 * Protocol probes only: nothing here calls a tool.
 */
import { connect, listTools, type Connection, type Target } from './connect.js';
import { canonical } from './compare.js';
import { patiently, tooMany } from './failures.js';
import { buildMenu } from './menu.js';
import { modernRequest, rawHttp, RawProcess, type RawAnswer, type RawError } from './raw.js';
import type { MenuTool } from './types.js';

/** The version the spec's own example names as one no server speaks. */
export const UNSUPPORTED_VERSION = '1900-01-01';
/** A method no revision defines, for the unknown-method probe. */
export const UNKNOWN_METHOD = 'toolmenu/probe-unknown';
/** The 2025 revision a 2025 client asks for. */
export const LEGACY_VERSION = '2025-11-25';

/** What the connection as a 2025 client got. */
export interface LegacyEra {
  /** It connected: the version it negotiated, and the menu listed twice. */
  version?: string;
  tools?: MenuTool[];
  second?: MenuTool[];
  /** The official SDK client refused that 2025 menu (it was still read off the wire). */
  sdkRejected?: string;
  /** initialize got an error answer. */
  refused?: {
    /** The JSON-RPC error code, when the answer had one. */
    code?: number;
    /** HTTP: the status. */
    status?: number;
    message: string;
    /** Versions the error names: data.supported, or dates in its message. */
    supported?: string[];
  };
  /** Neither: the process didn't start, a timeout, the network, a login. Coverage unknown. */
  unknown?: string;
}

/** The versions a server answered on, oldest first (menu file: server.eras). */
export function erasOf(mainVersion: string | undefined, legacy: LegacyEra | undefined): string[] | undefined {
  if (!legacy || !mainVersion || (legacy.unknown && !legacy.version)) return undefined;
  const eras = new Set([mainVersion]);
  if (legacy.version) eras.add(legacy.version);
  return [...eras].sort();
}

/** Connect as a 2025 client (initialize only), list twice, close. */
export async function legacyEra(target: Target, timeoutMs: number): Promise<LegacyEra> {
  let c: Connection;
  try {
    c = await patiently(() => connect({ ...target, protocol: 'legacy' }, { timeoutMs }), { error: tooMany });
  } catch (error) {
    // Only an answer to initialize counts as refused; anything else leaves coverage unknown.
    const refused = refusal(error);
    return refused ? { refused } : { unknown: firstLine(error) };
  }
  try {
    if (c.era !== 'legacy') return { unknown: `the 2025 handshake negotiated ${c.protocolVersion ?? 'no version'}` };
    const server = { name: c.server.name, version: c.server.version, protocolVersion: c.protocolVersion, era: c.era };
    const first = await listTools(c, { timeoutMs });
    const second = await listTools(c, { timeoutMs });
    return {
      version: c.protocolVersion,
      ...(first.clientError ? { sdkRejected: first.clientError } : {}),
      tools: buildMenu(first.tools, server, first.listMeta).tools,
      second: buildMenu(second.tools, server, second.listMeta).tools,
    };
  } catch (error) {
    // initialize was answered: a 2025 client gets in, but listing failed. Said, not judged.
    return { version: c.protocolVersion, unknown: `tools/list failed on the 2025 handshake: ${firstLine(error)}` };
  } finally {
    await c.close().catch(() => {});
  }
}

/**
 * The error answer to initialize in a failed connect, if there was one: a JSON-RPC
 * error (any transport), or over HTTP a 400 (what a version error is over HTTP),
 * whatever its body. A 401, 403, 407, 408, 429 or 5xx is about access or load, not the
 * version, unless its body is a -32022 or lists supported versions (dates).
 */
export function refusal(error: unknown): LegacyEra['refused'] | undefined {
  for (let e = error as Record<string, unknown> | undefined, depth = 0; e && depth < 6; e = e.cause as Record<string, unknown> | undefined, depth++) {
    if (typeof e !== 'object') break;
    if (typeof e.code === 'number' && e.code !== 0 && Number.isInteger(e.code) && e.code < 0) {
      return withSupported({ code: e.code, message: String(e.message ?? ''), data: e.data });
    }
    const data = e.data as { status?: unknown; text?: unknown } | undefined;
    if (typeof data?.status === 'number' && (e.constructor as { name?: string } | undefined)?.name === 'SdkHttpError') {
      const status = data.status;
      const body = typeof data.text === 'string' ? data.text : '';
      const answer = anyError(body);
      // Access, load or a gateway: not an answer about the version, unless the body says
      // it is one (-32022, or the versions the server supports).
      const listed = (answer?.data as { supported?: unknown } | undefined)?.supported;
      const aboutVersion = answer?.code === -32022 || (Array.isArray(listed) && listed.length > 0 && listed.every((v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)));
      if (!aboutVersion && (status === 401 || status === 403 || status === 407 || status === 408 || status === 429 || status >= 500)) return undefined;
      if (answer && typeof answer.code === 'number') return { ...withSupported({ code: answer.code, message: String(answer.message ?? ''), data: answer.data }), status };
      if (status === 400) return { status, message: body.trim().slice(0, 300) };
      return undefined;
    }
  }
  return undefined;
}

/** A JSON-RPC error in a body (JSON, or an event stream's data lines), whatever its id: an initialize answer's id is the client's. */
function anyError(body: string): RawError | undefined {
  const tries = [body, ...body.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5))];
  for (const t of tries) {
    try {
      const v = JSON.parse(t) as { error?: unknown };
      if (typeof v?.error === 'object' && v.error !== null) return v.error as RawError;
    } catch {
      // Not JSON.
    }
  }
  return undefined;
}

function withSupported(e: { code: number; message: string; data?: unknown }): NonNullable<LegacyEra['refused']> {
  return { code: e.code, message: e.message, ...(supportedIn(e.data, e.message) ? { supported: supportedIn(e.data, e.message) } : {}) };
}

/**
 * data.supported when it's a list of strings, else the dates the message names other
 * than the version asked for ("Unsupported protocol version: 2025-11-25" names only
 * the one it refuses).
 */
export function supportedIn(data: unknown, message: string, requested: string = LEGACY_VERSION): string[] | undefined {
  const listed = (data as { supported?: unknown } | undefined)?.supported;
  if (Array.isArray(listed) && listed.length && listed.every((v) => typeof v === 'string')) return listed as string[];
  const dates = [...new Set(message.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [])].filter((d) => d !== requested);
  return dates.length ? dates : undefined;
}

/** What the version and method probes got. */
export interface WireProbes {
  /**
   * The control: tools/list in the negotiated version, sent the same way, after the
   * version probe. Without a result to it, the other answers say nothing about versions
   * or methods (the raw request isn't served at all: a login, a gateway).
   */
  control?: RawAnswer;
  /** tools/list in version 1900-01-01. */
  version?: RawAnswer;
  /** An unknown method, in 2026-07-28. */
  method?: RawAnswer;
}

/**
 * On a 2026-07-28 server: tools/list in 1900-01-01 (over HTTP, the header and `_meta`
 * agree, so the answer is about the version, not a mismatch), and a method no
 * revision defines. Over stdio both go to one fresh process.
 */
export async function wireProbes(target: Target, timeoutMs: number, which: { version: boolean; method: boolean }, negotiated: string = '2026-07-28'): Promise<WireProbes> {
  const control = modernRequest('toolmenu-control-probe', 'tools/list', negotiated);
  const version = modernRequest('toolmenu-version-probe', 'tools/list', UNSUPPORTED_VERSION);
  const method = modernRequest('toolmenu-method-probe', UNKNOWN_METHOD, negotiated);
  // The version probe first: on stdio, the official SDK's serveStdio takes the first
  // request's version for the whole process and serves later ones in any version.
  if (target.kind === 'http') {
    const v = which.version ? await rawHttp(target, version, { protocolVersion: UNSUPPORTED_VERSION, timeoutMs }) : undefined;
    const c = await rawHttp(target, control, { protocolVersion: negotiated, timeoutMs });
    if (c.result === undefined) return { control: c };
    const m = which.method ? await rawHttp(target, method, { protocolVersion: negotiated, timeoutMs }) : undefined;
    return { control: c, ...(v ? { version: v } : {}), ...(m ? { method: m } : {}) };
  }
  let p: RawProcess;
  try {
    p = await RawProcess.start(target);
  } catch {
    return {};
  }
  try {
    const v = which.version ? await p.request(version, timeoutMs) : undefined;
    const c = await p.request(control, timeoutMs);
    if (c.result === undefined) return { control: c };
    const m = which.method ? await p.request(method, timeoutMs) : undefined;
    return { control: c, ...(v ? { version: v } : {}), ...(m ? { method: m } : {}) };
  } finally {
    await p.close();
  }
}

/** How long a reply to server/discover is waited for once initialize, sent after it, is answered. */
export const DISCOVER_GRACE_MS = 2_000;

/**
 * A 2025 stdio server whose server/discover went unanswered for the whole probe
 * timeout: was it silence, or a slow start? One fresh process gets server/discover
 * and then initialize. If initialize is answered and server/discover still isn't
 * DISCOVER_GRACE_MS later, the server left it unanswered. Anything else (no answer to
 * initialize, the process ending) proves nothing: false.
 */
export async function discoverSilent(target: Target, timeoutMs: number): Promise<boolean> {
  if (target.kind !== 'stdio') return false;
  let p: RawProcess;
  try {
    p = await RawProcess.start(target);
  } catch {
    return false;
  }
  try {
    let discoverAnswered = false;
    const discover = p.request(modernRequest('toolmenu-discover-probe', 'server/discover'), timeoutMs).then((a) => {
      discoverAnswered = !a.none;
      return a;
    });
    const init = await p.request(
      { id: 'toolmenu-initialize', method: 'initialize', params: { protocolVersion: LEGACY_VERSION, capabilities: {}, clientInfo: { name: 'toolmenu', version: '0' } } },
      timeoutMs,
    );
    if (init.none || init.error) return false;
    // An error with no id while both were waiting: likely server/discover's answer.
    if (discoverAnswered || p.unattributed) return false;
    const late = await Promise.race([discover, new Promise<undefined>((r) => setTimeout(() => r(undefined), DISCOVER_GRACE_MS))]);
    return (late === undefined || late.none === 'timeout') && !p.unattributed;
  } finally {
    await p.close();
  }
}

/**
 * A tool as a client sees it, for comparing eras: description, title, schemas and
 * annotations, with what differs by era and no client reads taken out (a root
 * `$schema`: mastra adds it on one protocol only; the 2020-12 dialect is the default
 * on both).
 */
function asSeen(t: MenuTool): string {
  const schema = (s: unknown) => {
    if (typeof s !== 'object' || s === null || Array.isArray(s)) return s;
    const { $schema: _dialect, ...rest } = s as Record<string, unknown>;
    return rest;
  };
  return canonical({ title: t.title, description: t.description, inputSchema: schema(t.inputSchema), outputSchema: schema(t.outputSchema), annotations: t.annotations });
}

/** Two listings of the same era that differ as a client sees them (the era's own menu isn't stable). */
export function unstable(a: MenuTool[], b: MenuTool[]): boolean {
  if (a.length !== b.length) return true;
  const byName = new Map(b.map((t) => [t.name, asSeen(t)]));
  return a.some((t) => byName.get(t.name) !== asSeen(t));
}

/** Tools both eras list, defined differently; and tools only one lists. */
export function eraDifferences(modern: MenuTool[], legacy: MenuTool[]): { differ: { tool: string; fields: string[] }[]; onlyModern: string[]; onlyLegacy: string[] } {
  const legacyByName = new Map(legacy.map((t) => [t.name, t]));
  const modernNames = new Set(modern.map((t) => t.name));
  const differ: { tool: string; fields: string[] }[] = [];
  for (const t of modern) {
    const l = legacyByName.get(t.name);
    if (!l || asSeen(t) === asSeen(l)) continue;
    const fields = (['title', 'description', 'inputSchema', 'outputSchema', 'annotations'] as const).filter((f) => {
      const one = f === 'inputSchema' || f === 'outputSchema' ? asSeenField(t[f]) : canonical(t[f]);
      const two = f === 'inputSchema' || f === 'outputSchema' ? asSeenField(l[f]) : canonical(l[f]);
      return one !== two;
    });
    differ.push({ tool: t.name, fields });
  }
  return {
    differ,
    onlyModern: modern.filter((t) => !legacyByName.has(t.name)).map((t) => t.name),
    onlyLegacy: legacy.filter((t) => !modernNames.has(t.name)).map((t) => t.name),
  };
}

function asSeenField(s: unknown): string {
  if (typeof s !== 'object' || s === null || Array.isArray(s)) return canonical(s);
  const { $schema: _dialect, ...rest } = s as Record<string, unknown>;
  return canonical(rest);
}

const firstLine = (error: unknown) => {
  const e = error as { headline?: string; message?: string };
  return (e?.headline ?? e?.message ?? String(error)).split('\n')[0].trim();
};

/**
 * The report's line on which clients reach a 2026-07-28 server: both eras (with the
 * tools only one lists), 2026 only, or unknown and why.
 */
export function reachLine(modern: MenuTool[], legacy: LegacyEra): string {
  if (legacy.refused) return `reachable by: 2026 clients only (initialize refused${legacy.refused.supported?.length ? `; names ${versionList(legacy.refused.supported)}` : ''})`;
  if (!legacy.version) return `reachable by 2025 clients: unknown (${legacy.unknown ?? 'no answer'})`;
  if (!legacy.tools) return `reachable by: 2025 and 2026 clients (on ${legacy.version}, ${legacy.unknown ?? 'tools/list failed'})`;
  const { onlyModern, onlyLegacy } = eraDifferences(modern, legacy.tools);
  const list = (n: string[]) => (n.length > 5 ? `${n.slice(0, 5).join(', ')} and ${n.length - 5} more` : n.join(', '));
  return [
    'reachable by: 2025 and 2026 clients',
    onlyModern.length ? `only on 2026: ${list(onlyModern)}` : '',
    onlyLegacy.length ? `only on 2025: ${list(onlyLegacy)}` : '',
  ].filter(Boolean).join(' · ');
}

/** Versions a server named, for a message: each cut short, five at most. */
export function versionList(versions: string[]): string {
  const shown = versions.slice(0, 5).map((v) => (v.length > 40 ? `${v.slice(0, 39)}…` : v));
  const rest = versions.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} and ${rest} more` : shown.length <= 1 ? shown.join('') : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`;
}
