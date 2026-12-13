/*
 * toolmenu auth check <url>: an MCP server's OAuth discovery, checked the way a client
 * that follows the spec walks it, without logging in. Every step is a plain GET or a
 * request a client sends before it has credentials: what a 2026-07-28 client sends
 * (server/discover, then tools/list when discover answers with a 2026-07-28 result) and
 * what a 2025 client sends (initialize). Discovery is walked from any 401 (preferring
 * one whose WWW-Authenticate names the metadata); when the two kinds of client get
 * different answers, the check says so.
 *
 * From the 2025-11-25 authorization spec ("Authorization Server Location", "Protected
 * Resource Metadata Discovery Requirements", "Authorization Code Protection"; 2026-07-28
 * keeps the discovery steps: RFC 9728, authorization_servers, the metadata URIs' order):
 *   - servers MUST implement RFC 9728 Protected Resource Metadata, found through the
 *     WWW-Authenticate header's resource_metadata on a 401, or at a well-known URI;
 *   - that document MUST list at least one authorization server;
 *   - its `resource` must be the server's own URL, or the client MUST NOT use it
 *     (RFC 9728 §3.3);
 *   - clients MUST verify PKCE support from the authorization server's metadata
 *     (code_challenge_methods_supported) and refuse to go on without it.
 * Client registration (dynamic, or Client ID Metadata Documents) is a SHOULD/MAY:
 * without either, every client needs a pre-registered app. Said as info.
 *
 * Every request has its own timeout, which covers its redirects and its body. No
 * request carries credentials, and no body is read past MAX_BODY.
 */
import type { Finding } from './types.js';
import { findingLines } from './report.js';
import { plain } from './sanitize.js';

/** The requests a client sends before it has credentials. */
export type Probe = 'server/discover' | 'tools/list' | 'initialize';

/** What one request without credentials got. */
export interface ProbeAnswer {
  /** The HTTP status; 0 when nothing answered. */
  status: number;
  wwwAuthenticate?: string;
  /** Why nothing answered (a timeout, a refused connection), or the redirect that wasn't followed. */
  error?: string;
  /** On a 2xx, what the body held: a JSON-RPC result, an error, no JSON-RPC response, or more than MAX_BODY (taken as a result). */
  reply?: 'result' | 'error' | 'none' | 'over 1 MiB';
  /** The JSON-RPC error in the body (a 2xx's, or server/discover's 4xx). */
  rpcError?: { code?: number; message?: string };
}

export interface AuthCheck {
  url: string;
  /** The 401 discovery was walked from; with no 401, the answer a 2026-07-28 client ends on. */
  status?: number;
  wwwAuthenticate?: string;
  /** The request that got that answer. */
  probedWith?: Probe;
  /**
   * What each request without credentials got. server/discover and initialize are always
   * sent; tools/list only after a discover result that a 2026-07-28 client goes on from.
   */
  answers: Partial<Record<Probe, ProbeAnswer>>;
  /** The versions server/discover named: its result's supportedVersions, or an UnsupportedProtocolVersion error's data.supported. */
  supportedVersions?: string[];
  /** The URL the 401's WWW-Authenticate names as resource_metadata, as written (clipped), wherever the metadata was found. */
  headerMetadataUrl?: string;
  /** Where the protected resource metadata was found, and how. */
  metadataUrl?: string;
  foundBy?: 'header' | 'well-known path' | 'well-known root';
  resource?: string;
  authorizationServers?: string[];
  /** The first authorization server's metadata URL, and what it says. */
  serverMetadataUrl?: string;
  pkce?: string[];
  registration?: 'dynamic' | 'client-id-metadata' | 'both' | 'none';
  findings: Finding[];
}

const MODERN_VERSION = '2026-07-28';
const LEGACY_VERSION = '2025-11-25';
const CLIENT_INFO = { name: 'toolmenu-auth-check', version: '1' };

/** A request as each era's client sends it: the 2025 handshake, or a 2026-07-28 request. */
function probeRequest(method: Probe): { headers: Record<string, string>; body: unknown } {
  if (method === 'initialize') {
    return {
      headers: { 'MCP-Protocol-Version': LEGACY_VERSION },
      body: { jsonrpc: '2.0', id: 1, method, params: { protocolVersion: LEGACY_VERSION, capabilities: {}, clientInfo: CLIENT_INFO } },
    };
  }
  // 2026-07-28 has no handshake: every request carries the version, the client's
  // capabilities and its name in _meta, and the headers repeat the version and method.
  return {
    headers: { 'MCP-Protocol-Version': MODERN_VERSION, 'Mcp-Method': method },
    body: {
      jsonrpc: '2.0',
      id: 1,
      method,
      params: { _meta: { 'io.modelcontextprotocol/protocolVersion': MODERN_VERSION, 'io.modelcontextprotocol/clientCapabilities': {}, 'io.modelcontextprotocol/clientInfo': CLIENT_INFO } },
    },
  };
}

/**
 * Bodies are read this far and no further: a JSON-RPC answer to these requests, or an
 * OAuth metadata document, is a few kilobytes. Counted in bytes after fetch has undone
 * any gzip, so a small compressed body that inflates stops here too.
 */
export const MAX_BODY = 1_048_576;
const MAX_REDIRECTS = 5;

/** Server text cut to a length a report can hold. */
const clip = (text: string, max = 2048) => (text.length > max ? `${text.slice(0, max)}…` : text);

/** Where an address is, as far as toolmenu tells from how it's written. */
export type Place = 'this machine' | 'a private network';

/** An IPv4 address's place: loopback and 0/8 on this machine; private, link-local, shared (100.64/10) and benchmarking (198.18/15) on a private network. */
function v4Place([a, b]: number[]): Place | undefined {
  if (a === 127 || a === 0) return 'this machine';
  if (a === 10 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19))) return 'a private network';
  return undefined;
}

