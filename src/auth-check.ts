/*
 * toolmenu auth check <url>: an MCP server's OAuth discovery, checked the way a client
 * that follows the spec walks it, without logging in. Every step is a plain GET or a
 * request a client sends before it has credentials: what a 2026-07-28 client sends
 * (server/discover, then tools/list when discover answers with a 2026-07-28 result) and
 * what a 2025 client sends (initialize). Discovery is walked from the 401 a 2026-07-28
 * client gets, or else from the one a 2025 client gets; when the two get different
 * answers, the check says so.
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
}

export interface AuthCheck {
  url: string;
  /** The answer discovery was walked from (a 401), or else the one a 2026-07-28 client ends on. */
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
    if (!location) return { r };
    let next: URL;
    try {
      next = new URL(location, at);
    } catch {
      return { r, stopped: 'a redirect to a URL that doesn\'t parse, not followed' };
    }
    const where = `${next.origin}${next.pathname}`;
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
 * as it arrives and can end the read early (an SSE stream a server leaves open). The
 * request's timeout ends a body that stalls: the read throws, and the caller has no text.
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
        text += rest;
        each?.(rest, true);
        return { text, truncated: false };
      }
      bytes += value.byteLength;
      // The chunk that crosses the line isn't used: what's kept is under MAX_BODY bytes.
      if (bytes > MAX_BODY) return { text, truncated: true };
      const piece = decoder.decode(value, { stream: true });
      text += piece;
      if (each?.(piece, false)) return { text, truncated: false };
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
 * Server-sent events' data, parsed as the text arrives: each piece is scanned once, from
 * three characters before it (a blank line split across two pieces), not the whole
 * stream again. Returns the response to the probe once an event carries it.
 */
