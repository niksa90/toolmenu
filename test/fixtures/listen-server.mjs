// A hand-rolled 2026-07-28 stdio server for session's listen-stream and cache-hint rules
// (test/session.test.mjs). unlock adds get_secret at the end of the menu.
// LISTEN picks the case:
//   ok: declares tools.listChanged, acknowledges the listen, sends list_changed on it (quiet)
//   refuse: declares tools.listChanged, answers subscriptions/listen with -32601
//   refuse-noid: the same, and an unstamped list_changed at the unlock (no stream: no stream finding)
//   ack-bare: an acknowledgement without notifications (honors nothing, as the SDK client reads it)
//   silent: declares tools.listChanged, never answers subscriptions/listen
//   early: list_changed on the stream before the acknowledgement
//   never: no acknowledgement at all; list_changed on the stream at the unlock
//   ack-no-id: an acknowledgement without io.modelcontextprotocol/subscriptionId
//   no-id: list_changed without io.modelcontextprotocol/subscriptionId
//   extra: a resources/updated on the stream at the unlock, though only tools were asked for
//   drops: acknowledged without toolsListChanged
//   unannounced: acknowledged, but the unlock sends no list_changed
//   undeclared: tools.listChanged not declared (no listen), no notification
// TTL_MS sets tools/list's ttlMs (default 0).
import { createInterface } from 'node:readline';

const MODERN = '2026-07-28';
const SUB = 'io.modelcontextprotocol/subscriptionId';
const mode = process.env.LISTEN ?? 'ok';
const ttlMs = Number(process.env.TTL_MS ?? 0);
const obj = (properties = {}) => ({ type: 'object', properties, required: Object.keys(properties) });
const ro = { readOnlyHint: true };
let unlocked = false;
let listenId;
const send = (message) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
const note = (method, params = {}, id = listenId) => send({ method, params: { ...params, ...(id !== undefined ? { _meta: { [SUB]: id } } : {}) } });

const menu = () => [
  { name: 'list_notes', description: 'List notes. Returns note_id for each.', inputSchema: obj(), annotations: ro },
  { name: 'unlock', description: 'Unlock the secret notes.', inputSchema: obj(), annotations: ro },
  ...(unlocked ? [{ name: 'get_secret', description: 'Get one secret note by note_id.', inputSchema: obj({ note_id: { type: 'string' } }), annotations: ro }] : []),
];
const declares = mode !== 'undeclared';
const capabilities = { tools: declares ? { listChanged: true } : {} };

createInterface({ input: process.stdin }).on('line', (line) => {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method } = msg;
  if (id === undefined) return;
  const result = (r) => send({ id, result: { resultType: 'complete', ...r } });
  const error = (code, message, data) => send({ id, error: { code, message, ...(data ? { data } : {}) } });
  if (method === 'initialize') return error(-32022, 'Unsupported protocol version', { supported: [MODERN] });
  if (msg.params?._meta?.['io.modelcontextprotocol/protocolVersion'] !== MODERN) return error(-32022, 'Unsupported protocol version');
  if (method === 'server/discover') return result({ supportedVersions: [MODERN], capabilities, ttlMs: 0, cacheScope: 'private', _meta: { 'io.modelcontextprotocol/serverInfo': { name: `listen-${mode}`, version: '1.0.0' } } });
  if (method === 'tools/list') return result({ tools: menu(), ttlMs, cacheScope: 'private' });
  if (method === 'subscriptions/listen') {
    listenId = id;
    const asked = msg.params?.notifications ?? {};
    if (mode === 'refuse' || mode === 'refuse-noid') return error(-32601, 'Method not found: subscriptions/listen');
    if (mode === 'silent' || mode === 'never') return;
    if (mode === 'early') note('notifications/tools/list_changed');
    const honored = mode === 'drops' ? {} : { ...(asked.toolsListChanged ? { toolsListChanged: true } : {}) };
    if (mode === 'ack-bare') return note('notifications/subscriptions/acknowledged');
    if (mode === 'ack-no-id') return send({ method: 'notifications/subscriptions/acknowledged', params: { notifications: honored } });
    return note('notifications/subscriptions/acknowledged', { notifications: honored });
  }
  if (method === 'tools/call') {
    if (msg.params?.name === 'unlock' && !unlocked) {
      unlocked = true;
      if (mode === 'no-id' || mode === 'refuse-noid') send({ method: 'notifications/tools/list_changed', params: {} });
      else if (mode === 'extra') note('notifications/resources/updated', { uri: 'note://1' });
      else if (!['unannounced', 'undeclared', 'refuse', 'silent', 'drops'].includes(mode)) note('notifications/tools/list_changed');
    }
    return result({ content: [{ type: 'text', text: 'ok' }] });
  }
  return error(-32601, 'Method not found');
});