/** An IPv6 address's eight groups, a dotted IPv4 tail included; undefined if it isn't one. */
function v6Groups(host: string): number[] | undefined {
  let h = host;
  const tail = /(?<=:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (tail) {
    const [a, b, c, d] = tail.slice(1).map(Number);
    if ([a, b, c, d].some((n) => n > 255)) return undefined;
    h = `${h.slice(0, tail.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = h.split('::');
  if (halves.length > 2) return undefined;
  const groups = (part: string) => (part ? part.split(':') : []);
  const head = groups(halves[0]);
  const rest = halves.length === 2 ? groups(halves[1]) : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return undefined;
  const all = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...rest];
  return all.every((g) => /^[0-9a-f]{1,4}$/.test(g)) ? all.map((g) => parseInt(g, 16)) : undefined;
}

/**
 * Where a URL's host is, as written: this machine (localhost, *.localhost, a loopback
 * address, 0/8, ::), a private network (a private, link-local, shared or benchmarking
 * IPv4 address; a unique-local, link-local or site-local IPv6 one; NAT64 for local use),
 * or undefined for neither. An IPv4 address inside IPv6 (mapped, compatible, translated,
 * NAT64, 6to4) is placed by its IPv4. Takes URL.hostname, which writes IPv4 in dotted
 * decimal however it was typed. A name that resolves to such an address isn't caught:
 * toolmenu doesn't resolve names first.
 */
export function addressPlace(hostname: string): Place | undefined {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost')) return 'this machine';
  const dotted = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (dotted) return v4Place(dotted.slice(1).map(Number));
  if (!host.includes(':')) return undefined;
  const g = v6Groups(host);
  if (!g) return undefined;
  const zero = (from: number, to: number) => g.slice(from, to).every((n) => n === 0);
  const v4 = (hi: number, lo: number) => [hi >> 8, hi & 255, lo >> 8, lo & 255];
  if (zero(0, 8) || (zero(0, 7) && g[7] === 1)) return 'this machine';
  // ::/96, ::ffff:0:0/96, ::ffff:0:0:0/96, 64:ff9b::/96: the IPv4 address is the last 32 bits.
  if (zero(0, 6) || (zero(0, 5) && g[5] === 0xffff) || (zero(0, 4) && g[4] === 0xffff && g[5] === 0) || (g[0] === 0x64 && g[1] === 0xff9b && zero(2, 6))) return v4Place(v4(g[6], g[7]));
  // 6to4: the IPv4 address follows 2002.
  if (g[0] === 0x2002) return v4Place(v4(g[1], g[2]));
  // 64:ff9b:1::/48 (NAT64 for local use), fc00::/7, fe80::/10, fec0::/10.
  if ((g[0] === 0x64 && g[1] === 0xff9b && g[2] === 1) || (g[0] & 0xfe00) === 0xfc00 || (g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0) return 'a private network';
  return undefined;
}

/** Whether a URL's host is written as this machine or a private network (addressPlace). */
export const isLocalAddress = (hostname: string): boolean => addressPlace(hostname) !== undefined;

/** Why a URL on this machine or a private network isn't fetched for a server elsewhere. */
const ON_MACHINE = 'an address on this machine';
const ON_PRIVATE = 'an address on a private network';
/** toolmenu's own limit on a URL a server names: past it, a URL is said as unchecked, not as wrong. */
const TOO_LONG = 'longer than 2,048 characters';

/**
 * Why toolmenu won't fetch a URL a server named (the 401's resource_metadata, an
 * authorization server), as a phrase that reads after "which is"; undefined if it will.
 * It fetches an https URL, or http when the server itself is on http (a local test
 * server). Not data:, file: or another scheme, not plain http from an https server, not
 * one with credentials in it, not one so long it can only be a mistake, not one on this
 * machine unless the server is on it too, and not one on a private network unless the
 * server is on one or on this machine: a server could otherwise point it at the machine
 * or the network toolmenu runs on.
 */
export function notFetchable(named: string, serverUrl: string): string | undefined {
  if (named.length > 2048) return TOO_LONG;
  let parsed: URL;
  try {
    parsed = new URL(named);
  } catch {
    return 'not a URL';
  }
  if (parsed.username || parsed.password) return 'a URL with credentials in it';
  const server = new URL(serverUrl);
  if (!(parsed.protocol === 'https:' || (parsed.protocol === 'http:' && server.protocol === 'http:'))) return 'not an https URL';
  const place = addressPlace(parsed.hostname);
  if (place) {
    const at = addressPlace(server.hostname);
    if (place === 'this machine' ? at !== 'this machine' : !at) return place === 'this machine' ? ON_MACHINE : ON_PRIVATE;
  }
  return undefined;
}

/** A redirect within the origin, as the official SDK client (2.4) follows them: the same scheme and host, or http to https on the same name and default ports. */
function withinOrigin(from: URL, to: URL): boolean {
  return (from.protocol === to.protocol && from.host === to.host) || (from.protocol === 'http:' && to.protocol === 'https:' && from.hostname === to.hostname && !from.port && !to.port);
}

/**
 * One request, its redirects followed by hand as the official SDK client (2.4) follows
 * them by default: within the origin only, at most five, and a POST only on 307 or 308,
 * which keep the method and body (on a 301, 302 or 303 a client turns it into a GET, which
 * isn't an MCP request). So never from https to plain http, nor to another host. `stopped`
 * says which redirect wasn't followed, and `fix` what would let a client follow it; the
 * response is then that redirect's.
 */
async function send(url: string, init: { method: 'GET' | 'POST'; headers: Record<string, string>; body?: string }, signal: AbortSignal): Promise<{ r: Response; stopped?: string; fix?: string }> {
  let at = url;
  for (let hop = 0; ; hop++) {
    const r = await fetch(at, { ...init, signal, redirect: 'manual' });
    if (r.status < 300 || r.status >= 400 || r.status === 304) return { r };
    const stop = (stopped: string, fix: string) => ({ r, stopped, fix });
    const location = r.headers.get('location');
    if (!location) return stop(`a ${r.status} without a Location header`, 'Answer the request, or say where to go in the redirect\'s Location header.');
    let next: URL;
    try {
      next = new URL(location, at);
    } catch {
      return stop('a redirect to a URL that doesn\'t parse, not followed', 'Redirect to a URL that parses.');
    }
    const where = clip(`${next.origin}${next.pathname}`, 200);
    // fetch refuses such a URL outright; said here as the redirect it is.
    if (next.username || next.password) return stop(`a redirect to ${where} with credentials in the URL, not followed`, 'Redirect to a URL without credentials in it.');
    const follows = init.method === 'POST' ? [307, 308] : [301, 302, 303, 307, 308];
    if (!follows.includes(r.status)) {
      return init.method === 'POST' && [301, 302, 303].includes(r.status)
        ? stop(`a redirect to ${where}, not followed: on ${r.status} a client turns the POST into a GET`, 'Redirect a POST with 307 or 308, which keep it a POST, or serve MCP at the URL itself.')
        : stop(`a ${r.status} to ${where}, not followed`, `Serve it where it's asked for, or redirect with ${init.method === 'POST' ? '307 or 308' : '301, 302, 303, 307 or 308'}.`);
    }
    if (next.protocol !== 'https:' && next.protocol !== 'http:') return stop(`a redirect to ${next.protocol} not followed`, 'Redirect to an https URL.');
    if (new URL(at).protocol === 'https:' && next.protocol !== 'https:') return stop(`a redirect to ${where}, not followed: it leaves HTTPS`, 'Serve it over https, without a redirect to http.');
    if (!withinOrigin(new URL(at), next)) return stop(`a redirect to ${where}, not followed: it leaves the origin, and the official SDK client follows a redirect only within it`, 'Serve it at the URL a client asks for, or redirect within that origin.');
    if (hop === MAX_REDIRECTS) return stop(`more than ${MAX_REDIRECTS} redirects`, `Serve it within ${MAX_REDIRECTS} redirects: a client gives up past that (a loop never ends).`);
    await r.body?.cancel().catch(() => {});
    at = next.href;
  }
}

/**
 * A body, up to MAX_BODY bytes: `truncated` when there was more. `each` sees the text
 * as it arrives and can end the read early (an SSE stream a server leaves open); the text
 * is then each()'s to keep, and none is returned. The request's timeout ends a body that
 * stalls: the read throws, and the caller has no text.
 */
async function readCapped(r: Response, each?: (text: string, done: boolean) => boolean): Promise<{ text: string; truncated: boolean }> {
  if (!r.body) return { text: '', truncated: false };
  const reader = r.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        const rest = decoder.decode();
        if (each) each(rest, true);
        else text += rest;
        return { text, truncated: false };
      }
      bytes += value.byteLength;
      // The chunk that crosses the line isn't used: what's kept is under MAX_BODY bytes.
      if (bytes > MAX_BODY) return { text, truncated: true };
      const piece = decoder.decode(value, { stream: true });
      if (!each) text += piece;
      else if (each(piece, false)) return { text, truncated: false };
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

/** A JSON-RPC response to the request these probes send (id 1, or null on an error), or undefined. */
function responseOf(text: string, anyId = false): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
    const message = parsed as Record<string, unknown>;
    // An error in a 4xx body is read whatever its id, as the official SDK client reads one.
    if (anyId && message.error && typeof message.error === 'object') return message;
    if (message.id === 1 && ('result' in message || 'error' in message)) return message;
    return message.id === null && 'error' in message ? message : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Server-sent events' data, parsed as the text arrives. A piece is only looked at with
 * the three characters before it, for a blank line (one split across two pieces
 * included); the pieces are joined and split into events only when one ends. So a stream
 * sent a byte at a time costs no more than one sent whole. Returns the response to the
 * probe once an event carries it.
 */