function sseResponses(): (piece: string, done: boolean) => Record<string, unknown> | undefined {
  let buffer = '';
  return (piece, done) => {
    const scanFrom = Math.max(0, buffer.length - 3);
    buffer += piece;
    const boundary = /\r?\n\r?\n/g;
    boundary.lastIndex = scanFrom;
    let start = 0;
    const events: string[] = [];
    for (let m = boundary.exec(buffer); m; m = boundary.exec(buffer)) {
      events.push(buffer.slice(start, m.index));
      start = m.index + m[0].length;
    }
    buffer = buffer.slice(start);
    if (done && buffer) events.push(buffer);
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
  /** server/discover only: the JSON-RPC response in the body, and whether the body was cut off at MAX_BODY. */
  message?: Record<string, unknown>;
  truncated?: boolean;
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
 * POST one request without credentials. Only server/discover's body is read: its result
 * decides what a 2026-07-28 client sends next. Failures are answers too (status 0).
 */
async function ask(url: string, method: Probe, timeoutMs: number): Promise<Got> {
  const { headers, body } = probeRequest(method);
  const signal = AbortSignal.timeout(timeoutMs);
  let got: Got;
  try {
    const { r, stopped } = await send(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(body) }, signal);
    got = { status: r.status, ...(r.headers.get('www-authenticate') ? { wwwAuthenticate: r.headers.get('www-authenticate')!.slice(0, 2000) } : {}), ...(stopped ? { error: stopped } : {}) };
    // The body of a 2xx (the result), or of a 4xx other than 401 and 403 (an
    // UnsupportedProtocolVersion error names the versions the server speaks).
    const readable = !stopped && ((r.status >= 200 && r.status < 300) || (r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 403));
    if (method !== 'server/discover' || !readable) {
      await r.body?.cancel().catch(() => {});
      return got;
    }
    try {
      if ((r.headers.get('content-type') ?? '').includes('text/event-stream')) {
        const next = sseResponses();
        const read = await readCapped(r, (piece, done) => !!(got.message = next(piece, done)));
        got.truncated = read.truncated;
      } else {
        const read = await readCapped(r);
        got.truncated = read.truncated;
        if (!read.truncated) got.message = responseOf(read.text);
      }
    } catch {
      // The body stalled past the timeout, or broke off: the status stands, with no result.
    }
    return got;
  } catch (error) {
    return { status: 0, error: reason(error, timeoutMs) };
  }
}

const isOk = (status: number) => status >= 200 && status < 300;

/** A server/discover result a 2026-07-28 client can use: it lists that version. */
function isModernDiscover(message: Record<string, unknown> | undefined): boolean {
  const result = message?.result as { supportedVersions?: unknown } | undefined;
  return Array.isArray(result?.supportedVersions) && result.supportedVersions.includes(MODERN_VERSION);
}

/** The versions server/discover named: its result's supportedVersions, or -32022's data.supported. */
function versionsOf(message: Record<string, unknown> | undefined): string[] | undefined {
  const result = message?.result as { supportedVersions?: unknown } | undefined;
  const error = message?.error as { code?: unknown; data?: { supported?: unknown } } | undefined;
  const list = result?.supportedVersions ?? (error?.code === -32022 ? error.data?.supported : undefined);
  return Array.isArray(list) ? list.filter((v): v is string => typeof v === 'string').slice(0, 20).map((v) => v.slice(0, 64)) : undefined;
}

/** An answer in a few words: HTTP 401, or no answer and why. */
export function answerText(answer: ProbeAnswer): string {
  return answer.status ? `HTTP ${answer.status}${answer.error ? ` (${answer.error})` : ''}` : `no answer (${answer.error ?? 'unknown'})`;
}

/**
 * What each kind of client ends on before it has credentials.
 *
 * A 2026-07-28 client sends server/discover. A 2xx result that lists 2026-07-28 (or one
 * too long to read whole) sends it on to tools/list, and that answer is its outcome. A
 * 401, a 403, a 5xx or no answer to discover stops it there. Anything else (a 404, a
 * 400, a JSON-RPC error, a result without 2026-07-28) sends it back to the 2025
 * initialize. A 2025 client sends initialize.
 */
async function probeBoth(url: string, timeoutMs: number): Promise<{ answers: AuthCheck['answers']; modern: [Probe, ProbeAnswer]; legacy: [Probe, ProbeAnswer]; versions?: string[] }> {
  const strip = ({ status, wwwAuthenticate, error }: Got): ProbeAnswer => ({ status, ...(wwwAuthenticate ? { wwwAuthenticate } : {}), ...(error ? { error } : {}) });
  const discover = await ask(url, 'server/discover', timeoutMs);
  const answers: AuthCheck['answers'] = { 'server/discover': strip(discover) };
  if (isOk(discover.status) && (discover.truncated || isModernDiscover(discover.message))) answers['tools/list'] = strip(await ask(url, 'tools/list', timeoutMs));
  const legacy: [Probe, ProbeAnswer] = ['initialize', (answers.initialize = strip(await ask(url, 'initialize', timeoutMs)))];
  const d = answers['server/discover']!;
  const stops = d.status === 0 || d.status === 401 || d.status === 403 || d.status >= 500;
  // On a fallback the 2026-07-28 client's outcome is the 2025 one, the same object.
  const modern: [Probe, ProbeAnswer] = answers['tools/list'] ? ['tools/list', answers['tools/list']] : stops ? ['server/discover', d] : legacy;
  const versions = versionsOf(discover.message);
  return { answers, modern, legacy, ...(versions ? { versions } : {}) };
}

/** A GET of a JSON document. `unread`: a 2xx whose body wasn't read, and why. */
interface Fetched extends ProbeAnswer {
  json?: Record<string, unknown>;
  unread?: string;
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
const fetchedText = (got: Fetched) => (got.unread ? `HTTP ${got.status}, not read: ${got.unread}` : answerText(got));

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
  return fetches.some((f) => f.unread || f.error || f.status === 0 || f.status === 401 || f.status === 403 || f.status === 429 || f.status >= 500);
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

/** What to do when a request isn't answered with the 401 the other protocol's client gets. */
function notToldFix(probe: Probe, answer: ProbeAnswer): string {
  if (answer.status === 0) return `Make sure ${probe} is answered in time: a client can't go on without it.`;
  if (answer.status >= 500) return `Fix the server error on ${probe}: a client can't go on past it.`;
  return `Answer ${probe} without credentials with 401 and WWW-Authenticate${answer.status === 403 ? ', not 403' : ''}, as the other protocol's request is answered.`;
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
  // Discovery is walked from a 401: the one a 2026-07-28 client gets, or else a 2025 client's.
  const from = modernAnswer.status === 401 ? modern : legacyAnswer.status === 401 ? legacy : undefined;
  // One protocol's client asked to log in while the other's is served: no login to check.
  const open = from && (isOk(modernAnswer.status) ? modern : isOk(legacyAnswer.status) ? legacy : undefined);
  const [probedWith, answer] = open ?? from ?? modern;
  out.status = answer.status;
  out.probedWith = probedWith;
  if (answer.wwwAuthenticate) out.wwwAuthenticate = answer.wwwAuthenticate;

  if (open) {
    say('auth/discovery',
      'info',
      from === modern
        ? `${url} asks 2026-07-28 clients to log in (HTTP 401 to ${modernProbe}) and serves 2025 clients without credentials (HTTP ${legacyAnswer.status} to initialize), so whether a client logs in depends on the protocol it speaks. OAuth discovery wasn't checked.`
        : `${url} serves 2026-07-28 clients without credentials (HTTP ${modernAnswer.status} to ${modernProbe}) and asks 2025 clients to log in (HTTP 401 to initialize), so whether a client logs in depends on the protocol it speaks. OAuth discovery wasn't checked.`,
      from === modern && modernProbe === 'server/discover'
        ? 'If the server is open, answer server/discover without credentials too: a 2026-07-28 client stops at the 401 (snapshot reports it as spec/discover-refused).'
        : 'Ask for credentials the same way on both protocols, then run the check again.',
      lines,
    );
    return out;
  }
  if (!from) {
    const said = joinAnd(sent.map(([probe, a]) => `${probe} with ${answerText(a)}`));
    if (isOk(modernAnswer.status) || isOk(legacyAnswer.status)) say('auth/discovery', 'info', `${url} answered ${said} without credentials, so it doesn't ask for OAuth: nothing to check.`);
    else {
      say('auth/discovery',
        'info',
        `${url} answered ${said} without credentials, none with 401, so a client isn't told to log in.`,
        sent.some(([, a]) => a.status === 403)
          ? 'A server that wants OAuth answers 401 with WWW-Authenticate, not 403.'
          : 'If the server needs a login, answer requests without credentials with 401 and WWW-Authenticate: Bearer resource_metadata="…".',
      );
    }
    return out;
  }
  // The other protocol's client isn't told to log in: a 403, a server error, no answer,
  // or (on tools/list) another refusal. A 2025 client refused with a 400 or a 404 is a
  // server that doesn't speak 2025, which is no finding here. When a 2026-07-28 client
  // fell back to initialize, both got the same answer.
  if (modern !== legacy) {
    if (from === legacy && !isOk(modernAnswer.status)) {
      say('auth/discovery', 'info', `A 2026-07-28 client gets ${answerText(modernAnswer)} to ${modernProbe} and stops there, so it isn't told to log in. A 2025 client gets a 401 to initialize, and discovery was checked from that.`, notToldFix(modernProbe, modernAnswer), lines);
    } else if (from === modern && (legacyAnswer.status === 0 || legacyAnswer.status === 403 || legacyAnswer.status >= 500)) {
      say('auth/discovery', 'info', `A 2025 client gets ${answerText(legacyAnswer)} to initialize, so it isn't told to log in. A 2026-07-28 client gets a 401 to ${modernProbe}, and discovery was checked from that.`, notToldFix('initialize', legacyAnswer), lines);
    }
  }

  // 1. Where the protected resource metadata is: the header first, then the well-known URIs.
  const fromHeader = resourceMetadataOf(out.wwwAuthenticate);
  const known = wellKnownResource(url);
  const tries: [string, AuthCheck['foundBy']][] = [...(fromHeader ? ([[fromHeader, 'header']] as [string, AuthCheck['foundBy']][]) : []), [known.path, 'well-known path'], [known.root, 'well-known root']];
  let prm: Record<string, unknown> | undefined;
  const prmFetches: Fetched[] = [];
  for (const [where, how] of tries) {
    const got = await getJson(where, timeoutMs);
    prmFetches.push(got);
    if (got.json) {
      prm = got.json;
      out.metadataUrl = where;
      out.foundBy = how;
      break;
    }
  }
  if (!out.wwwAuthenticate && !prm) {
    say('auth/discovery', 'info', `The 401 has no WWW-Authenticate header, and there's no OAuth protected resource metadata, so the server doesn't advertise OAuth. Authorization is OPTIONAL in MCP: if it takes an API key or another credential, that's fine; if it means OAuth, no client can find where to log in.`, 'If the server uses OAuth, answer 401 with WWW-Authenticate: Bearer resource_metadata="…" and serve the metadata (RFC 9728).', [`tried ${known.path}`, `tried ${known.root}`]);
    return out;
  }
  if (!out.wwwAuthenticate) {
    say('auth/discovery', prm ? 'info' : 'error', `The 401 has no WWW-Authenticate header${prm ? ', so clients find the metadata only at the well-known URI' : ''}.`, 'Answer 401 with WWW-Authenticate: Bearer resource_metadata="<your metadata URL>" (RFC 9728 §5.1).');
  } else if (!fromHeader && prm) {
    say('auth/discovery', 'info', `The 401's WWW-Authenticate header has no resource_metadata, so clients find the metadata only at the well-known URI (${out.foundBy}).`, 'Add resource_metadata="<your metadata URL>" to the WWW-Authenticate header (RFC 9728 §5.1).', [`WWW-Authenticate: ${out.wwwAuthenticate.slice(0, 200)}`]);
  }
  if (!prm && unreadable(prmFetches)) {
    say('auth/discovery', 'info', `Couldn't read the protected resource metadata, so whether it's there wasn't checked: a 403, a 5xx, no answer, a redirect toolmenu doesn't follow or a body it doesn't read says nothing about the document.`, 'Run the check again from another network.', tries.slice(0, prmFetches.length).map(([u], i) => `${u}: ${fetchedText(prmFetches[i])}`));
    return out;
  }
  if (!prm) {
    say('auth/discovery',
      'error',
      `No OAuth protected resource metadata where the spec says to look, so a client that follows it can't find where to log in. MCP servers MUST serve it (RFC 9728), named in the 401's WWW-Authenticate header or at a well-known URI.`,
      'Serve the metadata at /.well-known/oauth-protected-resource (with the MCP path appended), and name it in the 401: WWW-Authenticate: Bearer resource_metadata="…".',
      [...(fromHeader ? [`named in WWW-Authenticate: ${fromHeader} (not JSON, or not there)`] : []), `tried ${known.path}`, `tried ${known.root}`],
    );
    return out;
  }
  if (fromHeader && out.metadataUrl !== fromHeader) {
    say('auth/discovery', 'warn', `The 401's WWW-Authenticate names ${fromHeader}, which isn't there, but the well-known URI serves the metadata. Clients use the header's URL when it's present.`, 'Point resource_metadata at the URL that serves the metadata.');
  }

  // 2. The metadata: its authorization servers, and its resource.
  out.resource = typeof prm.resource === 'string' ? prm.resource : undefined;
  const servers = Array.isArray(prm.authorization_servers) ? prm.authorization_servers.filter((s): s is string => typeof s === 'string') : [];
  out.authorizationServers = servers;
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
        ? `Serve protected resource metadata there instead: {"resource": "${url}", "authorization_servers": ["${typeof prm.issuer === 'string' ? prm.issuer.replace(/\/$/, '') : 'https://your-auth-server'}"]}, and keep the authorization server metadata at /.well-known/oauth-authorization-server.`
        : 'Add "authorization_servers": ["https://your-auth-server"] to the metadata.',
    );
  }
  // RFC 9728 §3.3: metadata named by WWW-Authenticate must have the URL the client
  // called as its resource; metadata from a well-known URI, the identifier that URI was
  // built from (the origin for the root one, origin and path for the path one).
  const u = new URL(url);
  const expected = out.foundBy === 'well-known root' ? u.origin : out.foundBy === 'well-known path' ? `${u.origin}${u.pathname.replace(/\/$/, '')}` : url;
  if (!out.resource) {
    // Said once, with the mix-up, when it's the authorization server's document.
    if (!serverDoc) say('auth/resource-metadata', 'error', `The protected resource metadata (${out.metadataUrl}) has no "resource". RFC 9728 requires it, and a client checks it against the server it's connecting to.`, `Add "resource": "${url}" to the metadata.`);
  } else if (out.resource !== expected) {
    const sameButSlash = out.resource.replace(/\/$/, '') === expected.replace(/\/$/, '');
    // The official SDK's checkResourceAllowed takes a resource on the same origin whose
    // path is a parent of the URL's (trailing slashes aside); RFC 9728 says identical.
    // What the official SDK compares: the server's URL against the resource, a same-origin
    // parent path accepted (checkResourceAllowed), whatever URI the metadata came from.
    const parent = (() => {
      try {
        const r = new URL(out.resource);
        const e = new URL(url);
        const slash = (p: string) => (p.endsWith('/') ? p : p + '/');
        return r.origin === e.origin && slash(e.pathname).startsWith(slash(r.pathname));
      } catch {
        return false;
      }
    })();
    say('auth/resource-metadata',
      sameButSlash || parent ? 'warn' : 'error',
      `The protected resource metadata (${out.foundBy === 'header' ? 'named by WWW-Authenticate' : `at the ${out.foundBy} URI`}) says resource "${out.resource}", not "${expected}"${out.foundBy === 'header' ? ', the URL the client called' : ', the identifier that URI is built from'}. RFC 9728 §3.3: a client MUST NOT use metadata whose resource isn't identical to it.${sameButSlash ? ' Only a trailing slash differs: the official MCP SDK client accepts it, a client that follows the RFC to the letter doesn\'t.' : parent ? (out.resource.replace(/\/$/, '') === url.replace(/\/$/, '') ? ' It\'s the server\'s own URL, which the official MCP SDK client compares against and accepts; a client that follows the RFC to the letter doesn\'t.' : ' It\'s a parent of the server\'s URL on the same origin: the official MCP SDK client accepts it, a client that follows the RFC to the letter doesn\'t.') : ''}`,
      `Make "resource" exactly ${expected}.`,
    );
  }
  if (!servers.length) return out;

  // 3. The first authorization server's metadata: PKCE, and how a client registers.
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
    say('auth/server-metadata', 'info', `Couldn't read ${servers[0]}'s authorization server metadata, so PKCE and registration weren't checked: a 403, a 5xx, no answer, a redirect toolmenu doesn't follow or a body it doesn't read says nothing about whether it's there.`, 'Run the check again from another network.', serverMetadataUrls(servers[0]).slice(0, asFetches.length).map((u, i) => `${u}: ${fetchedText(asFetches[i])}`));
    return out;
  }
  if (!as) {
    say('auth/server-metadata', 'error', `No authorization server metadata for ${servers[0]} at the URIs the spec has clients try (RFC 8414, then OpenID Connect Discovery), so a client can't find where to send the user.`, `Serve the metadata at ${serverMetadataUrls(servers[0])[0]}.`, serverMetadataUrls(servers[0]).map((u) => `tried ${u}`));
    return out;
  }
  out.pkce = Array.isArray(as.code_challenge_methods_supported) ? (as.code_challenge_methods_supported as unknown[]).slice(0, 20).map((m) => String(m).slice(0, 64)) : undefined;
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
  const walked = checked.status === 401;
  const lines = [
    `toolmenu auth check  ${plain(checked.url)}`,
    ...(answers.length ? [`  without credentials  ${answers.join(' · ')}`] : []),
    ...(checked.supportedVersions?.length ? [`  server versions      ${checked.supportedVersions.map(plain).join(', ')}`] : []),
    ...(walked ? [`  WWW-Authenticate     ${checked.wwwAuthenticate ? plain(checked.wwwAuthenticate.slice(0, 120)) : 'none'} (the 401 to ${checked.probedWith})`] : []),
    ...(checked.metadataUrl ? [`  resource metadata    ${plain(checked.metadataUrl)} (${checked.foundBy})`] : []),
    ...(checked.authorizationServers?.length ? [`  authorization        ${checked.authorizationServers.map(plain).join(', ')}`] : []),
    ...(checked.serverMetadataUrl ? [`  server metadata      ${plain(checked.serverMetadataUrl)} · PKCE ${checked.pkce?.map(plain).join(', ') ?? 'not listed'} · registration ${checked.registration}`] : []),
    '',
    ...findingLines(checked.findings),
    checked.findings.some((f) => f.severity !== 'info') ? '' : '✓ discovery works the way the spec says',
  ];
  return lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}
