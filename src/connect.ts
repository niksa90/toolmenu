import { Client, DEFAULT_REQUEST_TIMEOUT_MSEC, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { Transport } from '@modelcontextprotocol/client';
import type { ChildProcess } from 'node:child_process';
import type { Stream } from 'node:stream';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/client/stdio';
import { hasLogin, StoredOAuthProvider } from './auth.js';
import { explain, isCredentialHeader, redirectError, Trace } from './explain.js';
import { endSession } from './close.js';
import { eraOf } from './menu.js';
import type { Era } from './types.js';
import { VERSION } from './version.js';

/**
 * Which handshake to make. auto: try the 2026-07-28 `server/discover` first and fall back
 * to the 2025 one. legacy: the 2025 handshake only. modern: 2026-07-28 only, an error if
 * the server can't speak it.
 */
/**
 * Run `work` with the SDK's "[mcp-sdk] excluding tool" warnings held back. The SDK
 * client drops a tool with an invalid x-mcp-header from its own tools/list (also
 * inside callTool, when it refreshes its list) and console.warns about it; toolmenu
 * reads the list off the wire and reports those tools as spec/x-mcp-header findings.
 * Only while toolmenu lists or calls, so an app that imports toolmenu keeps its own
 * warnings. Overlapping runs share one filter, put in by the first and taken out by
 * the last.
 */
let quieting = 0;
let originalWarn: typeof console.warn | undefined;
let installedWarn: typeof console.warn | undefined;
export async function quietExclusions<T>(work: () => Promise<T>): Promise<T> {
  if (quieting++ === 0) {
    originalWarn = console.warn;
    const warn = originalWarn.bind(console);
    installedWarn = (...args: unknown[]) => {
      if (typeof args[0] === 'string' && args[0].startsWith('[mcp-sdk] excluding tool ')) return;
      warn(...args);
    };
    console.warn = installedWarn;
  }
  try {
    return await work();
  } finally {
    if (--quieting === 0 && originalWarn) {
      // Only take out our own filter: a replacement put in meanwhile stays.
      if (console.warn === installedWarn) console.warn = originalWarn;
      originalWarn = installedWarn = undefined;
    }
  }
}

export type Protocol = 'auto' | 'legacy' | 'modern';
export const PROTOCOLS: readonly Protocol[] = ['auto', 'legacy', 'modern'];
export const MODERN_VERSION = '2026-07-28';

/** How toolmenu answers every elicitation: the user said no, or dismissed it. Never accept: that needs values, and an LLM or a person to pick them. */
export type Elicitation = 'decline' | 'cancel';
export const ELICITATIONS: readonly Elicitation[] = ['decline', 'cancel'];

export type Target =
  | { kind: 'stdio'; command: string; args: string[]; env?: Record<string, string>; cwd?: string; protocol?: Protocol; elicitation?: Elicitation; apps?: boolean }
  | { kind: 'http'; url: string; headers?: Record<string, string>; noAuth?: boolean; protocol?: Protocol; elicitation?: Elicitation; apps?: boolean };

/** The MCP Apps extension (ext-apps): interactive UI a tool names in _meta.ui.resourceUri. */
export const APPS_EXTENSION = 'io.modelcontextprotocol/ui';
/** The one content type an MCP App's resource may have. */
export const APPS_MIME_TYPE = 'text/html;profile=mcp-app';

export interface WireResponse {
  method: string;
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
  /** The `uri` the request named (resources/read): which read an answer is to, when one comes late. */
  uri?: string;
}

export const SUBSCRIPTION_ID = 'io.modelcontextprotocol/subscriptionId';

export interface WireNotification {
  method: string;
  /** `_meta`'s `io.modelcontextprotocol/subscriptionId`, as sent (any JSON value). */
  subscriptionId?: unknown;
  /** An acknowledgement's `notifications`, as sent: the filter the server agreed to honor. */
  honored?: unknown;
}

/** Every response the server sent, matched to the request method, as it came off the wire. */
export class WireLog {
  readonly responses: WireResponse[] = [];
  /** Methods of notifications the server sent, in order. */
  readonly notifications: string[] = [];
  /**
   * The same notifications, in the same order, with the subscription they name
   * (`io.modelcontextprotocol/subscriptionId` in `_meta`; undefined when absent). Read
   * before the SDK client sees them: it consumes a listen's acknowledgement.
   */
  readonly notes: WireNotification[] = [];
  /** `subscriptions/listen` requests sent, in order: their JSON-RPC id, and where `notes` stood then. */
  readonly listens: { id: string | number; at: number }[] = [];
  private pending = new Map<string | number, { method: string; uri?: string }>();

  tap(transport: Transport): void {
    const send = transport.send.bind(transport);
    transport.send = (message, options) => {
      if ('method' in message && 'id' in message && message.id !== undefined) {
        const uri = (message.params as { uri?: unknown } | undefined)?.uri;
        this.pending.set(message.id, { method: message.method, ...(typeof uri === 'string' ? { uri } : {}) });
        if (message.method === 'subscriptions/listen') this.listens.push({ id: message.id, at: this.notes.length });
      }
      return send(message, options);
    };
    const onmessage = transport.onmessage;
    transport.onmessage = (message, extra) => {
      if ('method' in message && !('id' in message && message.id !== undefined)) {
        this.notifications.push(message.method);
        const meta = (message.params as { _meta?: unknown } | undefined)?._meta;
        const sub = meta && typeof meta === 'object' ? (meta as Record<string, unknown>)[SUBSCRIPTION_ID] : undefined;
        const filter = (message.params as { notifications?: unknown } | undefined)?.notifications;
        this.notes.push({
          method: message.method,
          ...(sub !== undefined ? { subscriptionId: sub } : {}),
          ...(message.method === 'notifications/subscriptions/acknowledged' && filter !== undefined ? { honored: filter } : {}),
        });
      }
      if (!('method' in message) && 'id' in message && message.id !== undefined) {
        const sent = this.pending.get(message.id);
        if (sent) {
          this.pending.delete(message.id);
          this.responses.push({
            method: sent.method,
            ...(sent.uri !== undefined ? { uri: sent.uri } : {}),
            ...('result' in message ? { result: message.result as Record<string, unknown> } : {}),
            ...('error' in message ? { error: message.error as WireResponse['error'] } : {}),
          });
        }
      }
      onmessage?.(message, extra);
    };
  }

  /** How many notifications of `method` arrived after the first `mark` notifications. */
  notificationsSince(mark: number, method: string): number {
    return this.notifications.slice(mark).filter((m) => m === method).length;
  }

  /** Responses to `method` received since `mark` (a previous `responses.length`). */
  since(mark: number, method: string): WireResponse[] {
    return this.responses.slice(mark).filter((r) => r.method === method);
  }
}

export interface Connection {
  client: Client;
  wire: WireLog;
  protocolVersion?: string;
  era?: Era;
  server: { name?: string; version?: string };
  capabilities: Record<string, unknown>;
  /** server/discover got this HTTP status (401 or 403) and the 2025 handshake served the menu (spec/discover-refused). */
  discoverRefused?: number;
  /**
   * stdio, negotiated by toolmenu and ended on 2025: how long the server/discover probe
   * took (the SDK sends it to a throwaway process first), and the probe's timeout.
   */
  discoverWait?: { ms: number; timeoutMs: number };
  /** The handshake's instructions, which clients may add to the model's context. */
  instructions?: string;
  /** True when the request carried credentials (an Authorization-style header). */
  usedAuth: boolean;
  stderr: () => string;
  close: () => Promise<void>;
  /** An error from a request on this connection, said with what the connection saw (exit code, stderr, stray stdout). */
  explain?: (error: unknown, stage: string) => unknown;
  /** stdio, after close(): whether the server exited on its own once its stdin closed, or was signalled. */
  stdinClose?: () => StdinClose | undefined;
  /** Resolves once a server that just failed a request has had its say on stderr (all of it, if it exited). */
  stderrSettled?: () => Promise<void>;
}

/** How a stdio server took its stdin closing: it exited `ms` later, or was still running when signalled `waitedMs` later. */
export type StdinClose = { exited: true; ms: number } | { exited: false; waitedMs: number };

export interface ConnectOptions {
  timeoutMs?: number;
}

export async function connect(target: Target, options: ConnectOptions = {}): Promise<Connection> {
  const client = new Client(
    { name: 'toolmenu', version: VERSION },
    {
      versionNegotiation: { mode: target.protocol === 'legacy' ? 'legacy' : target.protocol === 'modern' ? { pin: MODERN_VERSION } : 'auto' },
      // With target.elicitation set, the connection declares elicitation, form and URL
      // mode: session, so a tool that asks the user something runs its "the user said
      // no" path instead of failing (2026-07-28 multi round-trip requests); and, from
      // 0.22, snapshot's listing, since a server may list more tools to a client that
      // can be asked things (github-mcp-server's delete_repository). snapshot lists
      // once more without it (menu/capability-dependent).
      // Never roots or sampling: 2026-07-28 deprecates them (SEP-2577).
      // With target.apps, the MCP Apps extension too: a server MAY register different tools,
      // or other variants of them, for a host that renders apps (ext-apps, "Servers SHOULD
      // check client capabilities before registering UI-enabled tools"), so the baseline
      // is listed as such a host, as for elicitation.
      ...(target.elicitation || target.apps
        ? {
            capabilities: {
              ...(target.elicitation ? { elicitation: { form: {}, url: {} } } : {}),
              ...(target.apps ? { extensions: { [APPS_EXTENSION]: { mimeTypes: [APPS_MIME_TYPE] } } } : {}),
            },
          }
        : {}),
    },
  );
  // A 2025 server asks with an elicitation/create request; 2026-07-28 ones embed it
  // in an input_required result, which session answers itself (mrtr.ts). Same answer.
  const elicitation = target.elicitation;
  if (elicitation) client.setRequestHandler('elicitation/create', async () => ({ action: elicitation }));
  let transport: Transport;
  let stderrText = '';
  let oauth = false;
  const trace = new Trace();
  let stdioStderr: Stream | null = null;

  if (target.kind === 'stdio') {
    const stdio = new StdioClientTransport({
      command: target.command,
      args: target.args,
      env: { ...getDefaultEnvironment(), ...proxyEnvironment(), ...target.env },
      cwd: target.cwd,
      stderr: 'pipe',
    });
    stdio.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      stderrText = (stderrText + text).slice(-4000);
      trace.stderr(text);
    });
    stdioStderr = stdio.stderr;
    watchProcess(stdio, trace);
    transport = stdio;
  } else {
    // A stored OAuth login (toolmenu auth login) is used unless the request brings
    // its own Authorization header, or --no-auth.
    const ownAuth = Object.keys(target.headers ?? {}).some((h) => h.toLowerCase() === 'authorization');
    oauth = !target.noAuth && !ownAuth && hasLogin(target.url);
    transport = new StreamableHTTPClientTransport(new URL(target.url), {
      requestInit: { headers: target.headers ?? {} },
      fetch: tracedFetch(trace),
      ...(oauth ? { authProvider: new StoredOAuthProvider(target.url) } : {}),
    });
  }
  const context = { target, timeoutMs: options.timeoutMs, oauth, ...(target.protocol && target.protocol !== 'auto' ? { protocol: target.protocol } : {}) };

  try {
    // A URL that answered as a 2025 server earlier in this run isn't probed again:
    // each server/discover gets a 400 there, one line in its log per connection.
    const prior = target.kind === 'http' && (!target.protocol || target.protocol === 'auto') && LEGACY_URLS.has(target.url) ? { prior: { kind: 'legacy' as const } } : {};
    await client.connect(transport, { timeout: options.timeoutMs, ...prior });
  } catch (error) {
    // What failed is fixed now: the exit that follows toolmenu's own SIGTERM isn't the server's doing.
    trace.failedAt = Date.now();
    // A server that never answered is stopped now, not after close()'s grace period for a clean exit.
    if (trace.process && !trace.exit) {
      trace.stopped = true;
      trace.process.kill('SIGTERM');
    }
    // Read stderr to its end: the last lines usually say why the server exited. A
    // process that has exited closes its end of the pipe, so wait for all of it (a
    // loaded CI runner took over a second for 300 lines, and the reason is last);
    // one toolmenu just stopped gets a moment to exit first.
    if (target.kind === 'stdio') {
      if (!trace.exit) await exited(trace, 1000);
      await stderrEnded(stdioStderr, trace.exit ? STDERR_AFTER_EXIT_MS : 1000);
    }
    await endSession(client, transport);
    // A 401 or 403 to server/discover alone isn't the server's last word: Dreamwork
    // 1.10.0 answers it with a 401 while its 2025 handshake serves a guest menu. With
    // the handshake left to toolmenu, and no stored login (a refused one is reported as
    // such), try the 2025 one before calling it a login wall. A server that wants
    // credentials refuses that too; one that fails it any other way (a 2026-only
    // server) is reported with the first refusal, which is the one that explains it.
    const discover = trace.http.get('server/discover')?.status;
    if (
      target.kind === 'http' &&
      !oauth &&
      (!target.protocol || target.protocol === 'auto') &&
      (discover === 401 || discover === 403) &&
      !trace.sent.some((s) => s.method === 'initialize')
    ) {
      const refused = explain(error, trace, context);
      try {
        const fallback = await connect({ ...target, protocol: 'legacy' }, options);
        fallback.discoverRefused = discover;
        return fallback;
      } catch (retry) {
        const status = (retry as { status?: unknown }).status;
        throw status === 401 || status === 403 ? retry : refused;
      }
    }
    throw explain(error, trace, context);
  }
  const wire = new WireLog();
  wire.tap(transport);
  // Set by close(), stdio only: whether the server exited when its stdin closed.
  let stdinClose: StdinClose | undefined;

  const protocolVersion = client.getNegotiatedProtocolVersion();
  // Only a negotiated 2025: a connection held to 2025 (snapshot's era probe) says nothing
  // about what the server negotiates.
  if (target.kind === 'http' && (!target.protocol || target.protocol === 'auto') && eraOf(protocolVersion) === 'legacy') LEGACY_URLS.add(target.url);
  // The SDK waits for server/discover as long as the connect timeout (60 s by default).
  const discoverWait =
    target.kind === 'stdio' && (!target.protocol || target.protocol === 'auto') && eraOf(protocolVersion) === 'legacy' && trace.sessionStartedAt !== undefined
      ? { ms: trace.sessionStartedAt - trace.startedAt, timeoutMs: options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MSEC }
      : undefined;
  const server: { name?: string; version?: string } = client.getServerVersion() ?? {};
  return {
    client,
    wire,
    protocolVersion,
    era: eraOf(protocolVersion),
    server: { name: server.name, version: server.version },
    capabilities: (client.getServerCapabilities() ?? {}) as Record<string, unknown>,
    instructions: client.getInstructions(),
    ...(discoverWait ? { discoverWait } : {}),
    usedAuth:
      target.kind === 'http' &&
      (oauth || Object.keys(target.headers ?? {}).some(isCredentialHeader)),
    stderr: () => stderrText,
    close: async () => {
      // stdio: how the server took the close. The SDK client (2.4) ends its stdin, waits up to
      // 2 s for it to exit, then sends SIGTERM (spec/stdin-exit). Only a process still running.
      const startedClose = Date.now();
      const running = target.kind === 'stdio' && trace.process !== undefined && !trace.exit;
      await endSession(client, transport);
      if (!running) return;
      if (trace.exit && trace.exit.at !== undefined && (trace.signalledAt === undefined || trace.exit.at < trace.signalledAt)) stdinClose = { exited: true, ms: trace.exit.at - startedClose };
      else if (trace.signalledAt !== undefined) stdinClose = { exited: false, waitedMs: trace.signalledAt - startedClose };
    },
    stdinClose: () => stdinClose,
    explain: (error, stage) => explain(error, trace, { ...context, stage }),
    stderrSettled: async () => {
      if (target.kind !== 'stdio') return;
      // A server still running gets a moment to exit; one that exited is read to the end of its stderr.
      if (!trace.exit) await exited(trace, 200);
      if (trace.exit) await stderrEnded(stdioStderr, STDERR_AFTER_EXIT_MS);
    },
  };
}

