/*
 * Requests the SDK client won't send as they are: a protocol version it doesn't speak,
 * a method no schema knows, server/discover on its own. Used by snapshot's protocol
 * probes (era.ts). Each answer is read as it came: the HTTP status, the JSON-RPC
 * message with the request's id, or why there was none.
 */
import type { JSONRPCMessage } from '@modelcontextprotocol/client';
import type { ChildProcess } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/client/stdio';
import { hasLogin, StoredOAuthProvider } from './auth.js';
import { MODERN_VERSION, proxyEnvironment, type Target } from './connect.js';
import { VERSION } from './version.js';

/** A JSON-RPC error as the server sent it. */
export interface RawError {
  code: unknown;
  message?: unknown;
  data?: unknown;
}

/** What came back for one raw request. */
export interface RawAnswer {
  /** HTTP: the response status. */
  status?: number;
  /** HTTP: the response headers that matter here (content-type, location). */
  headers?: Record<string, string>;
  /** The JSON-RPC response with the request's id: its result or its error. */
  result?: unknown;
  error?: RawError;
  /** No JSON-RPC response with that id, and why: 'timeout', 'closed', 'redirect', 'body' (none, or not JSON-RPC), or a network error's words. */
  none?: string;
}

/** The `_meta` a 2026-07-28 request carries: its version, the client, its capabilities. */
export function modernMeta(version: string = MODERN_VERSION): Record<string, unknown> {
  return {
    'io.modelcontextprotocol/protocolVersion': version,
    'io.modelcontextprotocol/clientInfo': { name: 'toolmenu', version: VERSION },
    'io.modelcontextprotocol/clientCapabilities': {},
  };
}

/** A request with `_meta` for `version` merged into its params. */
export function modernRequest(id: string | number, method: string, version: string = MODERN_VERSION, params: Record<string, unknown> = {}): { jsonrpc: '2.0'; id: string | number; method: string; params: Record<string, unknown> } {
  return { jsonrpc: '2.0', id, method, params: { ...params, _meta: { ...modernMeta(version), ...((params._meta as Record<string, unknown> | undefined) ?? {}) } } };
}

/** The most of a response body read: a JSON-RPC answer to these probes is small. */
const MAX_BODY = 1_000_000;

/**
 * One JSON-RPC request over HTTP, with the target's --header values and, as connect()
 * does, a stored login's token unless the request brings its own Authorization or
 * --no-auth. Redirects aren't followed (a credential never leaves the URL given).
 * `protocolVersion` goes in the MCP-Protocol-Version header; the body says its own.
 */
