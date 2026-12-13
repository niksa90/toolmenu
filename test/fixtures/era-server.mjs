// A hand-rolled server that speaks 2026-07-28, 2025-11-25 or both, for the era probes
// (test/era.test.mjs). Over stdio by default; start() serves it over HTTP.
// ERA (or start({ era })) picks the case:
//   dual: both protocols, the same menu (the good case)
//   differ: both, but get_note's description differs on 2025, list_notes differs only by
//     a root $schema (must stay quiet), and trigger_event is listed on 2026 only
//   unstable: like differ, but the 2025 menu changes between two lists (no era finding)
//   modern-only: initialize refused with -32022 and data.supported
//   modern-only-bare: initialize refused with -32022, no versions named
//   version-32602: a request in an unsupported version gets -32602
//   version-bare: -32022 without data.supported
//   version-text: (HTTP) a 400 with a plain-text body naming the supported versions
//   version-200: (HTTP) -32022 with data.supported, but HTTP 200
//   unknown-200: an unknown method answered with a result (HTTP 200)
//   unknown-status: (HTTP) an unknown method answered -32601, but with HTTP 200
//   modern-only-echo: initialize refused with -32022 whose message names only the version asked for
//   init-503, init-401: (HTTP) initialize answered 503 or 401, with a JSON-RPC error body
//   pid: both protocols, get_note's description names the process (stdio) or a counter
//   main-unstable: both, the 2026-07-28 menu changes between lists, the 2025 one differs
//   probes-503: (HTTP) the version and method probes get 503
//   version-silent: (stdio) the 1900-01-01 request and the unknown method get no answer
//   version-nullid: the 1900-01-01 request gets -32600 with a null id
//   init-500-version: (HTTP) initialize answered 500 with -32022 and data.supported
//   discover-nullid: 2025 only; server/discover answered with a null-id error
//   legacy: 2025 only; server/discover answered -32601 at once
//   silent: 2025 only; server/discover never answered
import { createInterface } from 'node:readline';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const MODERN = '2026-07-28';
const LEGACY = '2025-11-25';
const META = 'io.modelcontextprotocol/protocolVersion';
const obj = (properties = {}) => ({ type: 'object', properties, required: Object.keys(properties) });
const ro = { readOnlyHint: true };
const DIALECT = 'https://json-schema.org/draft/2020-12/schema';

function tools(era, era_, listCount) {
  const modern = era_ === 'modern';
  const varied = ['differ', 'unstable', 'main-unstable'].includes(era);
  const note = era === 'pid'
    ? `Get one note by note_id. Served by ${process.pid}-${modern ? 'a' : 'b'}.`
    : era === 'main-unstable' && modern
    ? `Get one note by note_id. List ${listCount}.`
    : varied && !modern
    ? `Get one note by note_id (2025).${era === 'unstable' ? ` List ${listCount}.` : ''}`
    : 'Get one note by note_id.';
  return [
    { name: 'list_notes', description: 'List notes. Returns note_id for each.', inputSchema: varied && modern ? { $schema: DIALECT, ...obj() } : obj(), annotations: ro },
    { name: 'get_note', description: note, inputSchema: obj({ note_id: { type: 'string' } }), annotations: ro },
    ...(varied && modern ? [{ name: 'trigger_event', description: 'Emit a test event.', inputSchema: obj(), annotations: ro }] : []),
  ];
}

const modernOnly = (era) => era === 'modern-only' || era === 'modern-only-bare' || era === 'modern-only-echo';
const speaksModern = (era) => !['legacy', 'silent', 'discover-nullid'].includes(era);

/**
 * One message in, the answer out (undefined: none). `http` gets the status too.
 * state: { lists } per server.
 */
