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

/**
 * Why toolmenu won't fetch a URL a server named (the 401's resource_metadata, an
 * authorization server), as a phrase that reads after "which is"; undefined if it will.
 * It fetches an https URL, or http when the server itself is on http (a local test
 * server). Not data:, file: or another scheme, not plain http from an https server, not
 * one with credentials in it, and not one so long it can only be a mistake.
 */
function notFetchable(named: string, serverUrl: string): string | undefined {
  if (named.length > 2048) return 'longer than 2,048 characters';
  let parsed: URL;
  try {
    parsed = new URL(named);
  } catch {
    return 'not a URL';
  }
  if (parsed.username || parsed.password) return 'a URL with credentials in it';
  if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && new URL(serverUrl).protocol === 'http:')) return undefined;
  return 'not an https URL';
}

/**
 * One request, its redirects followed by hand: at most five, never from https to plain
 * http, and a POST only on 307 or 308, which keep the method and body (on a 301, 302 or
 * 303 a client turns it into a GET, which isn't an MCP request). `stopped` says which
 * redirect wasn't followed; the response is then that redirect's.
 */
async function send(url: string, init: { method: 'GET' | 'POST'; headers: Record<string, string>; body?: string }, signal: AbortSignal): Promise<{ r: Response; stopped?: string }> {
  let at = url;
  for (let hop = 0; ; hop++) {
    const r = await fetch(at, { ...init, signal, redirect: 'manual' });
    if (r.status < 300 || r.status >= 400 || r.status === 304) return { r };
    const location = r.headers.get('location');
    if (!location) return { r, stopped: `a ${r.status} without a Location header` };
    let next: URL;
    try {
      next = new URL(location, at);
    } catch {
      return { r, stopped: 'a redirect to a URL that doesn\'t parse, not followed' };
    }
    const where = clip(`${next.origin}${next.pathname}`, 200);
    // fetch refuses such a URL outright; said here as the redirect it is.
    if (next.username || next.password) return { r, stopped: `a redirect to ${where} with credentials in the URL, not followed` };
    const follows = init.method === 'POST' ? [307, 308] : [301, 302, 303, 307, 308];
    if (!follows.includes(r.status)) {
      return { r, stopped: init.method === 'POST' && [301, 302, 303].includes(r.status) ? `a redirect to ${where}, not followed: on ${r.status} a client turns the POST into a GET` : `a ${r.status} to ${where}, not followed` };
    }
    if (next.protocol !== 'https:' && next.protocol !== 'http:') return { r, stopped: `a redirect to ${next.protocol} not followed` };
    if (new URL(at).protocol === 'https:' && next.protocol !== 'https:') return { r, stopped: `a redirect to ${where}, not followed: it leaves HTTPS` };
    if (hop === MAX_REDIRECTS) return { r, stopped: `more than ${MAX_REDIRECTS} redirects` };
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
function responseOf(text: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
    const message = parsed as Record<string, unknown>;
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
}

const isTimeout = (error: unknown): boolean => error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');

/** Why a request got no answer, in a few words. */
function reason(error: unknown, timeoutMs: number): string {
  if (isTimeout(error)) return `no answer in ${timeoutMs} ms`;
  const cause = error instanceof Error ? (error.cause as { code?: unknown; message?: unknown } | undefined) : undefined;
  const text = typeof cause?.code === 'string' ? cause.code : typeof cause?.message === 'string' ? cause.message : error instanceof Error ? error.message : String(error);
  return text.slice(0, 200);
}

/**
 * POST one request without credentials, and read the JSON-RPC response from a 2xx (a
 * JSON body or an SSE stream): an HTTP 200 can carry an error. server/discover's 4xx body
 * is read too, for the versions an UnsupportedProtocolVersion error names. Failures are
 * answers too (status 0).
 */
async function ask(url: string, method: Probe, timeoutMs: number): Promise<Got> {
  const { headers, body } = probeRequest(method);
  const signal = AbortSignal.timeout(timeoutMs);
  let got: Got;
  try {
    const { r, stopped } = await send(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(body) }, signal);
    const www = r.headers.get('www-authenticate');
    got = { status: r.status, ...(www ? { wwwAuthenticate: www.slice(0, 2000) } : {}), ...(stopped ? { error: stopped } : {}) };
    const ok = isOk(r.status);
    const readable = !stopped && (ok || (method === 'server/discover' && r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 403));
    if (!readable) {
      await r.body?.cancel().catch(() => {});
      return got;
    }
    let truncated = false;
    try {
      if ((r.headers.get('content-type') ?? '').includes('text/event-stream')) {
        const next = sseResponses();
        truncated = (await readCapped(r, (piece, done) => !!(got.message = next(piece, done)))).truncated;
      } else {
        const read = await readCapped(r);
        truncated = read.truncated;
        if (!truncated) got.message = responseOf(read.text);
      }
    } catch {
      // The body stalled past the timeout, or broke off: no response in it.
      got.message = undefined;
    }
    if (ok) got.reply = truncated ? 'over 1 MiB' : !got.message ? 'none' : 'result' in got.message ? 'result' : 'error';
    if (got.message && 'error' in got.message) {
      const e = got.message.error as { code?: unknown; message?: unknown } | undefined;
      got.rpcError = { ...(typeof e?.code === 'number' ? { code: e.code } : {}), ...(typeof e?.message === 'string' ? { message: clip(e.message, 200) } : {}) };
    }
    return got;
  } catch (error) {
    return { status: 0, error: reason(error, timeoutMs) };
  }
}

const isOk = (status: number) => status >= 200 && status < 300;

/**
 * A server/discover result a 2026-07-28 client can use, as the official SDK client
 * validates it: supportedVersions, all strings, listing that version, and a
 * capabilities object.
 */
function isModernDiscover(message: Record<string, unknown> | undefined): boolean {
  const result = message?.result as { supportedVersions?: unknown; capabilities?: unknown } | undefined;
  const versions = result?.supportedVersions;
  const capabilities = result?.capabilities;
  return Array.isArray(versions) && versions.every((v) => typeof v === 'string') && versions.includes(MODERN_VERSION) && !!capabilities && typeof capabilities === 'object' && !Array.isArray(capabilities);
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
  if (status === 0 || status === 401 || status === 403 || status >= 500) return 'stop';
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
async function probeBoth(url: string, timeoutMs: number): Promise<{ answers: AuthCheck['answers']; modern: [Probe, ProbeAnswer]; legacy: [Probe, ProbeAnswer]; versions?: string[] }> {
  const strip = ({ message: _, ...answer }: Got): ProbeAnswer => answer;
  const discover = await ask(url, 'server/discover', timeoutMs);
  const step = modernStep(discover);
  const answers: AuthCheck['answers'] = { 'server/discover': strip(discover) };
  if (step === 'modern') answers['tools/list'] = strip(await ask(url, 'tools/list', timeoutMs));
  const legacy: [Probe, ProbeAnswer] = ['initialize', (answers.initialize = strip(await ask(url, 'initialize', timeoutMs)))];
  const modern: [Probe, ProbeAnswer] = step === 'modern' ? ['tools/list', answers['tools/list']!] : step === 'stop' ? ['server/discover', answers['server/discover']!] : legacy;
  const versions = versionsOf(discover.message);
  return { answers, modern, legacy, ...(versions ? { versions } : {}) };
}

/** A GET of a JSON document. `unread`: a 2xx whose body wasn't read, and why. `skipped`: not requested, and why. */
interface Fetched extends ProbeAnswer {
  json?: Record<string, unknown>;
  unread?: string;
  skipped?: string;
}

async function getJson(url: string, timeoutMs: number): Promise<Fetched> {
  let sent: Awaited<ReturnType<typeof send>>;
  try {
    sent = await send(url, { method: 'GET', headers: { Accept: 'application/json' } }, AbortSignal.timeout(timeoutMs));
  } catch (error) {
    return { status: 0, error: reason(error, timeoutMs) };
  }
  const { r, stopped } = sent;
  if (stopped || !r.ok) {
    await r.body?.cancel().catch(() => {});
    return { status: r.status, ...(stopped ? { error: stopped } : {}) };
  }
  let text: string;
  try {
    const read = await readCapped(r);
    if (read.truncated) return { status: r.status, unread: `over ${MAX_BODY / 1_048_576} MiB` };
    text = read.text;
  } catch (error) {
    return { status: r.status, unread: `the body broke off (${reason(error, timeoutMs)})` };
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

/** What to do about documents that couldn't be read, by why. */
function unreadFix(fetches: Fetched[]): string {
  const fixes = new Set<string>();
  for (const f of fetches) {
    if (f.skipped) fixes.add('Name the metadata by its https URL.');
    else if (f.unread?.startsWith('over')) fixes.add(`Keep the document under ${MAX_BODY / 1_048_576} MiB: it's a few kilobytes of JSON.`);
    else if (f.error?.includes('leaves HTTPS')) fixes.add('Serve the metadata over https, without a redirect to http.');
    else if (f.error?.includes('redirect')) fixes.add('Serve the metadata where it\'s asked for, or redirect with 301, 302, 303, 307 or 308.');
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
  return { path: `${u.origin}/.well-known/oauth-protected-resource${path}`, root: `${u.origin}/.well-known/oauth-protected-resource` };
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
 * result), refused in a way it can't get past (no answer, a 403, a 429, a 5xx, a 2xx
 * without a result), or something else (a 400 or a 404: for initialize, a server that
 * doesn't speak 2025).
 */
type Kind = 'asks' | 'served' | 'refused' | 'other';
function kindOf(answer: ProbeAnswer): Kind {
  if (answer.status === 401) return 'asks';
  if (served(answer)) return 'served';
  if (answer.status === 0 || answer.status === 403 || answer.status === 429 || answer.status >= 500 || isOk(answer.status)) return 'refused';
  return 'other';
}

/** What to do about a request that neither asked for credentials nor was served, given how the other protocol's request was answered. */
function fixFor(probe: Probe, answer: ProbeAnswer, other: { probe: Probe; kind: Kind }): string {
  if (answer.status === 0) return `Make sure ${probe} is answered in time (or rerun with a longer --timeout): a client can't go on without an answer.`;
  if (answer.status === 429) return `${probe} was rate-limited (HTTP 429): run the check again later.`;
  if (answer.status >= 500) return `Fix the server error on ${probe}: a client can't go on past it.`;
  if (answer.reply === 'none') return `Answer ${probe} with a JSON-RPC response${probe === 'server/discover' ? ' (a result, or "method not found" from a server that doesn\'t speak 2026-07-28)' : ''}.`;
  if (other.kind === 'asks') return `Answer ${probe} without credentials with 401 and WWW-Authenticate${answer.status === 403 ? ', not 403' : ''}, as ${other.probe} is answered.`;
  return `Answer ${probe} without credentials as ${other.probe} is answered, or with 401 and WWW-Authenticate if it needs a login.${probe === 'server/discover' ? ' snapshot reports a 401 or 403 to server/discover as spec/discover-refused.' : ''}`;
}

export async function authCheck(url: string, timeoutMs = 15_000): Promise<AuthCheck> {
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
  if (answer.wwwAuthenticate) out.wwwAuthenticate = answer.wwwAuthenticate;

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
        sent.some(([, a]) => a.status === 0)
          ? 'Some requests got no answer: run the check again, with a longer --timeout or from another network.'
          : sent.some(([, a]) => a.status === 403)
            ? 'A server that wants OAuth answers 401 with WWW-Authenticate, not 403.'
            : 'If the server needs a login, answer requests without credentials with 401 and WWW-Authenticate: Bearer resource_metadata="…".',
      );
    }
    return out;
  }
  // Dreamwork's shape: a 401 to server/discover while initialize is served. The server
  // may not use OAuth at all, and the 401 is the note above's finding.
  const discoverRefusal = !same && from === modern && modernProbe === 'server/discover' && legacyKind === 'served';

  // 1. Where the protected resource metadata is: the header first, then the well-known URIs.
  const fromHeader = resourceMetadataOf(out.wwwAuthenticate);
  const known = wellKnownResource(url);
  const tries: [string, AuthCheck['foundBy']][] = [...(fromHeader ? ([[fromHeader, 'header']] as [string, AuthCheck['foundBy']][]) : []), [known.path, 'well-known path'], [known.root, 'well-known root']];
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
    say('auth/discovery', 'info', `${out.wwwAuthenticate ? "Couldn't read" : "The 401 has no WWW-Authenticate header, and toolmenu couldn't read"} the protected resource metadata, so whether it's there wasn't checked: a 403, a 5xx, no answer, a URL or redirect toolmenu doesn't follow, or a body it doesn't read says nothing about the document.`, unreadFix(prmFetches), fetchLines(tries.map(([u]) => u), prmFetches));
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
    say('auth/discovery',
      'info',
      "The 401 to server/discover names no metadata, and there's none at the well-known URIs. With initialize answered without credentials, the server may not use OAuth at all, and the 401 itself is the problem: see the finding on the two protocols.",
      "If the server uses OAuth, serve the metadata (RFC 9728) and name it in the 401; if it doesn't, answer server/discover without credentials, as initialize is.",
      [`tried ${known.path}`, `tried ${known.root}`]);
    return out;
  }
  if (!prm) {
    say('auth/discovery',
      'error',
      `No OAuth protected resource metadata where the spec says to look, so a client that follows it can't find where to log in. MCP servers MUST serve it (RFC 9728), named in the 401's WWW-Authenticate header or at a well-known URI.`,
      'Serve the metadata at /.well-known/oauth-protected-resource (with the MCP path appended), and name it in the 401: WWW-Authenticate: Bearer resource_metadata="…".',
      [...(fromHeader ? [`named in WWW-Authenticate: ${clip(fromHeader, 200)} (${headerSkipped ? `not fetched: ${headerSkipped}` : 'not JSON, or not there'})`] : []), `tried ${known.path}`, `tried ${known.root}`],
    );
    return out;
  }
  if (fromHeader && out.metadataUrl !== fromHeader) {
    say('auth/discovery',
      'warn',
      `The 401's WWW-Authenticate names ${clip(fromHeader, 200)}, which ${headerSkipped ? `toolmenu didn't fetch (${headerSkipped})` : "isn't there"}, but the well-known URI serves the metadata. Clients use the header's URL when it's present.`,
      `Point resource_metadata at the${headerSkipped ? ' https' : ''} URL that serves the metadata.`);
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
  // an https URL; anything else isn't fetched (a server could point it at the network
  // toolmenu runs on, or at a data: URL).
  const issuerSkipped = notFetchable(servers[0], url);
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
    // Only when discovery was walked to the authorization server's metadata: an answer
    // that stopped earlier (unread, unreached, nothing asked) checked nothing to tick.
    checked.serverMetadataUrl && !checked.findings.some((f) => f.severity !== 'info') ? '✓ discovery works the way the spec says' : '',
  ];
  return lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}