function sseResponses(): (piece: string, done: boolean) => Record<string, unknown> | undefined {
  const blank = /\r?\n\r?\n/;
  let parts: string[] = [];
  let tail = '';
  return (piece, done) => {
    const window = tail + piece;
    tail = window.slice(-3);
    parts.push(piece);
    if (!done && !blank.test(window)) return undefined;
    const events = parts.join('').split(/\r?\n\r?\n/);
    const rest = done ? '' : events.pop()!;
    parts = rest ? [rest] : [];
    tail = rest.slice(-3);
    for (const event of events) {
      const data = event
        .split(/\r?\n/)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).replace(/^ /, ''))
        .join('\n');
      const found = data ? responseOf(data) : undefined;
      if (found) return found;
    }
    return undefined;
  };
}

interface Got extends ProbeAnswer {
  /** The JSON-RPC response in the body, if one was read. */
  message?: Record<string, unknown>;
  /** For a redirect that wasn't followed: what would let a client follow it. */
  fix?: string;
  /** No answer, or a body that didn't end, within --timeout (one that broke off isn't this). */
  timedOut?: boolean;
}

const isTimeout = (error: unknown): boolean => error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');

/** Why a request got no answer, in a few words. */
function reason(error: unknown, timeoutMs: number): string {
  if (isTimeout(error)) return `no answer in ${timeoutMs} ms`;
  const cause = error instanceof Error ? (error.cause as { code?: unknown; message?: unknown } | undefined) : undefined;
  if (cause?.code === 'UND_ERR_SOCKET') return 'the connection closed';
  const text = typeof cause?.code === 'string' ? cause.code : typeof cause?.message === 'string' ? cause.message : error instanceof Error ? error.message : String(error);
  // The sentence it's put in has its own full stop.
  return text.replace(/\.+$/, '').slice(0, 200);
}

/**
 * POST one request without credentials, and read the JSON-RPC response from a 2xx (a
 * JSON body or an SSE stream): an HTTP 200 can carry an error. server/discover's 4xx body
 * is read too, for the versions an UnsupportedProtocolVersion error names, as JSON only:
 * the official SDK client parses a failed answer's body as JSON, never as a stream.
 * Failures are answers too (status 0), and so is a body that doesn't end in time.
 */
async function ask(url: string, method: Probe, timeoutMs: number): Promise<Got> {
  const { headers, body } = probeRequest(method);
  const signal = AbortSignal.timeout(timeoutMs);
  let got: Got;
  try {
    const { r, stopped, fix } = await send(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(body) }, signal);
    const www = r.headers.get('www-authenticate');
    // Whole, for resource_metadata wherever it is in it (fetch caps a header's size); the report clips it.
    got = { status: r.status, ...(www ? { wwwAuthenticate: www } : {}), ...(stopped ? { error: stopped, fix } : {}) };
    const ok = isOk(r.status);
    const readable = !stopped && (ok || (method === 'server/discover' && r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 403));
    if (!readable) {
      await r.body?.cancel().catch(() => {});
      return got;
    }
    let truncated = false;
    try {
      if (ok && (r.headers.get('content-type') ?? '').includes('text/event-stream')) {
        const next = sseResponses();
        truncated = (await readCapped(r, (piece, done) => !!(got.message = next(piece, done)))).truncated;
      } else {
        const read = await readCapped(r);
        truncated = read.truncated;
        if (!truncated) got.message = responseOf(read.text, !ok);
      }
    } catch (error) {
      // The body stalled past the timeout, or broke off: no response in it, and said so.
      got.message = undefined;
      got.timedOut = isTimeout(error);
      got.error = got.timedOut ? `no JSON-RPC response in ${timeoutMs} ms` : `the body broke off (${reason(error, timeoutMs)})`;
    }
    if (ok) got.reply = truncated ? 'over 1 MiB' : !got.message ? 'none' : 'result' in got.message ? 'result' : 'error';
    if (got.message && 'error' in got.message) {
      const e = got.message.error as { code?: unknown; message?: unknown } | undefined;
      got.rpcError = { ...(typeof e?.code === 'number' ? { code: e.code } : {}), ...(typeof e?.message === 'string' ? { message: clip(e.message, 200) } : {}) };
    }
    return got;
  } catch (error) {
    return { status: 0, error: reason(error, timeoutMs), ...(isTimeout(error) ? { timedOut: true } : {}) };
  }
}

const isOk = (status: number) => status >= 200 && status < 300;

/**
 * A server/discover result a 2026-07-28 client can use, as the official SDK client (2.4)
 * validates it, as far as toolmenu follows: supportedVersions, all strings, listing that
 * version; a capabilities object, each capability it knows an object with boolean flags;
 * instructions and resultType strings if they're there. ttlMs and cacheScope it takes
 * whatever they are.
 */
function isModernDiscover(message: Record<string, unknown> | undefined): boolean {
  const result = message?.result as { supportedVersions?: unknown; capabilities?: unknown; instructions?: unknown; resultType?: unknown } | undefined;
  const versions = result?.supportedVersions;
  const capabilities = result?.capabilities;
  const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const flags = (v: unknown, names: string[]) => object(v) && names.every((n) => v[n] === undefined || typeof v[n] === 'boolean');
  // Each capability the SDK knows, as its schema types it: an object, with boolean flags.
  // Past these (a capability's other fields), the SDK checks more than toolmenu does.
  const typed =
    object(capabilities) &&
    ['experimental', 'logging', 'completions', 'extensions'].every((c) => capabilities[c] === undefined || object(capabilities[c])) &&
    (capabilities.prompts === undefined || flags(capabilities.prompts, ['listChanged'])) &&
    (capabilities.resources === undefined || flags(capabilities.resources, ['subscribe', 'listChanged'])) &&
    (capabilities.tools === undefined || flags(capabilities.tools, ['listChanged']));
  return (
    Array.isArray(versions) &&
    versions.every((v) => typeof v === 'string') &&
    versions.includes(MODERN_VERSION) &&
    typed &&
    (result?.instructions === undefined || typeof result.instructions === 'string') &&
    (result?.resultType === undefined || typeof result.resultType === 'string')
  );
}

/** A protocol version of the 2026 era or later (dates compare as strings). */
const isModernVersion = (v: string) => v >= MODERN_VERSION;

/**
 * What a 2026-07-28 client does after server/discover, as the official TypeScript SDK
 * client (2.4) classifies its probe: go on ('modern'), fall back to initialize
 * ('legacy'), or stop ('stop').
 *   - No answer, a 401, a 403, a 5xx: stop.
 *   - A 2xx with no JSON-RPC response in it (HTML, an empty 202, a stream that ends or
 *     stalls first): stop. One over MAX_BODY isn't read, and is taken as a result.
 *   - A result: modern if it's a usable 2026-07-28 one, else legacy.
 *   - A JSON-RPC error (in a 2xx, or the body of another 4xx): legacy, except an
 *     UnsupportedProtocolVersion (-32022) that names 2026 versions: stop (it names
 *     2026-07-28, which the client sent, or only others it doesn't speak).
 *   - Anything else (a 404, a 400 without a JSON-RPC body, a redirect not followed): legacy.
 */
function modernStep(discover: Got): 'modern' | 'legacy' | 'stop' {
  const { status, reply, message } = discover;
  // A body that never ends, a 4xx's included, is the SDK client's probe timing out: it stops.
  if (status === 0 || discover.timedOut || status === 401 || status === 403 || status >= 500) return 'stop';
  if (reply === 'over 1 MiB') return 'modern';
  if (reply === 'none') return 'stop';
  if (reply === 'result') return isModernDiscover(message) ? 'modern' : 'legacy';
  const error = message?.error as { code?: unknown; data?: { supported?: unknown } } | undefined;
  if (error?.code !== -32022) return 'legacy';
  const supported = error.data?.supported;
  if (!Array.isArray(supported) || !supported.length || !supported.every((v) => typeof v === 'string')) return 'legacy';
  return supported.some(isModernVersion) ? 'stop' : 'legacy';
}