function handle(era, msg, state, header) {
  const id = msg.id;
  if (id === undefined) return undefined;
  const error = (code, message, data, status = 400) => ({ status, body: { jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } } });
  const result = (r, status = 200) => ({ status, body: { jsonrpc: '2.0', id, result: r } });
  const version = msg.params?._meta?.[META];
  if (msg.method === 'initialize') {
    if (era === 'modern-only-echo') return error(-32022, `Unsupported protocol version: ${msg.params?.protocolVersion}`);
    if (era === 'init-500-version') return error(-32022, 'Unsupported protocol version', { supported: [MODERN], requested: msg.params?.protocolVersion }, 500);
    if (era === 'init-503') return error(-32603, 'Service temporarily unavailable', undefined, 503);
    if (era === 'init-401') return error(-32001, 'Unauthorized', undefined, 401);
    if (modernOnly(era)) return era === 'modern-only' ? error(-32022, `Unsupported protocol version: ${msg.params?.protocolVersion}`, { supported: [MODERN], requested: msg.params?.protocolVersion }) : error(-32022, 'This server needs a newer client.');
    return result({ protocolVersion: LEGACY, capabilities: { tools: {} }, serverInfo: { name: 'era-fixture', version: '1.0.0' } });
  }
  if (version !== undefined && speaksModern(era)) {
    if (header !== undefined && header !== version) return error(-32020, 'Header mismatch');
    if (era === 'probes-503' && (version !== MODERN || msg.method === 'toolmenu/probe-unknown')) return error(-32603, 'Unavailable', undefined, 503);
    if (era === 'version-silent' && (version !== MODERN || msg.method === 'toolmenu/probe-unknown')) return undefined;
    if (version !== MODERN) {
      if (era === 'version-nullid') return { status: 400, body: { jsonrpc: '2.0', id: null, error: { code: -32600, message: `Unsupported version ${version}` } } };
      if (era === 'version-32602') return error(-32602, 'Invalid params: protocol version');
      if (era === 'version-bare') return error(-32022, `Unsupported protocol version: ${version}`);
      return error(-32022, `Unsupported protocol version: ${version}`, { supported: [MODERN], requested: version }, era === 'version-200' ? 200 : 400);
    }
    if (msg.method === 'server/discover') return result({ supportedVersions: [MODERN], capabilities: { tools: {} }, resultType: 'complete', ttlMs: 0, cacheScope: 'private', _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'era-fixture', version: '1.0.0' } } });
    if (msg.method === 'tools/list') return result({ tools: tools(era, 'modern', ++state.lists), resultType: 'complete', ttlMs: 0, cacheScope: 'private' });
    if (era === 'unknown-200') return result({});
    return error(-32601, 'Method not found', undefined, era === 'unknown-status' ? 200 : 404);
  }
  if (msg.method === 'server/discover') {
    if (era === 'discover-nullid') return { status: 400, body: { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } } };
    return era === 'silent' ? undefined : error(-32601, 'Method not found', undefined, 404);
  }
  if (msg.method === 'tools/list') return result({ tools: tools(era, 'legacy', ++state.lists) });
  if (msg.method === 'ping') return result({});
  return error(-32601, 'Method not found', undefined, 404);
}

// requests: each POST's method, the version its _meta names, and its MCP-Protocol-Version header.
export async function start({ era = 'dual' } = {}) {
  const state = { lists: 0 };
  const requests = [];
  const server = createServer(async (req, res) => {
    if (req.method !== 'POST') return void res.writeHead(405).end();
    const chunks = [];
    for await (const c of req) chunks.push(c);
    let msg;
    try {
      msg = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      return void res.writeHead(400).end();
    }
    requests.push({ method: msg.method, version: msg.params?._meta?.[META] ?? msg.params?.protocolVersion, header: req.headers['mcp-protocol-version']?.toString(), methodHeader: req.headers['mcp-method']?.toString() });
    if (era === 'version-text' && msg.params?._meta?.[META] === '1900-01-01') return void res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' }).end('Bad Request: Unsupported protocol version (supported versions: 2026-07-28,2025-11-25)\n');
    const answer = handle(era, msg, state, req.headers['mcp-protocol-version']?.toString());
    if (!answer) return void res.writeHead(202).end();
    res.writeHead(answer.status, { 'content-type': 'application/json' }).end(JSON.stringify(answer.body));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/mcp`, requests, close: () => new Promise((r) => server.close(r)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const era = process.env.ERA ?? 'dual';
  const state = { lists: 0 };
  createInterface({ input: process.stdin }).on('line', (line) => {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    const answer = handle(era, msg, state);
    if (answer) process.stdout.write(JSON.stringify(answer.body) + '\n');
  });
}
