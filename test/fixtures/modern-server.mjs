// A hand-rolled 2026-07-28 stdio server for phase 3's spec checks (plan 0.31 §4), so tests
// control every byte. CASE picks the misbehaviour; each switch is listed with its check.
//   clean: two tools on one page, two resources on one page (quiet)
//   pages-scope: tools/list in two pages, "private" then "public" (spec/cache-scope-pages)
//   pages-same: tools/list in two pages, both "private" (quiet)
//   resources-scope: resources/list in two pages, "public" then "private"
//   codes: prompts/list answers -32050 (undefined in the spec's range), resources/read of
//     note://1 answers -32002, a get_note call answers -32042 (spec/error-code)
//   events-declared: declares io.modelcontextprotocol/events; a get_note call answers its -32023 (quiet)
//   events-undeclared: the same -32023 without declaring Events
//   header-base64: (HTTP) find_notes's title carries x-mcp-header: Title; the server refuses a
//     call without the header, as it must, but compares it undecoded, so a Base64-wrapped
//     value gets -32020 (session/header-mismatch)
//   header-ok: (HTTP) the same tool, decoded as the spec says (quiet)
//   caps-honest: delete_note is listed only to a request that declares elicitation (quiet)
//   caps-remember: the same, but once a request declared elicitation, every later request on
//     the process gets delete_note too (spec/capability-inferred)
//   pages-invalid: resources/list in two pages, the first with a resource lacking uri (the
//     SDK client rejects that page; both are still read)
//   pages-repeat: resources/list gives the same cursor and item on every page: the SDK client
//     reads that as the end, after one item
//   pages-echo: resources/list's second page echoes its own cursor, with a new resource
//   pages-iterator: one cursor for every page, four pages that move on, then the last repeated
//   pages-cycle: cursors a and b lead to each other, every page new (the SDK client fails it)
//   pages-empty-cursor: the first page's nextCursor is "", which leads to a second page
//   pages-error-mid: resources/list in two pages, the second answered with an error
//   pages-64, pages-65: resources/list in that many one-item pages, then the end
//   header-invalid: (HTTP) find_notes's x-mcp-header sits on a number parameter, which the SDK
//     client finds invalid, so it sends no header; the server refuses the call for the missing one
//   legacy-32020: (HTTP) a 2025 server that answers find_notes with -32020, a code of its own
//   stay: (stdio) keeps a timer running and ignores stdin closing (spec/stdin-exit)
//   legacy-stay: (stdio) the same on a 2025 server, which the rule leaves alone
//   exit-signal: (stdio) ends itself with SIGTERM when stdin closes: it exited (quiet), though
//     the SDK client's close still signals a process whose exitCode is null
//   no-result-type: tools/list answers without resultType, which 2026-07-28 requires and the
//     SDK client checks on that revision: it rejects the list (spec/schema)
//   no-input-schema: tools/list with resultType, but a tool without inputSchema, which every
//     revision requires: the SDK client rejects it on either handshake (spec/schema)
//   dual-no-result-type: the same on 2026-07-28, while a 2025 client gets a clean menu over
//     initialize (spec/schema says the 2025 handshake served it)
//   codes-uri: a get_note call and resources/read of note://1 answer -32002 with data.uri,
//     which the SDK client reads as -32602 (ResourceNotFoundError): spec/error-code reads the wire
// start({ kase }) serves it over Streamable HTTP, one JSON answer per POST.
import { createInterface } from 'node:readline';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const MODERN = '2026-07-28';
const obj = (properties = {}) => ({ type: 'object', properties, required: Object.keys(properties) });
const ro = { readOnlyHint: true };
const TOOLS = [
  { name: 'list_notes', description: 'List notes. Returns note_id for each.', inputSchema: obj(), annotations: ro },
  { name: 'get_note', description: 'Get one note by note_id.', inputSchema: obj({ note_id: { type: 'string' } }), annotations: ro },
];
const FIND_NOTES = { name: 'find_notes', description: 'Find notes by title.', inputSchema: obj({ title: { type: 'string', 'x-mcp-header': 'Title' } }), annotations: ro };
const RESOURCES = [
  { uri: 'note://1', name: 'first note', mimeType: 'text/plain' },
  { uri: 'note://2', name: 'second note', mimeType: 'text/plain' },
];

/** Each page's cacheScope for a list served in pages, or undefined for one page. */
const PAGE_SCOPES = {
  'pages-scope': { tools: ['private', 'public'] },
  'pages-same': { tools: ['private', 'private'] },
  'resources-scope': { resources: ['public', 'private'] },
  'pages-invalid': { resources: ['private', 'private'] },
  'pages-error-mid': { resources: ['private', 'private'] },
};

/** One page of `items`: the page at `cursor`, with that page's cacheScope. */
function page(items, scopes, cursor) {
  if (!scopes) return { items, extra: { cacheScope: 'private' } };
  const at = Number(cursor ?? 0);
  const size = Math.ceil(items.length / scopes.length);
  const next = at + 1 < scopes.length ? { nextCursor: String(at + 1) } : {};
  return { items: items.slice(at * size, (at + 1) * size), extra: { cacheScope: scopes[at], ...next } };
}

