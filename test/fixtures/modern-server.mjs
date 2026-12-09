// A hand-rolled 2026-07-28 stdio server for phase 3's spec checks (plan 0.31 §4), so tests
// control every byte. CASE picks the misbehaviour; each switch is listed with its check.
//   clean: two tools on one page, two resources on one page (quiet)
//   pages-scope: tools/list in two pages, "private" then "public" (spec/cache-scope-pages)
//   pages-same: tools/list in two pages, both "private" (quiet)
//   resources-scope: resources/list in two pages, "public" then "private"
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const MODERN = '2026-07-28';
const obj = (properties = {}) => ({ type: 'object', properties, required: Object.keys(properties) });
const ro = { readOnlyHint: true };
const TOOLS = [
  { name: 'list_notes', description: 'List notes. Returns note_id for each.', inputSchema: obj(), annotations: ro },
  { name: 'get_note', description: 'Get one note by note_id.', inputSchema: obj({ note_id: { type: 'string' } }), annotations: ro },
];
const RESOURCES = [
  { uri: 'note://1', name: 'first note', mimeType: 'text/plain' },
  { uri: 'note://2', name: 'second note', mimeType: 'text/plain' },
];

/** Each page's cacheScope for a list served in pages, or undefined for one page. */
const PAGE_SCOPES = {
  'pages-scope': { tools: ['private', 'public'] },
  'pages-same': { tools: ['private', 'private'] },
  'resources-scope': { resources: ['public', 'private'] },
};

/** One page of `items`: the page at `cursor`, with that page's cacheScope. */
function page(items, scopes, cursor) {
  if (!scopes) return { items, extra: { cacheScope: 'private' } };
  const at = Number(cursor ?? 0);
  const size = Math.ceil(items.length / scopes.length);
  const next = at + 1 < scopes.length ? { nextCursor: String(at + 1) } : {};
  return { items: items.slice(at * size, (at + 1) * size), extra: { cacheScope: scopes[at], ...next } };
}

export function handle(kase, msg) {
  const { id, method } = msg;
  if (id === undefined) return undefined;
  const result = (r) => ({ jsonrpc: '2.0', id, result: { resultType: 'complete', ...r } });
  const error = (code, message, data) => ({ jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } });
  if (method === 'initialize') return error(-32022, 'Unsupported protocol version', { supported: [MODERN] });
  if (msg.params?._meta?.['io.modelcontextprotocol/protocolVersion'] !== MODERN) return error(-32022, 'Unsupported protocol version', { supported: [MODERN] });
  const scopes = PAGE_SCOPES[kase] ?? {};
  if (method === 'server/discover') {
    return result({ supportedVersions: [MODERN], capabilities: { tools: {}, resources: {} }, ttlMs: 0, cacheScope: 'private', _meta: { 'io.modelcontextprotocol/serverInfo': { name: `modern-${kase}`, version: '1.0.0' } } });
  }
  if (method === 'tools/list') {
    const p = page(TOOLS, scopes.tools, msg.params?.cursor);
    return result({ tools: p.items, ttlMs: 0, ...p.extra });
  }
  if (method === 'resources/list') {
    const p = page(RESOURCES, scopes.resources, msg.params?.cursor);
    return result({ resources: p.items, ttlMs: 0, ...p.extra });
  }
  if (method === 'resources/templates/list') return result({ resourceTemplates: [], ttlMs: 0, cacheScope: 'private' });
  if (method === 'tools/call') return result({ content: [{ type: 'text', text: '[]' }] });
  return error(-32601, 'Method not found');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const kase = process.env.CASE ?? 'clean';
  createInterface({ input: process.stdin }).on('line', (line) => {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    const answer = handle(kase, msg);
    if (answer) process.stdout.write(JSON.stringify(answer) + '\n');
  });
}