/** The versions server/discover named: its result's supportedVersions, or -32022's data.supported. */
function versionsOf(message: Record<string, unknown> | undefined): string[] | undefined {
  const result = message?.result as { supportedVersions?: unknown } | undefined;
  const error = message?.error as { code?: unknown; data?: { supported?: unknown } } | undefined;
  const list = result?.supportedVersions ?? (error?.code === -32022 ? error.data?.supported : undefined);
  return Array.isArray(list) ? list.filter((v): v is string => typeof v === 'string').slice(0, 20).map((v) => v.slice(0, 64)) : undefined;
}

/** An answer in a few words: HTTP 401, HTTP 200 with a JSON-RPC error, or no answer and why. */
export function answerText(answer: ProbeAnswer): string {
  if (!answer.status) return `no answer (${answer.error ?? 'unknown'})`;
  const rpc = answer.rpcError;
  const why =
    answer.error ??
    (answer.rpcError
      ? `JSON-RPC error${rpc?.code !== undefined ? ` ${rpc.code}` : ''}${rpc?.message ? `: ${rpc.message}` : ''}`
      : answer.reply === 'none'
        ? 'no JSON-RPC response'
        : answer.reply === 'over 1 MiB'
          ? 'over 1 MiB, not read'
          : undefined);
  return `HTTP ${answer.status}${why ? ` (${why})` : ''}`;
}

/** A 2xx with a JSON-RPC result: the request was served without credentials. */
const served = (answer: ProbeAnswer) => isOk(answer.status) && (answer.reply === 'result' || answer.reply === 'over 1 MiB');

/**
 * What each kind of client ends on before it has credentials. A 2026-07-28 client sends
 * server/discover, then (see modernStep) tools/list, whose answer is its outcome;
 * discover's own answer, where it stops; or initialize's, where it falls back. A 2025
 * client sends initialize. On a fallback both outcomes are the same object.
 */
async function probeBoth(url: string, timeoutMs: number): Promise<{ answers: AuthCheck['answers']; modern: [Probe, Got]; legacy: [Probe, Got]; versions?: string[] }> {
  // What the report keeps of an answer: no body, no fix, the header clipped.
  const kept = ({ message: _, fix: __, timedOut: ___, ...answer }: Got): ProbeAnswer => ({ ...answer, ...(answer.wwwAuthenticate ? { wwwAuthenticate: clip(answer.wwwAuthenticate, 2000) } : {}) });
  const discover = await ask(url, 'server/discover', timeoutMs);
  const step = modernStep(discover);
  const list = step === 'modern' ? await ask(url, 'tools/list', timeoutMs) : undefined;
  const legacy: [Probe, Got] = ['initialize', await ask(url, 'initialize', timeoutMs)];
  const modern: [Probe, Got] = list ? ['tools/list', list] : step === 'stop' ? ['server/discover', discover] : legacy;
  const answers: AuthCheck['answers'] = { 'server/discover': kept(discover), ...(list ? { 'tools/list': kept(list) } : {}), initialize: kept(legacy[1]) };
  const versions = versionsOf(discover.message);
  return { answers, modern, legacy, ...(versions ? { versions } : {}) };
}

/** A GET of a JSON document. `unread`: a 2xx whose body wasn't read, and why. `skipped`: not requested, and why. */
interface Fetched extends ProbeAnswer {
  json?: Record<string, unknown>;
  unread?: string;
  skipped?: string;
  /** For a redirect that wasn't followed: what would let a client follow it. */
  fix?: string;
  /** No answer, or a body that didn't end, within --timeout. */
  timedOut?: boolean;
}

async function getJson(url: string, timeoutMs: number): Promise<Fetched> {
  let sent: Awaited<ReturnType<typeof send>>;
  try {
    sent = await send(url, { method: 'GET', headers: { Accept: 'application/json' } }, AbortSignal.timeout(timeoutMs));
  } catch (error) {
    return { status: 0, error: reason(error, timeoutMs), ...(isTimeout(error) ? { timedOut: true } : {}) };
  }
  const { r, stopped, fix } = sent;
  if (stopped || !r.ok) {
    await r.body?.cancel().catch(() => {});
    return { status: r.status, ...(stopped ? { error: stopped, fix } : {}) };
  }
  let text: string;
  try {
    const read = await readCapped(r);
    if (read.truncated) return { status: r.status, unread: `over ${MAX_BODY / 1_048_576} MiB` };
    text = read.text;
  } catch (error) {
    return isTimeout(error) ? { status: r.status, unread: `the body didn't end in ${timeoutMs} ms`, timedOut: true } : { status: r.status, unread: `the body broke off (${reason(error, timeoutMs)})` };
  }
  try {
    const json: unknown = JSON.parse(text);
    return { status: r.status, ...(json && typeof json === 'object' && !Array.isArray(json) ? { json: json as Record<string, unknown> } : {}) };
  } catch {
    // Not JSON: a document that isn't there.
    return { status: r.status };
  }
}

/** A fetch in a few words, for a finding's detail. */
const fetchedText = (got: Fetched) => (got.skipped ? `not fetched: ${got.skipped}` : got.unread ? `HTTP ${got.status}, not read: ${got.unread}` : answerText(got));

/** One detail line per document tried. It starts with GET: a line that started with the server's text could be read as a CI workflow command. */
const fetchLines = (urls: string[], fetches: Fetched[]) => fetches.map((got, i) => `GET ${clip(urls[i], 200)}: ${fetchedText(got)}`);

/** What to do about documents that couldn't be read, by why. `named`: the first is the URL the 401's resource_metadata names. */
function unreadFix(fetches: Fetched[], named = false): string {
  const fixes = new Set<string>();
  for (const [i, f] of fetches.entries()) {
    if (f.skipped === ON_MACHINE) fixes.add('Serve the metadata at an address a client on another machine can reach, and name it there.');
    else if (f.skipped === ON_PRIVATE) fixes.add('Serve the metadata at an address a client outside your network can reach, and name it there.');
    else if (f.skipped === TOO_LONG) fixes.add('Check the URL: one over 2,048 characters is usually a mistake.');
    else if (f.skipped) fixes.add('Name the metadata by its https URL.');
    else if (f.unread?.startsWith('over')) fixes.add(`Keep the document under ${MAX_BODY / 1_048_576} MiB: it's a few kilobytes of JSON.`);
    else if (f.timedOut) fixes.add('Make sure the metadata is served in time (or rerun with a longer --timeout).');
    else if (f.fix) fixes.add(f.fix.replace(/^Serve it /, 'Serve the metadata '));
    else if (named && i === 0 && f.status >= 500) fixes.add('Fix the server error at the URL resource_metadata names.');
    else if (f.status === 0 || f.status === 401 || f.status === 403 || f.status === 429 || f.status >= 500 || f.unread) fixes.add('Run the check again from another network.');
  }
  return [...fixes].join(' ') || 'Run the check again from another network.';
}

/** `resource_metadata="…"` from a WWW-Authenticate header. */
export function resourceMetadataOf(header: string | undefined): string | undefined {
  return header ? /resource_metadata\s*=\s*"([^"]+)"/i.exec(header)?.[1] ?? /resource_metadata\s*=\s*([^\s,]+)/i.exec(header)?.[1] : undefined;
}

/**
 * Whether failed fetches show the document isn't there (404, 410, or not JSON) or only
 * that it couldn't be read: a 401/403, a 429, a 5xx, no answer (a firewall, a proxy that
 * blocks the host), a redirect toolmenu doesn't follow, or a body over MAX_BODY or cut
 * off. The second is no finding against the server.
 */
