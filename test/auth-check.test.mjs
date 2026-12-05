// toolmenu auth check: OAuth discovery checked the way a spec-following client walks it,
// against a local server that plays each case.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { authCheck, isEntraMetadata, resourceMetadataOf, serverMetadataUrls, wellKnownResource } from '../dist/auth-check.js';
import { start as startOAuth } from './fixtures/oauth-server.mjs';

/**
 * A server whose discovery documents are set by `docs` (path → JSON, or a status code).
 * `post(message, req, res, challenge)` answers POST /mcp; by default, a 401 to anything.
 */
async function serve(docs, { header = true, post } = {}) {
  const server = createServer(async (req, res) => {
    const base = `http://127.0.0.1:${server.address().port}`;
    if (req.method === 'POST' && req.url === '/mcp') {
      const challenge = () => {
        res.writeHead(401, header ? { 'WWW-Authenticate': `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"` } : {});
        res.end();
      };
      if (!post) return challenge();
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      return post(JSON.parse(Buffer.concat(chunks).toString()), req, res, challenge);
    }
    const doc = docs(base)[req.url];
    if (typeof doc === 'number' || doc === undefined) {
      res.writeHead(doc ?? 404);
      return res.end();
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(doc));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/mcp`, close: () => new Promise((r) => server.close(r)) };
}
const prm = (base, extra = {}) => ({ resource: `${base}/mcp`, authorization_servers: [base], ...extra });
const as = (extra = {}) => ({ issuer: 'x', code_challenge_methods_supported: ['S256'], registration_endpoint: '/register', ...extra });
const rules = (r) => r.findings.map((f) => `${f.rule}:${f.severity}`);

async function check(docs, opts) {
  const s = await serve(docs, opts);
  try {
    return await authCheck(s.url, 5000);
  } finally {
    await s.close();
  }
}

test('helpers: resource_metadata from the header, the well-known URIs in the spec\'s order', () => {
  assert.equal(resourceMetadataOf('Bearer realm="x", resource_metadata="https://a/.well-known/oauth-protected-resource/mcp"'), 'https://a/.well-known/oauth-protected-resource/mcp');
  assert.deepEqual(wellKnownResource('https://a.example/public/mcp'), { path: 'https://a.example/.well-known/oauth-protected-resource/public/mcp', root: 'https://a.example/.well-known/oauth-protected-resource' });
  assert.deepEqual(serverMetadataUrls('https://auth.example/tenant1'), [
    'https://auth.example/.well-known/oauth-authorization-server/tenant1',
    'https://auth.example/.well-known/openid-configuration/tenant1',
    'https://auth.example/tenant1/.well-known/openid-configuration',
  ]);
});

test('a server that does it all to spec: no findings', async () => {
  const r = await check((b) => ({ '/.well-known/oauth-protected-resource/mcp': prm(b), '/.well-known/oauth-authorization-server': as() }));
  assert.deepEqual(rules(r), []);
  assert.equal(r.foundBy, 'header');
  assert.equal(r.registration, 'dynamic');
  // A 401 to the first request a 2026-07-28 client sends settles it: no initialize.
  assert.equal(r.probedWith, 'server/discover');
  assert.equal(r.discoverStatus, undefined);
});

const ok = (b) => ({ '/.well-known/oauth-protected-resource/mcp': prm(b), '/.well-known/oauth-authorization-server': as() });
const reply = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(body === undefined ? undefined : JSON.stringify(body));
};

test('the first request is server/discover as a 2026-07-28 client sends it: the version in the header and in _meta, the method in Mcp-Method', async () => {
  const seen = [];
  const r = await check(ok, {
    post: (message, req, res, challenge) => {
      seen.push({ message, version: req.headers['mcp-protocol-version'], method: req.headers['mcp-method'], auth: req.headers.authorization });
      challenge();
    },
  });
  assert.deepEqual(rules(r), []);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].message.method, 'server/discover');
  assert.equal(seen[0].version, '2026-07-28');
  assert.equal(seen[0].method, 'server/discover');
  assert.equal(seen[0].auth, undefined);
  assert.equal(seen[0].message.params._meta['io.modelcontextprotocol/protocolVersion'], '2026-07-28');
  assert.deepEqual(seen[0].message.params._meta['io.modelcontextprotocol/clientCapabilities'], {});
});

test('a modern-only server that checks the version before credentials: its 401 to server/discover is found, not a 400 to initialize', async () => {
  // The SDK server, refusing the 2025 handshake (-32022) before it looks at the token.
  const server = await startOAuth({ modernOnly: true, versionFirst: true });
  try {
    const r = await authCheck(server.url, 5000);
    assert.deepEqual(rules(r), []);
    assert.equal(r.status, 401);
    assert.equal(r.probedWith, 'server/discover');
    assert.match(r.wwwAuthenticate, /resource_metadata=/);
  } finally {
    await server.close();
  }
});

test('a server that answers server/discover without credentials: the 401 comes on tools/list, where a 2026-07-28 client goes next', async () => {
  // The SDK server's own discover result, read as it's served.
  const server = await startOAuth({ openDiscover: true });
  try {
    const r = await authCheck(server.url, 5000);
    assert.deepEqual(rules(r), []);
    assert.equal(r.status, 401);
    assert.equal(r.probedWith, 'tools/list');
  } finally {
    await server.close();
  }
});

test('a discover result served as SSE, after a keep-alive and a notification, on a stream left open: found, and no hang', async () => {
  const methods = [];
  const started = Date.now();
  const r = await check(ok, {
    post: (message, req, res, challenge) => {
      methods.push(message.method);
      if (message.method !== 'server/discover') return challenge();
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(': keep-alive\n\n');
      res.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/message', params: { level: 'info', data: 'hello' } })}\n\n`);
      res.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { supportedVersions: ['2026-07-28'], capabilities: {}, resultType: 'complete', ttlMs: 0, cacheScope: 'public' } })}\n\n`);
      // Never ended: the client has its answer and must not wait for the close.
    },
  });
  assert.deepEqual(methods, ['server/discover', 'tools/list']);
  assert.equal(r.probedWith, 'tools/list');
  assert.deepEqual(rules(r), []);
  assert.ok(Date.now() - started < 4000, 'read the first event without waiting for the stream to close');
});

test('a legacy server that refuses server/discover (400, 404, a JSON-RPC error, -32022 with 2025 versions): the 401 to initialize is found, and discover\'s status said', async () => {
  const refusals = [
    (res, id) => reply(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Bad Request: Unsupported protocol version' } }),
    (res) => reply(res, 404),
    (res, id) => reply(res, 200, { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } }),
    (res, id) => reply(res, 400, { jsonrpc: '2.0', id, error: { code: -32022, message: 'Unsupported protocol version', data: { supported: ['2025-11-25', '2025-06-18'], requested: '2026-07-28' } } }),
  ];
  for (const refuse of refusals) {
    const methods = [];
    const r = await check(ok, {
      post: (message, req, res, challenge) => {
        methods.push(`${message.method} ${req.headers['mcp-protocol-version']}`);
        return message.method === 'server/discover' ? refuse(res, message.id) : challenge();
      },
    });
    assert.deepEqual(methods, ['server/discover 2026-07-28', 'initialize 2025-11-25']);
    assert.deepEqual(rules(r), []);
    assert.equal(r.probedWith, 'initialize');
    assert.equal(typeof r.discoverStatus, 'number');
  }
});

test('a discover result that doesn\'t list 2026-07-28 isn\'t taken as modern: initialize, as the SDK client falls back', async () => {
  const methods = [];
  const r = await check(ok, {
    post: (message, req, res, challenge) => {
      methods.push(message.method);
      if (message.method !== 'server/discover') return challenge();
      reply(res, 200, { jsonrpc: '2.0', id: message.id, result: { supportedVersions: ['2099-01-01'], capabilities: {} } });
    },
  });
  assert.deepEqual(methods, ['server/discover', 'initialize']);
  assert.equal(r.probedWith, 'initialize');
  assert.equal(r.discoverStatus, 200);
});

test('server/discover that times out: reported as unreachable, and initialize isn\'t sent after it', async () => {
  const methods = [];
  const s = await serve(ok, {
    post: (message, req, res, challenge) => {
      methods.push(message.method);
      if (message.method !== 'server/discover') challenge();
      // discover: never answered.
    },
  });
  try {
    const r = await authCheck(s.url, 300);
    assert.deepEqual(rules(r), ['auth/discovery:error']);
    assert.match(r.findings[0].message, /^Couldn't reach/);
    assert.deepEqual(methods, ['server/discover']);
  } finally {
    s.close();
  }
});

test('no WWW-Authenticate, but the well-known URI: info, it still works', async () => {
  const r = await check((b) => ({ '/.well-known/oauth-protected-resource/mcp': prm(b), '/.well-known/oauth-authorization-server': as() }), { header: false });
  assert.deepEqual(rules(r), ['auth/discovery:info']);
  assert.equal(r.foundBy, 'well-known path');
});

test('a 401 naming metadata that isn\'t there (404): an error', async () => {
  assert.deepEqual(rules(await check(() => ({}))), ['auth/discovery:error']);
});

test('a 401 with no WWW-Authenticate and no metadata: OAuth not advertised, info (the server may take API keys)', async () => {
  assert.deepEqual(rules(await check(() => ({}), { header: false })), ['auth/discovery:info']);
});

test('metadata that can\'t be read (403 everywhere): not checked, said as info, never an error', async () => {
  assert.deepEqual(rules(await check(() => ({ '/.well-known/oauth-protected-resource/mcp': 403, '/.well-known/oauth-protected-resource': 403 }))), ['auth/discovery:info']);
  const r = await check((b) => ({ '/.well-known/oauth-protected-resource/mcp': prm(b), '/.well-known/oauth-authorization-server': 403, '/.well-known/openid-configuration': 403 }));
  assert.deepEqual(rules(r), ['auth/server-metadata:info']);
});

test('a resource on another origin: an error; a same-origin parent, or a trailing slash only: a warning (the SDK accepts them)', async () => {
  assert.deepEqual(rules(await check((b) => ({ '/.well-known/oauth-protected-resource/mcp': prm(b, { resource: 'https://elsewhere.example/mcp' }), '/.well-known/oauth-authorization-server': as() }))), ['auth/resource-metadata:error']);
  assert.deepEqual(rules(await check((b) => ({ '/.well-known/oauth-protected-resource/mcp': prm(b, { resource: b }), '/.well-known/oauth-authorization-server': as() }))), ['auth/resource-metadata:warn']);
  assert.deepEqual(rules(await check((b) => ({ '/.well-known/oauth-protected-resource/mcp': prm(b, { resource: `${b}/mcp/` }), '/.well-known/oauth-authorization-server': as() }))), ['auth/resource-metadata:warn']);
});

test('no authorization_servers: an error', async () => {
  assert.deepEqual(rules(await check((b) => ({ '/.well-known/oauth-protected-resource/mcp': prm(b, { authorization_servers: [] }) }))), ['auth/resource-metadata:error']);
});

test('no S256 in code_challenge_methods_supported: an error (clients MUST refuse); no registration: info', async () => {
  assert.deepEqual(rules(await check((b) => ({ '/.well-known/oauth-protected-resource/mcp': prm(b), '/.well-known/oauth-authorization-server': as({ code_challenge_methods_supported: ['plain'] }) }))), ['auth/pkce:error']);
  const r = await check((b) => ({ '/.well-known/oauth-protected-resource/mcp': prm(b), '/.well-known/oauth-authorization-server': as({ registration_endpoint: undefined }) }));
  assert.deepEqual(rules(r), ['auth/registration:info']);
  assert.equal(r.registration, 'none');
});

test('a server that doesn\'t ask for credentials: nothing to check', async () => {
  const server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{}');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const r = await authCheck(`http://127.0.0.1:${server.address().port}/mcp`, 5000);
    assert.deepEqual(rules(r), ['auth/discovery:info']);
    // '{}' isn't a discover result, so it went on to initialize, and says so.
    assert.equal(r.probedWith, 'initialize');
    assert.match(r.findings[0].message, /answered initialize \(after HTTP 200 to server\/discover\) without credentials \(HTTP 200\)/);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('metadata found at the root well-known URI has the origin as its resource (RFC 9728 §3.3): no finding', async () => {
  const r = await check((b) => ({ '/.well-known/oauth-protected-resource': { resource: b, authorization_servers: [b] }, '/.well-known/oauth-authorization-server': as() }), { header: false });
  assert.equal(r.foundBy, 'well-known root');
  assert.deepEqual(rules(r), ['auth/discovery:info']);
});