export async function rawHttp(
  target: Extract<Target, { kind: 'http' }>,
  message: { id: string | number; method: string; [key: string]: unknown },
  options: { protocolVersion?: string; timeoutMs: number },
): Promise<RawAnswer> {
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  // The user's headers, as connect() passes them, but not over what the probe is about:
  // its protocol version and method stay what the body says.
  const own = new Set(['content-type', 'accept', 'mcp-protocol-version', 'mcp-method']);
  for (const [k, v] of Object.entries(target.headers ?? {})) {
    const lower = k.toLowerCase();
    if (lower === 'mcp-protocol-version' || lower === 'mcp-method') continue;
    if (own.has(lower)) delete headers[lower];
    headers[k] = v;
  }
  if (options.protocolVersion) headers['mcp-protocol-version'] = options.protocolVersion;
  headers['mcp-method'] = message.method;
  const ownAuth = Object.keys(target.headers ?? {}).some((h) => h.toLowerCase() === 'authorization');
  if (!target.noAuth && !ownAuth && hasLogin(target.url)) {
    const tokens = await new StoredOAuthProvider(target.url).tokens().catch(() => undefined);
    // A bearer token only: a DPoP-bound one needs a proof per request, which this doesn't make.
    if (tokens?.access_token && (!tokens.token_type || /^bearer$/i.test(tokens.token_type))) headers.Authorization = `Bearer ${tokens.access_token}`;
  }
  const signal = AbortSignal.timeout(options.timeoutMs);
  let response: Response;
  try {
    response = await fetch(target.url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', ...message }), redirect: 'manual', signal });
  } catch (error) {
    return { none: signal.aborted ? 'timeout' : networkWords(error) };
  }
  const status = response.status;
  const kept: Record<string, string> = {};
  for (const h of ['content-type', 'location']) {
    const v = response.headers.get(h);
    if (v !== null) kept[h] = v;
  }
  const base = { status, headers: kept };
  if (status >= 300 && status < 400) {
    await response.body?.cancel().catch(() => {});
    return { ...base, none: 'redirect' };
  }
  // An event stream can stay open after the answer: stop reading once it's there.
  const type = kept['content-type'] ?? '';
  let text: string;
  try {
    text = await cappedText(response, MAX_BODY, /text\/event-stream/i.test(type) ? (sofar) => findAnswer(sofar, type, message.id) !== undefined : undefined);
  } catch {
    return { ...base, none: signal.aborted ? 'timeout' : 'body' };
  }
  const answer = findAnswer(text, type, message.id);
  return answer ? { ...base, ...answer } : { ...base, none: signal.aborted ? 'timeout' : 'body' };
}

/** The body, at most `max` bytes of it (the rest isn't read), or up to where `enough` says so. */
async function cappedText(response: Response, max: number, enough?: (sofar: string) => boolean): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
      if (size >= max) break;
      if (enough?.(Buffer.concat(chunks).toString('utf8'))) break;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return Buffer.concat(chunks).subarray(0, max).toString('utf8');
}

/**
 * The JSON-RPC response with this id in a body: a JSON object (or a batch array), or
 * an event stream's `data:` lines. Undefined when there's none.
 */
export function findAnswer(text: string, contentType: string, id: string | number): Pick<RawAnswer, 'result' | 'error'> | undefined {
  const candidates: unknown[] = [];
  const parse = (s: string) => {
    try {
      const v = JSON.parse(s);
      if (Array.isArray(v)) candidates.push(...v);
      else candidates.push(v);
    } catch {
      // Not JSON: not an answer.
    }
  };
  if (/text\/event-stream/i.test(contentType)) {
    // Each event's data lines, joined by newlines (the SSE format).
    for (const event of text.split(/\r?\n\r?\n/)) {
      const data = event.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).replace(/^ /, ''));
      if (data.length) parse(data.join('\n'));
    }
  } else parse(text);
  return pick(candidates, id);
}

function pick(candidates: unknown[], id: string | number): Pick<RawAnswer, 'result' | 'error'> | undefined {
  const messages = candidates.filter((c): c is Record<string, unknown> => typeof c === 'object' && c !== null && !('method' in c));
  const answer = (m: Record<string, unknown>) =>
    'error' in m && typeof m.error === 'object' && m.error !== null ? { error: m.error as RawError } : 'result' in m ? { result: m.result } : undefined;
  for (const m of messages) if (m.id === id && answer(m)) return answer(m);
  // An error with a null id (JSON-RPC's answer to a request whose id the server couldn't
  // read), or with none at all, which some servers send for the same thing.
  for (const m of messages) if ((m.id === null || !('id' in m)) && 'error' in m && answer(m)) return answer(m);
  return undefined;
}

function networkWords(error: unknown): string {
  const e = error as { message?: string; cause?: { code?: string; message?: string } };
  return e.cause?.code ?? e.cause?.message ?? e.message ?? String(error);
}

/**
 * A short-lived server process for raw requests (stdio), started as connect() starts
 * one: the same command, arguments, working directory and environment. Messages are
 * sent as they are; answers are matched by id.
 */
export class RawProcess {
  private readonly transport: StdioClientTransport;
  private readonly waiting = new Map<string | number, (answer: RawAnswer) => void>();
  private closed = false;
  /** A request here went unanswered for its whole timeout: an error with no id may be that one's, late. */
  private lost = false;
  /** Errors with a null id, or none, that couldn't be put down to one request. */
  unattributed = 0;