function unreadable(fetches: Fetched[]): boolean {
  // Not a URL at all is a document no client can find, so not in this list.
  return fetches.some((f) => (f.skipped ? f.skipped !== 'not a URL' : !!(f.unread || f.error || f.status === 0 || f.status === 401 || f.status === 403 || f.status === 429 || f.status >= 500)));
}

/** The well-known URIs RFC 9728 and the spec name, path-specific first. */
export function wellKnownResource(url: string): { path: string; root: string } {
  const u = new URL(url);
  const path = u.pathname.replace(/\/$/, '');
  return { path: `${u.origin}/.well-known/oauth-protected-resource${path}${u.search}`, root: `${u.origin}/.well-known/oauth-protected-resource` };
}

/** The spec's order for an authorization server's metadata: RFC 8414 then OpenID Connect, path-aware. */
export function serverMetadataUrls(issuer: string): string[] {
  const u = new URL(issuer);
  const path = u.pathname.replace(/\/$/, '');
  return path
    ? [`${u.origin}/.well-known/oauth-authorization-server${path}`, `${u.origin}/.well-known/openid-configuration${path}`, `${u.origin}${path}/.well-known/openid-configuration`]
    : [`${u.origin}/.well-known/oauth-authorization-server`, `${u.origin}/.well-known/openid-configuration`];
}

/** Microsoft Entra ID's own metadata host. */
export const isEntraMetadata = (url: string | undefined): boolean => /^https:\/\/login\.microsoftonline\.com\//.test(url ?? '');

const joinAnd = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

/**
 * Where an answer leaves a client: asked to log in (a 401), served (a 2xx with a
 * result), refused in a way it can't get past (no answer, a redirect not followed, a 403,
 * a 429, a 5xx, a 2xx without a result), or something else (a 400 or a 404: for
 * initialize, a server that doesn't speak 2025).
 */
type Kind = 'asks' | 'served' | 'refused' | 'other';
function kindOf(answer: ProbeAnswer): Kind {
  if (answer.status === 401) return 'asks';
  if (served(answer)) return 'served';
  // A JSON-RPC error, in a 200 as in a 400, is the request turned down for a reason of
  // its own (a server that speaks only 2026-07-28 refusing initialize), not a missing
  // login. Past discover, a 2026-07-28 client stops at it all the same.
  if (answer.rpcError) return 'other';
  // A redirect not followed, or a body that never ended, leaves a client nowhere to go.
  if (answer.status === 0 || answer.error || answer.status === 403 || answer.status === 429 || answer.status >= 500 || isOk(answer.status)) return 'refused';
  return 'other';
}

/** What to do about a request that neither asked for credentials nor was served, given how the other protocol's request was answered. */
function fixFor(probe: Probe, answer: Got, other: { probe: Probe; kind: Kind }): string {
  if (answer.fix) return answer.fix.replace(/^Serve it /, 'Serve MCP ');
  if (answer.timedOut) return `Make sure ${probe} is answered in time (or rerun with a longer --timeout): a client can't go on without an answer.`;
  if (answer.status === 0) return `Make sure ${probe} reaches the server and is answered (or run the check again from another network): a client can't go on without an answer.`;
  if (isOk(answer.status) && answer.error) return `The answer to ${probe} broke off before it ended: make sure the server sends it whole (or run the check again from another network), since a client can't read a cut-off answer.`;
  if (answer.status === 429) return `${probe} was rate-limited (HTTP 429): run the check again later.`;
  if (answer.status >= 500) return `Fix the server error on ${probe}: a client can't go on past it.`;
  if (answer.reply === 'none') return `Answer ${probe} with a JSON-RPC response${probe === 'server/discover' ? ' (a result, or "method not found" from a server that doesn\'t speak 2026-07-28)' : ''}.`;
  if (other.kind === 'asks') return `Answer ${probe} without credentials with 401 and WWW-Authenticate${answer.status === 403 ? ', not 403' : ''}, as ${other.probe} is answered.`;
  return `Answer ${probe} without credentials as ${other.probe} is answered, or with 401 and WWW-Authenticate if it needs a login.${probe === 'server/discover' ? ' snapshot reports a 401 or 403 to server/discover as spec/discover-refused.' : ''}`;
}

/**
 * The URL as a client sends it: the scheme and host as the URL parser writes them
 * (HTTPS://Example.com and https:example.com are https://example.com), no fragment, and a
 * bare origin as typed, without the slash the parser adds. RFC 9728's resource is
 * compared with it.
 */