test('root well-known metadata whose resource is the server URL itself: a warning (the SDK accepts it), not an error', async () => {
  const r = await check((b) => ({ '/.well-known/oauth-protected-resource': { resource: `${b}/mcp`, authorization_servers: [b] }, '/.well-known/oauth-authorization-server': as() }), { header: false });
  assert.deepEqual(rules(r), ['auth/discovery:info', 'auth/resource-metadata:warn']);
  assert.match(r.findings[1].message, /server's own URL/);
});

test('authorization server metadata served where the protected resource metadata belongs: one error that names the mix-up', async () => {
  const r = await check((b) => ({ '/.well-known/oauth-protected-resource/mcp': { issuer: `${b}/`, authorization_endpoint: `${b}/authorize`, code_challenge_methods_supported: ['S256'] } }));
  assert.deepEqual(rules(r), ['auth/resource-metadata:error']);
  assert.match(r.findings[0].message, /serves authorization server metadata .* not protected resource metadata/);
});

test('auth/pkce on OpenID Connect metadata says PKCE isn\'t advertised, not that it\'s missing (Entra ID)', async () => {
  const r = await check((b) => ({ '/.well-known/oauth-protected-resource/mcp': prm(b), '/.well-known/oauth-authorization-server': 404, '/.well-known/openid-configuration': { issuer: b, registration_endpoint: '/r' } }));
  assert.deepEqual(rules(r), ['auth/pkce:error']);
  assert.match(r.findings[0].message, /doesn't show the server lacks PKCE .* MCP 2025-11-25 requires providers that use OpenID Connect Discovery to include it/);
});

test('helpers: only Microsoft Entra ID\'s own metadata host gets the softer auth/pkce wording', () => {
  assert.equal(isEntraMetadata('https://login.microsoftonline.com/organizations/v2.0/.well-known/openid-configuration'), true);
  assert.equal(isEntraMetadata('https://login.microsoftonline.com.evil.example/.well-known/openid-configuration'), false);
  assert.equal(isEntraMetadata('http://127.0.0.1:1/.well-known/openid-configuration'), false);
  assert.equal(isEntraMetadata(undefined), false);
});