  private constructor(target: Extract<Target, { kind: 'stdio' }>) {
    this.transport = new StdioClientTransport({
      command: target.command,
      args: target.args,
      env: { ...getDefaultEnvironment(), ...proxyEnvironment(), ...target.env },
      cwd: target.cwd,
      stderr: 'ignore',
    });
    this.transport.onmessage = (message: JSONRPCMessage) => {
      const m = message as Record<string, unknown>;
      if ('method' in m || m.id === undefined || m.id === null) return;
      const settle = this.waiting.get(m.id as string | number);
      if (!settle) return;
      this.waiting.delete(m.id as string | number);
      settle('error' in m ? { error: m.error as RawError } : { result: m.result });
    };
    this.transport.onclose = () => {
      this.closed = true;
      for (const settle of this.waiting.values()) settle({ none: 'closed' });
      this.waiting.clear();
    };
    // A line that isn't JSON-RPC is the server's business; an answer is what's waited for.
    this.transport.onerror = () => {};
  }

  static async start(target: Extract<Target, { kind: 'stdio' }>): Promise<RawProcess> {
    const p = new RawProcess(target);
    await p.transport.start();
    // The SDK transport drops a response whose id is null (or missing) before onmessage:
    // read those off stdout here. Only errors: a result is never for a null id.
    const stdout = (p.transport as unknown as { _process?: ChildProcess })._process?.stdout;
    let partial = '';
    // A decoder of our own: setEncoding would hand the SDK's reader strings too.
    const decoder = new StringDecoder('utf8');
    stdout?.on('data', (chunk: Buffer) => {
      const lines = (partial + decoder.write(chunk)).split('\n');
      partial = (lines.pop() ?? '').slice(-MAX_BODY);
      for (const line of lines) {
        let m: Record<string, unknown>;
        try {
          m = JSON.parse(line) as Record<string, unknown>;
        } catch {
          continue;
        }
        if (typeof m !== 'object' || m === null || 'method' in m || !('error' in m) || (m.id !== null && m.id !== undefined)) continue;
        // Whose answer it is can only be told when one request is waiting and none has
        // been given up on (a late answer to that one would land on the next).
        if (p.waiting.size !== 1 || p.lost) {
          p.unattributed++;
          continue;
        }
        const [[id, settle]] = [...p.waiting];
        p.waiting.delete(id);
        settle({ error: m.error as RawError });
      }
    });
    return p;
  }

  /** Send one message; for a request, resolve with its answer, or `none` after `timeoutMs` or when the process ends. */
  request(message: { id: string | number; method: string; [key: string]: unknown }, timeoutMs: number): Promise<RawAnswer> {
    if (this.closed) return Promise.resolve({ none: 'closed' });
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.waiting.delete(message.id);
        this.lost = true;
        resolve({ none: 'timeout' });
      }, timeoutMs);
      this.waiting.set(message.id, (answer) => {
        clearTimeout(timer);
        resolve(answer);
      });
      this.transport.send({ jsonrpc: '2.0', ...message } as JSONRPCMessage).catch(() => {
        clearTimeout(timer);
        this.waiting.delete(message.id);
        resolve({ none: 'closed' });
      });
    });
  }

  /** Stop the process (stdin closed, then signals, as the SDK does). */
  async close(): Promise<void> {
    await this.transport.close().catch(() => {});
  }
}

/** rawStdio: one message to a fresh process, the answer, and the process stopped. */
export async function rawStdio(target: Extract<Target, { kind: 'stdio' }>, message: { id: string | number; method: string; [key: string]: unknown }, timeoutMs: number): Promise<RawAnswer> {
  let p: RawProcess;
  try {
    p = await RawProcess.start(target);
  } catch (error) {
    return { none: networkWords(error) };
  }
  try {
    return await p.request(message, timeoutMs);
  } finally {
    await p.close();
  }
}