function asSent(typed: string): string {
  try {
    const u = new URL(typed);
    u.hash = '';
    // As the parser reads the text: tabs and newlines dropped, space at either end trimmed.
    const read = typed.replace(/[\t\n\r]/g, '').replace(/^[\0- ]+|[\0- ]+$/g, '').replace(/#.*$/, '');
    return u.href === `${u.origin}/` && !/[/\\]$/.test(read) ? u.href.slice(0, -1) : u.href;
  } catch {
    return typed;
  }
}

export async function authCheck(typed: string, timeoutMs = 15_000): Promise<AuthCheck> {
  const url = asSent(typed);
  const out: AuthCheck = { url, answers: {}, findings: [] };
  const say = (rule: string, severity: Finding['severity'], message: string, fix?: string, detail?: string[]) =>
    out.findings.push({ rule, severity, message, ...(fix ? { fix } : {}), ...(detail?.length ? { detail } : {}) });

  const { answers, modern, legacy, versions } = await probeBoth(url, timeoutMs);
  out.answers = answers;
  if (versions) out.supportedVersions = versions;
  const sent = Object.entries(answers) as [Probe, ProbeAnswer][];
  const lines = sent.map(([probe, answer]) => `${probe}: ${answerText(answer)}`);
  if (sent.every(([, answer]) => answer.status === 0)) {
    say('auth/discovery', 'error', `Couldn't reach ${url}: ${answers['server/discover']?.error ?? 'no answer'}.`, 'Check the URL and the network, then run it again.', lines);
    return out;
  }
  const [modernProbe, modernAnswer] = modern;
  const legacyAnswer = legacy[1];
  // On a fallback both kinds of client got the same answer.
  const same = modern === legacy;
  // Past discover, any answer but a 401 or a result stops a 2026-07-28 client.
  const modernKind: Kind = !same && kindOf(modernAnswer) === 'other' ? 'refused' : kindOf(modernAnswer);
  const legacyKind = kindOf(legacyAnswer);
  // Discovery is walked from a 401: the first that names the metadata, the 2026-07-28
  // client's before the 2025 client's.
  const asked = [modern, legacy].filter(([, a]) => a.status === 401);
  const from = asked.find(([, a]) => resourceMetadataOf(a.wwwAuthenticate)) ?? asked[0];
  const [probedWith, answer] = from ?? modern;
  out.status = answer.status;
  out.probedWith = probedWith;
  if (answer.wwwAuthenticate) out.wwwAuthenticate = clip(answer.wwwAuthenticate, 2000);

  // How the two kinds of client fared, when they didn't fare the same.
  const noLogin = ' No request got a 401, so there\'s no login to check.';
  const before = out.findings.length;
  if (!same) {
    const modernGot = `${answerText(modernAnswer)} to ${modernProbe}`;
    const legacyGot = `${answerText(legacyAnswer)} to initialize`;
    if (modernKind === 'asks' && legacyKind === 'served') {
      say('auth/discovery',
        'info',
        `A 2026-07-28 client is asked to log in (${modernGot}), while initialize, the 2025 handshake, is answered without credentials (${answerText(legacyAnswer)}).${modernProbe === 'tools/list' ? " A 2025 client's tools/list wasn't sent (it needs the session initialize starts), so whether it's asked too wasn't checked." : ''}`,
        modernProbe === 'server/discover'
          ? 'If the server is open, answer server/discover without credentials too, as initialize is: a 2026-07-28 client stops at the 401 (snapshot reports it as spec/discover-refused). If it needs a login, ask for it on initialize too.'
          : 'If every client needs a login, ask for it on both protocols.',
        lines);
    } else if (modernKind === 'served' && legacyKind === 'asks') {
      say('auth/discovery', 'info', `A 2026-07-28 client is served without credentials (${modernGot}), while a 2025 client is asked to log in (${legacyGot}).`, 'Ask for credentials the same way on both protocols.', lines);
    } else if (modernKind === 'asks' && legacyKind === 'refused') {
      say('auth/discovery', 'info', `A 2025 client gets ${legacyGot}, so it isn't told to log in. A 2026-07-28 client gets ${modernGot}.`, fixFor('initialize', legacyAnswer, { probe: modernProbe, kind: 'asks' }), lines);
    } else if (modernKind === 'refused' && legacyKind === 'asks') {
      say('auth/discovery', 'info', `A 2026-07-28 client gets ${modernGot} and stops there, so it isn't told to log in. A 2025 client gets ${legacyGot}.`, fixFor(modernProbe, modernAnswer, { probe: 'initialize', kind: 'asks' }), lines);
    } else if (modernKind === 'refused' && legacyKind === 'served') {
      say('auth/discovery', 'info', `A 2026-07-28 client gets ${modernGot} and stops there, while initialize, the 2025 handshake, is answered without credentials (${answerText(legacyAnswer)}).${noLogin}`, fixFor(modernProbe, modernAnswer, { probe: 'initialize', kind: 'served' }), lines);
    } else if (modernKind === 'served' && legacyKind === 'refused') {
      say('auth/discovery', 'info', `A 2025 client gets ${legacyGot}, while a 2026-07-28 client is served without credentials (${modernGot}).${noLogin}`, fixFor('initialize', legacyAnswer, { probe: 'tools/list', kind: 'served' }), lines);
    } else if (modernKind === 'asks' && legacyKind === 'asks') {
      const named = resourceMetadataOf(modernAnswer.wwwAuthenticate);
      const legacyNamed = resourceMetadataOf(legacyAnswer.wwwAuthenticate);
      if (named !== legacyNamed) {
        say('auth/discovery',
          'info',
          `The 401 to ${modernProbe} ${named ? `names the metadata at ${clip(named, 200)}` : 'names no metadata'}, and the 401 to initialize ${legacyNamed ? `names it at ${clip(legacyNamed, 200)}` : 'names none'}, so 2026-07-28 and 2025 clients look for it in different places. Discovery was checked from the 401 to ${probedWith}.`,
          'Send the same WWW-Authenticate on every 401.',
          lines);
      }
    }
  }
  if (!from) {
    // A note above already said there's no login to check.
    if (out.findings.length > before) return out;
    const said = joinAnd(sent.map(([probe, a]) => `${probe} with ${answerText(a)}`));
    if (modernKind === 'served' || legacyKind === 'served') say('auth/discovery', 'info', `${url} answered ${said} without credentials, so it doesn't ask for OAuth: nothing to check.`);
    else {
      say('auth/discovery',
        'info',
        `${url} answered ${said} without credentials, none with 401, so a client isn't told to log in.`,
        [modernAnswer, legacyAnswer].find((a) => a.fix)?.fix?.replace(/^Serve it /, 'Serve MCP ') ??
        ([modernAnswer, legacyAnswer].some((a) => a.status === 0 || a.timedOut || (isOk(a.status) && a.error))
          ? 'Some requests got no answer, or one that broke off: run the check again, with a longer --timeout or from another network.'
          : sent.some(([, a]) => a.status === 403)
            ? 'A server that wants OAuth answers 401 with WWW-Authenticate, not 403.'
            : 'If the server needs a login, answer requests without credentials with 401 and WWW-Authenticate: Bearer resource_metadata="…".'),
      );
    }
    return out;
  }
  // Dreamwork's shape: a 401 to server/discover while initialize is served. With no
  // metadata anywhere either, it's said as what it costs each client, not as an OAuth error.
  const discoverRefusal = !same && from === modern && modernProbe === 'server/discover' && legacyKind === 'served';

  // 1. Where the protected resource metadata is: the header first, then the well-known URIs.
  const fromHeader = resourceMetadataOf(answer.wwwAuthenticate);
  if (fromHeader) out.headerMetadataUrl = clip(fromHeader, 2000);
  const known = wellKnownResource(url);
  const href = (u: string) => {
    try {
      return new URL(u).href;
    } catch {
      return u;
    }
  };
  // A well-known URI the header names is the header's: fetched once, as a client fetches it.
  const wellKnown = ([[known.path, 'well-known path'], [known.root, 'well-known root']] as [string, AuthCheck['foundBy']][]).filter(([u]) => !fromHeader || href(u) !== href(fromHeader));
  const tries: [string, AuthCheck['foundBy']][] = [...(fromHeader ? ([[fromHeader, 'header']] as [string, AuthCheck['foundBy']][]) : []), ...wellKnown];
  let prm: Record<string, unknown> | undefined;
  const prmFetches: Fetched[] = [];
  const headerSkipped = fromHeader ? notFetchable(fromHeader, url) : undefined;
  for (const [where, how] of tries) {
    const got: Fetched = how === 'header' && headerSkipped ? { status: 0, skipped: headerSkipped } : await getJson(where, timeoutMs);
    prmFetches.push(got);
    if (got.json) {
      prm = got.json;
      out.metadataUrl = where;
      out.foundBy = how;
      break;
    }
  }
  if (!prm && unreadable(prmFetches)) {
    say('auth/discovery', 'info', `${out.wwwAuthenticate ? "Couldn't read" : "The 401 has no WWW-Authenticate header, and toolmenu couldn't read"} the protected resource metadata, so whether it's there wasn't checked: a 403, a 5xx, no answer, a URL or redirect toolmenu doesn't follow, or a body it doesn't read says nothing about the document.`, unreadFix(prmFetches, !!fromHeader), fetchLines(tries.map(([u]) => u), prmFetches));
    return out;
  }
  if (!out.wwwAuthenticate && !prm) {
    say('auth/discovery', 'info', `The 401 has no WWW-Authenticate header, and there's no OAuth protected resource metadata, so the server doesn't advertise OAuth. Authorization is OPTIONAL in MCP: if it takes an API key or another credential, that's fine; if it means OAuth, no client can find where to log in.`, 'If the server uses OAuth, answer 401 with WWW-Authenticate: Bearer resource_metadata="…" and serve the metadata (RFC 9728).', [`tried ${known.path}`, `tried ${known.root}`]);
    return out;
  }
  if (!out.wwwAuthenticate) {
    say('auth/discovery', 'info', 'The 401 has no WWW-Authenticate header, so clients find the metadata only at the well-known URI.', 'Answer 401 with WWW-Authenticate: Bearer resource_metadata="<your metadata URL>" (RFC 9728 §5.1).');
  } else if (!fromHeader && prm) {
    say('auth/discovery', 'info', `The 401's WWW-Authenticate header has no resource_metadata, so clients find the metadata only at the well-known URI (${out.foundBy}).`, 'Add resource_metadata="<your metadata URL>" to the WWW-Authenticate header (RFC 9728 §5.1).', [`WWW-Authenticate: ${out.wwwAuthenticate.slice(0, 200)}`]);
  }
  if (!prm && discoverRefusal && !fromHeader) {
    // It says all the note on how the two clients fared said, and more: that note goes.
    out.findings.splice(before);
    say('auth/discovery',
      'info',
      "The 401 to server/discover names no metadata, and there's none at the well-known URIs, while initialize is answered without credentials: a 2026-07-28 client is asked to log in and can't find where, and a 2025 client isn't asked at all.",
      "If the server uses OAuth, serve the metadata (RFC 9728) and name it in the 401; if it doesn't, answer server/discover without credentials, as initialize is (snapshot reports the 401 as spec/discover-refused).",
      [...lines, `tried ${known.path}`, `tried ${known.root}`]);
    return out;
  }
  if (!prm) {
    say('auth/discovery',
      'error',
      `No OAuth protected resource metadata where the spec says to look, so a client that follows it can't find where to log in. MCP servers MUST serve it (RFC 9728), named in the 401's WWW-Authenticate header or at a well-known URI.`,
      'Serve the metadata at /.well-known/oauth-protected-resource (with the MCP path appended), and name it in the 401: WWW-Authenticate: Bearer resource_metadata="…".',
      [...(fromHeader ? [`named in WWW-Authenticate: ${clip(fromHeader, 200)} (${headerSkipped ? `not fetched: ${headerSkipped}` : 'not JSON, or not there'})`] : []), ...wellKnown.map(([u]) => `tried ${u}`)],
    );
    return out;
  }
  if (fromHeader && out.foundBy !== 'header') {
    const head = prmFetches[0];
    const got = [`GET ${clip(fromHeader, 200)}: ${fetchedText(head)}`];
    if (head.fix) {
      // A redirect the official SDK client doesn't follow either; with the header's URL, it doesn't try the well-known URIs.
      say('auth/discovery',
        'warn',
        `The 401's WWW-Authenticate names ${clip(fromHeader, 200)}, which answers with ${head.error}. The well-known URI serves the metadata, but a client that has the header's URL uses it: the official SDK client doesn't try the well-known URIs then.`,
        head.fix.replace(/^Serve it /, 'Serve the metadata '),
        got);
    } else if (head.skipped === TOO_LONG || (!head.skipped && unreadable([head]))) {
      say('auth/discovery',
        'info',
        `The 401's WWW-Authenticate names ${clip(fromHeader, 200)}, which toolmenu couldn't read, so whether it serves the metadata wasn't checked. The well-known URI serves it, and the rest was checked from there, but a client that has the header's URL uses only that: the official SDK client doesn't try the well-known URIs then.`,
        head.status >= 500 ? 'Fix the server error at the URL resource_metadata names, or point resource_metadata at the URL that serves the metadata.' : unreadFix([head]),
        got);
    } else if (headerSkipped === 'not a URL') {
      say('auth/discovery',
        'warn',
        `The 401's WWW-Authenticate names ${clip(fromHeader, 200)} as resource_metadata, which isn't a URL. The well-known URI serves the metadata, and the official SDK client, which drops a resource_metadata it can't parse, finds it there; a client that uses the header's value as given doesn't.`,
        'Point resource_metadata at the https URL that serves the metadata.',
        got);
    } else {
      say('auth/discovery',
        'warn',
        `The 401's WWW-Authenticate names ${clip(fromHeader, 200)}, which ${headerSkipped ? `toolmenu didn't fetch (${headerSkipped})` : "isn't there"}, but the well-known URI serves the metadata. Clients use the header's URL when it's present.`,
        `Point resource_metadata at the${headerSkipped ? ' https' : ''} URL that serves the metadata.`,
        got);
    }
  }

  // 2. The metadata: its authorization servers, and its resource.
  const resource = typeof prm.resource === 'string' ? prm.resource : undefined;
  out.resource = resource === undefined ? undefined : clip(resource);
  const servers = Array.isArray(prm.authorization_servers) ? prm.authorization_servers.filter((s): s is string => typeof s === 'string') : [];
  out.authorizationServers = servers.slice(0, 20).map((s) => clip(s));
  // Authorization server metadata (RFC 8414: issuer, authorization_endpoint) served where
  // the protected resource metadata belongs: a mix-up worth naming (mcp-server.zomato.com).
  const serverDoc = typeof prm.issuer === 'string' && typeof prm.authorization_endpoint === 'string';
  if (!servers.length) {
    say(
      'auth/resource-metadata',
      'error',
      serverDoc
        ? `${out.metadataUrl} serves authorization server metadata (issuer, authorization_endpoint: RFC 8414), not protected resource metadata (RFC 9728), so it lists no authorization_servers. A client that follows the 2025-06-18 or later spec can't find where to log in; one that falls back to the server's own origin as its authorization server (the 2025-03-26 way) may still manage.`
        : `The protected resource metadata (${out.metadataUrl}) lists no authorization_servers. It MUST list at least one, or a client has nowhere to log in.`,
      serverDoc
        ? `Serve protected resource metadata there instead: {"resource": "${url}", "authorization_servers": ["${typeof prm.issuer === 'string' ? clip(prm.issuer, 200).replace(/\/$/, '') : 'https://your-auth-server'}"]}, and keep the authorization server metadata at /.well-known/oauth-authorization-server.`
        : 'Add "authorization_servers": ["https://your-auth-server"] to the metadata.',
    );
  }
  // RFC 9728 §3.3: metadata named by WWW-Authenticate must have the URL the client
  // called as its resource; metadata from a well-known URI, the identifier that URI was
  // built from (the origin for the root one, origin and path for the path one).
  const u = new URL(url);
  const expected = out.foundBy === 'well-known root' ? u.origin : out.foundBy === 'well-known path' ? `${u.origin}${u.pathname.replace(/\/$/, '')}` : url;
  if (!resource) {
    // Said once, with the mix-up, when it's the authorization server's document.
    if (!serverDoc) say('auth/resource-metadata', 'error', `The protected resource metadata (${out.metadataUrl}) has no "resource". RFC 9728 requires it, and a client checks it against the server it's connecting to.`, `Add "resource": "${url}" to the metadata.`);
  } else if (resource !== expected) {
    const sameButSlash = resource.replace(/\/$/, '') === expected.replace(/\/$/, '');
    // The official SDK's checkResourceAllowed takes a resource on the same origin whose
    // path is a parent of the URL's (trailing slashes aside); RFC 9728 says identical.
    // What the official SDK compares: the server's URL against the resource, a same-origin
    // parent path accepted (checkResourceAllowed), whatever URI the metadata came from.
    const parent = (() => {
      try {
        const r = new URL(resource);
        const e = new URL(url);
        const slash = (p: string) => (p.endsWith('/') ? p : p + '/');
        return r.origin === e.origin && slash(e.pathname).startsWith(slash(r.pathname));
      } catch {
        return false;
      }
    })();
    say('auth/resource-metadata',
      sameButSlash || parent ? 'warn' : 'error',
      `The protected resource metadata (${out.foundBy === 'header' ? 'named by WWW-Authenticate' : `at the ${out.foundBy} URI`}) says resource "${out.resource}", not "${expected}"${out.foundBy === 'header' ? ', the URL the client called' : ', the identifier that URI is built from'}. RFC 9728 §3.3: a client MUST NOT use metadata whose resource isn't identical to it.${sameButSlash ? ' Only a trailing slash differs: the official MCP SDK client accepts it, a client that follows the RFC to the letter doesn\'t.' : parent ? (resource.replace(/\/$/, '') === url.replace(/\/$/, '') ? ' It\'s the server\'s own URL, which the official MCP SDK client compares against and accepts; a client that follows the RFC to the letter doesn\'t.' : ' It\'s a parent of the server\'s URL on the same origin: the official MCP SDK client accepts it, a client that follows the RFC to the letter doesn\'t.') : ''}`,
      `Make "resource" exactly ${expected}.`,
    );
  }
  if (!servers.length) return out;

  // 3. The first authorization server's metadata: PKCE, and how a client registers.
  // authorization_servers holds issuer identifiers, and RFC 8414 §2 defines an issuer as
  // an https URL; anything else isn't fetched (a data: URL, say), and neither is one on
  // this machine or a private network for a server that isn't there too.
  const issuerSkipped = notFetchable(servers[0], url);
  if (issuerSkipped === ON_MACHINE || issuerSkipped === ON_PRIVATE) {
    const [reach, who] = issuerSkipped === ON_MACHINE ? ['A client on another machine', 'clients on other machines'] : ['A client outside that network', 'clients outside your network'];
    say('auth/server-metadata',
      'info',
      `The authorization server "${clip(servers[0], 200)}" is ${issuerSkipped}, so toolmenu didn't fetch its metadata: PKCE and registration weren't checked. ${reach} can't reach it either.`,
      `If ${who} log in, list an authorization server they can reach.`);
    return out;
  }
  if (issuerSkipped === TOO_LONG) {
    say('auth/server-metadata',
      'info',
      `The authorization server's URL is ${TOO_LONG}, so toolmenu didn't fetch its metadata: PKCE and registration weren't checked.`,
      'Check the authorization server listed: an issuer is usually a short https URL, such as https://auth.example.com.');
    return out;
  }
  if (issuerSkipped) {
    say('auth/resource-metadata',
      'error',
      `The protected resource metadata lists the authorization server "${clip(servers[0], 200)}", which is ${issuerSkipped}. authorization_servers holds issuer identifiers, which are https URLs (RFC 8414 §2), so a client can't look up its metadata, and toolmenu didn't fetch it.`,
      'List the authorization server by its issuer: its https URL, such as https://auth.example.com.');
    return out;
  }
  let as: Record<string, unknown> | undefined;
  const asFetches: Fetched[] = [];
  for (const where of serverMetadataUrls(servers[0])) {
    const got = await getJson(where, timeoutMs);
    asFetches.push(got);
    if (got.json) {
      as = got.json;
      out.serverMetadataUrl = where;
      break;
    }
  }
  if (!as && unreadable(asFetches)) {
    say('auth/server-metadata', 'info', `Couldn't read ${clip(servers[0], 200)}'s authorization server metadata, so PKCE and registration weren't checked: a 403, a 5xx, no answer, a redirect toolmenu doesn't follow or a body it doesn't read says nothing about whether it's there.`, unreadFix(asFetches), fetchLines(serverMetadataUrls(servers[0]), asFetches));
    return out;
  }
  if (!as) {
    say('auth/server-metadata', 'error', `No authorization server metadata for ${clip(servers[0], 200)} at the URIs the spec has clients try (RFC 8414, then OpenID Connect Discovery), so a client can't find where to send the user.`, `Serve the metadata at ${serverMetadataUrls(servers[0])[0]}.`, serverMetadataUrls(servers[0]).map((u) => `tried ${u}`));
    return out;
  }
  out.pkce = Array.isArray(as.code_challenge_methods_supported) ? (as.code_challenge_methods_supported as unknown[]).filter((m): m is string => typeof m === 'string').slice(0, 20).map((m) => m.slice(0, 64)) : undefined;
  if (!out.pkce?.includes('S256')) {
    // Microsoft Entra ID's OpenID metadata omits the field though it supports S256, so every
    // Microsoft-hosted server would show this error for something it doesn't lack: a warn.
    const entra = isEntraMetadata(out.serverMetadataUrl) && !out.pkce;
    say('auth/pkce',
      entra ? 'warn' : 'error',
      out.pkce
        ? `The authorization server's metadata (${out.serverMetadataUrl}) lists code_challenge_methods_supported ${JSON.stringify(out.pkce)}, without S256. MCP clients MUST use S256 when they can and MUST verify it's supported, so a client that follows the spec can't log in.`
        : (out.serverMetadataUrl ?? '').includes('openid-configuration')
          ? // OpenID Connect Discovery doesn't define the field, but MCP 2025-11-25 requires it
            // of providers that use it. Its absence says PKCE isn't advertised, not that it's
            // missing: Entra ID supports S256 and documents it, and omits the field.
            `The authorization server's OpenID Connect metadata (${out.serverMetadataUrl}) has no code_challenge_methods_supported. That doesn't show the server lacks PKCE (some support it without saying so here), but MCP 2025-11-25 requires providers that use OpenID Connect Discovery to include it, and tells clients to verify it and refuse to go on without it. So a client that follows the MCP spec to the letter won't log in, whatever the server supports.${entra ? ' This is Microsoft Entra ID, which supports S256 and leaves the field out of its OpenID metadata, so most clients do log in.' : ''}`
          : `The authorization server's metadata (${out.serverMetadataUrl}) has no code_challenge_methods_supported. Under RFC 8414 that means it doesn't support PKCE, and MCP clients MUST refuse to go on without it, so a client that follows the spec can't log in.`,
      'Add "code_challenge_methods_supported": ["S256"] to the authorization server metadata (and support it).',
    );
  }
  const dynamic = typeof as.registration_endpoint === 'string';
  const cimd = as.client_id_metadata_document_supported === true;
  out.registration = dynamic && cimd ? 'both' : dynamic ? 'dynamic' : cimd ? 'client-id-metadata' : 'none';
  if (out.registration === 'none') {
    say('auth/registration', 'info', `The authorization server offers no registration endpoint and no Client ID Metadata Documents, so every client needs an app registered ahead of time (toolmenu: --client-id).`, 'Support Client ID Metadata Documents (the spec\'s SHOULD) or dynamic client registration, so clients can log in without one.');
  }
  return out;
}

/** The text report: what each request got, where discovery led, then the findings. Server text is shown through plain(). */
export function authCheckText(checked: AuthCheck): string {
  const answers = (Object.entries(checked.answers) as [Probe, ProbeAnswer][]).map(([probe, answer]) => `${probe}: ${plain(answerText(answer))}`);
  // Each WWW-Authenticate once, with the requests that got it.
  const headers = new Map<string, Probe[]>();
  for (const [probe, answer] of Object.entries(checked.answers) as [Probe, ProbeAnswer][]) {
    if (answer.wwwAuthenticate) headers.set(answer.wwwAuthenticate, [...(headers.get(answer.wwwAuthenticate) ?? []), probe]);
  }
  const lines = [
    `toolmenu auth check  ${plain(checked.url)}`,
    ...(answers.length ? [`  without credentials  ${answers.join(' · ')}`] : []),
    ...(checked.supportedVersions?.length ? [`  server versions      ${checked.supportedVersions.map(plain).join(', ')}`] : []),
    ...[...headers].map(([header, probes]) => `  WWW-Authenticate     ${plain(header.slice(0, 120))} (${probes.join(', ')})`),
    ...(checked.status === 401 ? [`  discovery from       the 401 to ${checked.probedWith}`] : []),
    ...(checked.metadataUrl ? [`  resource metadata    ${plain(checked.metadataUrl)} (${checked.foundBy})`] : []),
    ...(checked.authorizationServers?.length ? [`  authorization        ${checked.authorizationServers.map(plain).join(', ')}`] : []),
    ...(checked.serverMetadataUrl ? [`  server metadata      ${plain(checked.serverMetadataUrl)} · PKCE ${checked.pkce?.map(plain).join(', ') ?? 'not listed'} · registration ${checked.registration}`] : []),
    '',
    ...findingLines(checked.findings),
    // Only when discovery was walked to the authorization server's metadata, the way a
    // client walks it: an answer that stopped earlier (unread, unreached, nothing asked)
    // checked nothing to tick, and metadata found at a well-known URI while the header
    // names another URL isn't where a client that has the header looks.
    checked.serverMetadataUrl && !checked.findings.some((f) => f.severity !== 'info') && !(checked.headerMetadataUrl && checked.foundBy !== 'header') ? '✓ discovery works the way the spec says' : '',
  ];
  return lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}