/**
 * HTTP servers that answered with the 2025 handshake in this process. Kept for the
 * run only: a server upgraded between runs is probed afresh next time.
 */
const LEGACY_URLS = new Set<string>();

/** How long to wait for an exited server's stderr to end: its pipe is closing, so this is only a ceiling for a stuck one. */
const STDERR_AFTER_EXIT_MS = 10_000;

/** Resolves when the traced process has exited, or after `maxMs`. */
function exited(trace: Trace, maxMs: number): Promise<void> {
  const child = trace.process;
  if (!child || trace.exit) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, maxMs);
    child.once('exit', () => {
      clearTimeout(timer);
      // The exit listener that records trace.exit runs first: it was added at spawn.
      resolve();
    });
  });
}

/** Resolves when `stream` has ended, or after `maxMs`. */
function stderrEnded(stream: Stream | null, maxMs: number): Promise<void> {
  if (!stream || maxMs <= 0 || (stream as { readableEnded?: boolean }).readableEnded) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, maxMs);
    stream.once('end', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * Watch the stdio process toolmenu keeps (not the throwaway one the SDK starts
 * for the server/discover probe): when it started, what it was asked, what it
 * answered, its exit, and stdout lines that aren't JSON-RPC. The hooks go on this
 * instance only: the SDK clones the transport's class for the probe.
 */
function watchProcess(stdio: StdioClientTransport, trace: Trace): void {
  const start = stdio.start.bind(stdio);
  stdio.start = async () => {
    trace.sessionStartedAt = Date.now();
    const onmessage = (stdio as Transport).onmessage;
    const ids = new Map<string | number, string>();
    const t: Transport = stdio;
    t.onmessage = (message, extra) => {
      if (!('method' in message) && 'id' in message && message.id !== undefined) {
        const method = ids.get(message.id);
        if (method) trace.answered.add(method);
      }
      onmessage?.(message, extra);
    };
    const send = t.send.bind(stdio);
    t.send = (message, options) => {
      if ('method' in message && 'id' in message && message.id !== undefined) {
        ids.set(message.id, message.method);
        trace.send(message.method);
      }
      return send(message, options);
    };
    await start();
    const child = (stdio as unknown as { _process?: ChildProcess })._process;
    if (child) {
      trace.process = child;
      child.once('exit', (code, signal) => (trace.exit = { code, signal, afterStop: trace.stopped, at: Date.now() }));
      // When it was first signalled while still running (spec/stdin-exit). The SDK's close
      // signals any process whose exitCode is null, which includes one that already ended by
      // a signal of its own on stdin's EOF: that one exited, and isn't counted.
      const kill = child.kill.bind(child);
      child.kill = (signal?: NodeJS.Signals | number) => {
        if (child.exitCode === null && child.signalCode === null) trace.signalledAt ??= Date.now();
        return kill(signal);
      };
      child.stdout?.on('data', (chunk: Buffer) => trace.stdout(chunk.toString()));
    }
  };
}

/**
 * Where a redirect response points, when it leaves the request's origin as the MCP
 * SDK (2.3 and later) judges it: same scheme and host:port, or http to https on the
 * same host with default ports, is within. Anything else the SDK leaves to it.
 */
export function crossOriginRedirect(input: string | URL | Request, response: Response): { from: string; to: string } | undefined {
  if (![301, 302, 303, 307, 308].includes(response.status)) return undefined;
  const location = response.headers.get('location');
  if (!location) return undefined;
  let from: URL;
  let to: URL;
  try {
    from = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    to = new URL(location, from);
  } catch {
    return undefined;
  }
  const within = (from.protocol === to.protocol && from.host === to.host) || (from.protocol === 'http:' && to.protocol === 'https:' && from.hostname === to.hostname && !from.port && !to.port);
  return within ? undefined : { from: from.href, to: to.href };
}

/** fetch, noting each JSON-RPC request's method and the answer's status, content type and final URL. */
function tracedFetch(trace: Trace): typeof fetch {
  return async (input, init) => {
    let method: string | undefined;
    if (typeof init?.body === 'string') {
      try {
        const body = JSON.parse(init.body) as { method?: unknown; id?: unknown };
        if (typeof body.method === 'string' && body.id !== undefined) method = body.method;
      } catch {
        // Not JSON: not a request to trace.
      }
    }
    if (method) trace.send(method);
    const response = await fetch(input, init);
    // A redirect the SDK won't follow because it leaves the origin (2.3 and later). Its
    // own error names the target; this one also says which clients fail the same way,
    // and what to run next. explain() returns it as it is.
    const to = crossOriginRedirect(input, response);
    if (to) {
      trace.redirect ??= { ...to, status: response.status };
      throw redirectError(trace.redirect);
    }
    if (method) {
      trace.http.set(method, { status: response.status, statusText: response.statusText, contentType: response.headers.get('content-type') ?? '', url: response.url });
    }
    return response;
  };
}

export interface ToolList {
  tools: Record<string, unknown>[];
  /** Every page's raw result, for schema validation. */
  pages: Record<string, unknown>[];
  listMeta: { ttlMs?: number; cacheScope?: string };
  /** Set when the SDK client rejected the result (toolmenu still reads it off the wire). */
  clientError?: string;
}

/**
 * The proxy and CA settings of this process, for a stdio server: the SDK passes a
 * minimal environment (PATH, HOME…), so a server that calls an API at startup (Stripe,
 * Supabase) couldn't get out behind a proxy and failed with nothing to say why. Node's
 * fetch reads HTTPS_PROXY only with NODE_USE_ENV_PROXY=1, so that's set too when a proxy
 * is. --env overrides each.
 */
export function proxyEnvironment(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const proxied = ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy'].some((k) => env[k]);
  const names = [
    ...(proxied ? ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy', 'NO_PROXY', 'no_proxy'] : []),
    // Certificates a proxy that inspects TLS needs trusted, by Node, Python and curl.
    'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE', 'SSL_CERT_DIR', 'REQUESTS_CA_BUNDLE', 'CURL_CA_BUNDLE',
  ];
  const out: Record<string, string> = {};
  for (const k of names) if (env[k]) out[k] = env[k]!;
  if (proxied) out.NODE_USE_ENV_PROXY = env.NODE_USE_ENV_PROXY || '1';
  return out;
}

/** One full `tools/list`, bypassing the SDK's cache, read from the wire rather than the SDK's parsed copy. */
export async function listTools(connection: Connection, options: ConnectOptions = {}): Promise<ToolList> {
  const mark = connection.wire.responses.length;
  let clientError: string | undefined;
  let caught: unknown;
  try {
    await quietExclusions(() => connection.client.listTools(undefined, { cacheMode: 'bypass', timeout: options.timeoutMs }));
  } catch (error) {
    caught = error;
    clientError = error instanceof Error ? error.message : String(error);
  }
  const responses = connection.wire.since(mark, 'tools/list');
  const pages = responses.flatMap((r) => (r.result ? [r.result] : []));
  if (clientError && pages.length === 0) {
    // Let stderr arrive first, as for connect: the reason is usually its last lines.
    await connection.stderrSettled?.();
    throw connection.explain?.(caught, 'tools/list') ?? new Error(clientError);
  }
  const first = pages[0] ?? {};
  return {
    tools: pages.flatMap((p) => (Array.isArray(p.tools) ? (p.tools as Record<string, unknown>[]) : [])),
    pages,
    listMeta: {
      ...(typeof first.ttlMs === 'number' ? { ttlMs: first.ttlMs } : {}),
      ...(typeof first.cacheScope === 'string' ? { cacheScope: first.cacheScope } : {}),
    },
    ...(clientError ? { clientError } : {}),
  };
}