/** A header value as the spec has the server read it: =?base64?…?= decoded. */
const decoded = (v) => (typeof v === 'string' && v.startsWith('=?base64?') && v.endsWith('?=') ? Buffer.from(v.slice(9, -2), 'base64').toString('utf8') : v);

// pages-iterator: the page the iterator is on; pages-cycle: pages served.
let iterated = 0;
let cycled = 0;
// caps-remember: whether any request on this process declared elicitation.
let sawElicitation = false;
const DELETE_NOTE = { name: 'delete_note', description: 'Delete a note, after the user confirms.', inputSchema: obj({ note_id: { type: 'string' } }), annotations: { destructiveHint: true } };

export function handle(kase, msg, headers = {}) {
  const { id, method } = msg;
  if (id === undefined) return undefined;
  const result = (r) => ({ jsonrpc: '2.0', id, result: { resultType: 'complete', ...r } });
  const error = (code, message, data) => ({ jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } });
  if (kase === 'legacy-32020' || kase === 'legacy-stay') {
    // 2025 only: server/discover is an unknown method, and find_notes fails with -32020.
    const plain = (r) => ({ jsonrpc: '2.0', id, result: r });
    if (method === 'initialize') return plain({ protocolVersion: '2025-11-25', capabilities: { tools: {} }, serverInfo: { name: 'modern-legacy-32020', version: '1.0.0' } });
    if (method === 'tools/list') return plain({ tools: [...TOOLS, FIND_NOTES] });
    if (method === 'tools/call') return error(-32020, 'Quota bucket exhausted');
    return { ...error(-32601, 'Method not found'), status: 404 };
  }
  if (kase === 'dual-no-result-type' && msg.params?._meta?.['io.modelcontextprotocol/protocolVersion'] !== MODERN) {
    // The 2025 handshake: a plain server with the same tools.
    const plain = (r) => ({ jsonrpc: '2.0', id, result: r });
    if (method === 'initialize') return plain({ protocolVersion: '2025-11-25', capabilities: { tools: {} }, serverInfo: { name: 'modern-dual', version: '1.0.0' } });
    if (method === 'tools/list') return plain({ tools: TOOLS });
    return error(-32601, 'Method not found');
  }
  if (method === 'initialize') return error(-32022, 'Unsupported protocol version', { supported: [MODERN] });
  if (msg.params?._meta?.['io.modelcontextprotocol/protocolVersion'] !== MODERN) return error(-32022, 'Unsupported protocol version', { supported: [MODERN] });
  const scopes = PAGE_SCOPES[kase] ?? {};
  if (method === 'server/discover') {
    const capabilities = {
      tools: {},
      resources: {},
      ...(kase === 'codes' ? { prompts: {} } : {}),
      ...(kase === 'events-declared' ? { extensions: { 'io.modelcontextprotocol/events': {} } } : {}),
    };
    return result({ supportedVersions: [MODERN], capabilities, ttlMs: 0, cacheScope: 'private', _meta: { 'io.modelcontextprotocol/serverInfo': { name: `modern-${kase}`, version: '1.0.0' } } });
  }
  if (method === 'tools/list' && kase === 'no-input-schema') return result({ tools: [...TOOLS, { name: 'bare', description: 'A tool with no inputSchema.' }], ttlMs: 0, cacheScope: 'private' });
  if (method === 'tools/list' && (kase === 'no-result-type' || kase === 'dual-no-result-type')) return { jsonrpc: '2.0', id, result: { tools: TOOLS, ttlMs: 0, cacheScope: 'private' } };
  if (method === 'tools/list') {
    const declares = !!msg.params?._meta?.['io.modelcontextprotocol/clientCapabilities']?.elicitation;
    if (declares) sawElicitation = true;
    const confirm = (kase === 'caps-honest' && declares) || (kase === 'caps-remember' && (declares || sawElicitation));
    const find = kase === 'header-invalid' ? { ...FIND_NOTES, inputSchema: obj({ title: { type: 'number', 'x-mcp-header': 'Title' } }) } : FIND_NOTES;
    const p = page([...TOOLS, ...(kase.startsWith('header-') ? [find] : []), ...(confirm ? [DELETE_NOTE] : [])], scopes.tools, msg.params?.cursor);
    return result({ tools: p.items, ttlMs: 0, ...p.extra });
  }
  if (method === 'resources/list') {
    if (kase === 'pages-repeat') return result({ resources: [RESOURCES[0]], ttlMs: 0, cacheScope: 'private', nextCursor: 'again' });
    // The last page echoes its own cursor: its items are new, so they're kept.
    if (kase === 'pages-echo') return result({ resources: [msg.params?.cursor ? RESOURCES[1] : RESOURCES[0]], ttlMs: 0, cacheScope: 'private', nextCursor: 'c1' });
    // Two cursors that lead to each other, each page new: the SDK client walks to its limit and fails.
    if (kase === 'pages-cycle') {
      const at = msg.params?.cursor === 'a' ? 'b' : 'a';
      cycled++;
      return result({ resources: [{ uri: `note://cycle${cycled}`, name: `cycle ${cycled}` }], ttlMs: 0, cacheScope: 'private', nextCursor: at });
    }
    // pages-64, pages-65: that many one-item pages, then the end: the SDK client's limit is 64.
    const many = /^pages-(\d+)$/.exec(kase);
    if (many) {
      const at = Number(msg.params?.cursor ?? 0);
      return result({ resources: [{ uri: `note://p${at}`, name: `page ${at}` }], ttlMs: 0, cacheScope: 'private', ...(at + 1 < Number(many[1]) ? { nextCursor: String(at + 1) } : {}) });
    }
    // "" is a cursor to follow, as the SDK client follows it.
    if (kase === 'pages-empty-cursor') return result({ resources: [msg.params?.cursor === '' ? RESOURCES[1] : RESOURCES[0]], ttlMs: 0, cacheScope: 'private', ...(msg.params?.cursor === '' ? {} : { nextCursor: '' }) });
    // The second page fails.
    if (kase === 'pages-error-mid' && msg.params?.cursor) return error(-32603, 'Backend went away');
    // One cursor for every page, the pages moving on (a stateful iterator), then the last repeated.
    if (kase === 'pages-iterator') {
      iterated = msg.params?.cursor ? Math.min(iterated + 1, 4) : 1;
      return result({ resources: [{ uri: `note://it${iterated}`, name: `item ${iterated}` }], ttlMs: 0, cacheScope: 'private', nextCursor: 'next' });
    }
    const p = page(RESOURCES, scopes.resources, msg.params?.cursor);
    const items = kase === 'pages-invalid' && !msg.params?.cursor ? p.items.map(({ uri, ...rest }) => rest) : p.items;
    return result({ resources: items, ttlMs: 0, ...p.extra });
  }
  if (method === 'prompts/list') return kase === 'codes' ? error(-32050, 'Prompts are offline') : result({ prompts: [], ttlMs: 0, cacheScope: 'private' });
  if (method === 'resources/read') {
    const uri = msg.params?.uri;
    if (kase === 'codes' && uri === 'note://1') return error(-32002, `Resource not found: ${uri}`);
    if (kase === 'codes-uri' && uri === 'note://1') return error(-32002, `Resource not found: ${uri}`, { uri });
    return result({ contents: [{ uri, mimeType: 'text/plain', text: 'a note' }], ttlMs: 0, cacheScope: 'private' });
  }
  if (method === 'resources/templates/list') return result({ resourceTemplates: [], ttlMs: 0, cacheScope: 'private' });
  if (method === 'tools/call' && msg.params?.name === 'find_notes') {
    const sent = headers['mcp-param-title'];
    const title = msg.params?.arguments?.title;
    // The spec: a value in the body with no header is refused too (the SDK client then lists
    // the tools again and retries with the header).
    if (title != null && (sent === undefined || (kase === 'header-ok' ? decoded(sent) : sent) !== title)) return { ...error(-32020, 'Header mismatch: Mcp-Param-Title'), status: 400 };
    return result({ content: [{ type: 'text', text: '[]' }] });
  }
  if (method === 'tools/call' && msg.params?.name === 'get_note') {
    if (kase === 'codes') return error(-32042, 'URL elicitation required');
    if (kase === 'codes-uri') return error(-32002, 'Resource not found', { uri: `note://${msg.params?.arguments?.note_id}` });
    if (kase.startsWith('events-')) return error(-32023, 'No such note');
  }
  if (method === 'tools/call') return result({ content: [{ type: 'text', text: '[]' }] });
  return error(-32601, 'Method not found');
}

export async function start({ kase = 'clean' } = {}) {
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
    const answer = handle(kase, msg, req.headers);
    if (!answer) return void res.writeHead(202).end();
    const { status = answer.error ? 400 : 200, ...body } = answer;
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/mcp`, close: () => new Promise((r) => server.close(r)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const kase = process.env.CASE ?? 'clean';
  // A server that holds a timer and never reads EOF as the end stays until it is signalled.
  if (kase === 'stay' || kase === 'legacy-stay') setInterval(() => {}, 1000);
  // One that ends itself by a signal at EOF: exitCode stays null, signalCode is SIGTERM.
  if (kase === 'exit-signal') process.stdin.on('end', () => process.kill(process.pid, 'SIGTERM'));
  createInterface({ input: process.stdin }).on('line', (line) => {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    const answer = handle(kase, msg);
    // `status` is the HTTP status for start(); over stdio it isn't part of the message.
    if (answer) {
      const { status: _status, ...body } = answer;
      process.stdout.write(JSON.stringify(body) + '\n');
    }
  });
}
