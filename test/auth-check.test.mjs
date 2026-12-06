// toolmenu auth check: OAuth discovery checked the way a spec-following client walks it,
// against a local server that plays each case.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { addressPlace, authCheck, authCheckText, isEntraMetadata, isLocalAddress, MAX_BODY, notFetchable, resourceMetadataOf, serverMetadataUrls, wellKnownResource } from '../dist/auth-check.js';
import { start as startOAuth } from './fixtures/oauth-server.mjs';
import { start as startRaw } from './fixtures/raw-http-server.mjs';
import { run } from './helpers.mjs';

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
    if (typeof doc === 'function') return doc(req, res);
    if (typeof doc === 'number' || doc === undefined) {
      res.writeHead(doc ?? 404);
      return res.end();
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(doc));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${server.address().port}/mcp`,
    close: () => {
      // A test may leave a response open (a stalled body): end it with the server.
      server.closeAllConnections();
      return new Promise((r) => server.close(r));
    },
  };
}
const prm = (base, extra = {}) => ({ resource: `${base}/mcp`, authorization_servers: [base], ...extra });
const as = (extra = {}) => ({ issuer: 'x', code_challenge_methods_supported: ['S256'], registration_endpoint: '/register', ...extra });
const rules = (r) => r.findings.map((f) => `${f.rule}:${f.severity}`);

async function check(docs, opts, timeoutMs = 5000) {
  const s = await serve(docs, opts);
  try {
    return await authCheck(s.url, timeoutMs);
  } finally {
    await s.close();
  }
}
const statuses = (r) => Object.fromEntries(Object.entries(r.answers).map(([k, a]) => [k, a.status]));

test('helpers: resource_metadata from the header, the well-known URIs in the spec\'s order', () => {
  assert.equal(resourceMetadataOf('Bearer realm="x", resource_metadata="https://a/.well-known/oauth-protected-resource/mcp"'), 'https://a/.well-known/oauth-protected-resource/mcp');
  assert.deepEqual(wellKnownResource('https://a.example/public/mcp'), { path: 'https://a.example/.well-known/oauth-protected-resource/public/mcp', root: 'https://a.example/.well-known/oauth-protected-resource' });
  // As the official SDK client builds them: the query on the path-aware URI only.
  assert.deepEqual(wellKnownResource('https://a.example/mcp?tenant=1'), { path: 'https://a.example/.well-known/oauth-protected-resource/mcp?tenant=1', root: 'https://a.example/.well-known/oauth-protected-resource' });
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
  // Walked from the 401 a 2026-07-28 client gets; a 2025 client's initialize got one too.
  assert.equal(r.probedWith, 'server/discover');
  assert.deepEqual(statuses(r), { 'server/discover': 401, initialize: 401 });
  assert.match(r.answers.initialize.wwwAuthenticate, /resource_metadata=/);
});

const ok = (b) => ({ '/.well-known/oauth-protected-resource/mcp': prm(b), '/.well-known/oauth-authorization-server': as() });
const reply = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(body === undefined ? undefined : JSON.stringify(body));
};

test('server/discover as a 2026-07-28 client sends it (the version in the header and in _meta, the method in Mcp-Method), then initialize as a 2025 client does; no credentials on either', async () => {
  const seen = [];
  const r = await check(ok, {
    post: (message, req, res, challenge) => {
      seen.push({ message, version: req.headers['mcp-protocol-version'], method: req.headers['mcp-method'], auth: req.headers.authorization });
      challenge();
    },
  });
  assert.deepEqual(rules(r), []);
  assert.equal(seen.length, 2);
  assert.equal(seen[0].message.method, 'server/discover');
  assert.equal(seen[0].version, '2026-07-28');
  assert.equal(seen[0].method, 'server/discover');
  assert.equal(seen[0].auth, undefined);
  assert.equal(seen[0].message.params._meta['io.modelcontextprotocol/protocolVersion'], '2026-07-28');
  assert.deepEqual(seen[0].message.params._meta['io.modelcontextprotocol/clientCapabilities'], {});
  assert.equal(seen[0].message.params._meta['io.modelcontextprotocol/clientInfo'].name, 'toolmenu-auth-check');
  assert.equal(seen[1].message.method, 'initialize');
  assert.equal(seen[1].version, '2025-11-25');
  assert.equal(seen[1].method, undefined);
  assert.equal(seen[1].auth, undefined);
  assert.equal(seen[1].message.params.protocolVersion, '2025-11-25');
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
    // The 2025 handshake is refused (400): a server that doesn't speak 2025, no finding.
    assert.deepEqual(statuses(r), { 'server/discover': 401, initialize: 400 });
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
    assert.deepEqual(statuses(r), { 'server/discover': 200, 'tools/list': 401, initialize: 401 });
    assert.ok(r.supportedVersions.includes('2026-07-28'), 'the versions discover named');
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
  assert.deepEqual(methods, ['server/discover', 'tools/list', 'initialize']);
  assert.equal(r.probedWith, 'tools/list');
  assert.deepEqual(rules(r), []);
  assert.ok(Date.now() - started < 4000, 'read the first event without waiting for the stream to close');
});

test('a discover result served as SSE in pieces, with CRLF line ends and a blank line split across two pieces: found', async () => {
  const methods = [];
  const r = await check(ok, {
    post: async (message, req, res, challenge) => {
      methods.push(message.method);
      if (message.method !== 'server/discover') return challenge();
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const event = `event: message\r\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { supportedVersions: ['2026-07-28'], capabilities: {} } })}\r\n\r\n`;
      const cut = event.length - 3;
      for (const piece of [': hi\r\n\r', '\n', event.slice(0, 20), event.slice(20, cut), event.slice(cut)]) {
        res.write(piece);
        await new Promise((done) => setTimeout(done, 20));
      }
    },
  });
  assert.deepEqual(methods, ['server/discover', 'tools/list', 'initialize']);
  assert.deepEqual(rules(r), []);
  assert.deepEqual(r.supportedVersions, ['2026-07-28']);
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
    assert.equal(typeof r.answers['server/discover'].status, 'number');
  }
});

test('-32022 to server/discover: the versions it names are kept, and shown in the text report', async () => {
  const r = await check(ok, {
    post: (message, req, res, challenge) =>
      message.method === 'server/discover'
        ? reply(res, 400, { jsonrpc: '2.0', id: message.id, error: { code: -32022, message: 'Unsupported protocol version', data: { supported: ['2025-11-25', '2025-06-18'], requested: '2026-07-28' } } })
        : challenge(),
  });
  assert.deepEqual(r.supportedVersions, ['2025-11-25', '2025-06-18']);
  assert.match(authCheckText(r), /\n {2}server versions {6}2025-11-25, 2025-06-18\n/);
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
  assert.equal(r.answers['server/discover'].status, 200);
  assert.deepEqual(r.supportedVersions, ['2099-01-01']);
});

test('server/discover that times out: initialize is still sent, discovery walked from its 401, and the 2026-07-28 client\'s dead end said', async () => {
  const methods = [];
  const r = await check(ok, {
    post: (message, req, res, challenge) => {
      methods.push(message.method);
      if (message.method !== 'server/discover') challenge();
      // discover: never answered.
    },
  }, 500);
  assert.deepEqual(methods, ['server/discover', 'initialize']);
  assert.deepEqual(rules(r), ['auth/discovery:info']);
  assert.equal(r.probedWith, 'initialize');
  assert.deepEqual(statuses(r), { 'server/discover': 0, initialize: 401 });
  assert.match(r.findings[0].message, /^A 2026-07-28 client gets no answer \(no answer in 500 ms\) to server\/discover and stops there/);
  assert.match(r.findings[0].fix, /answered in time/);
});

test('a server nothing answers: "Couldn\'t reach", an error, with what each request got', async () => {
  const s = await serve(ok);
  const url = s.url;
  await s.close();
  const r = await authCheck(url, 2000);
  assert.deepEqual(rules(r), ['auth/discovery:error']);
  assert.match(r.findings[0].message, /^Couldn't reach .*: ECONNREFUSED\.$/);
  assert.deepEqual(r.findings[0].detail, ['server/discover: no answer (ECONNREFUSED)', 'initialize: no answer (ECONNREFUSED)']);
});

test('server/discover dropped without an answer: no answer, and initialize\'s 401 is walked', async () => {
  const r = await check(ok, { post: (message, req, res, challenge) => (message.method === 'server/discover' ? req.socket.destroy() : challenge()) });
  assert.equal(r.answers['server/discover'].status, 0);
  assert.ok(r.answers['server/discover'].error);
  assert.equal(r.probedWith, 'initialize');
  assert.deepEqual(rules(r), ['auth/discovery:info']);
});

test('403 or a server error to server/discover while initialize gets the 401: walked from initialize, and a 2026-07-28 client\'s dead end said, with what to do', async () => {
  for (const [status, fix] of [[403, /with 401 and WWW-Authenticate, not 403/], [503, /Fix the server error on server\/discover/]]) {
    const methods = [];
    const r = await check(ok, {
      post: (message, req, res, challenge) => {
        methods.push(message.method);
        return message.method === 'server/discover' ? reply(res, status, { error: 'no' }) : challenge();
      },
    });
    // A 2026-07-28 client stops at either: no tools/list.
    assert.deepEqual(methods, ['server/discover', 'initialize']);
    assert.deepEqual(rules(r), ['auth/discovery:info']);
    assert.equal(r.probedWith, 'initialize');
    assert.match(r.findings[0].message, new RegExp(`^A 2026-07-28 client gets HTTP ${status} to server/discover and stops there, so it isn't told to log in`));
    assert.match(r.findings[0].fix, fix);
  }
});

test('401 to server/discover while initialize gets a 403: walked from discover, and a 2025 client\'s dead end said', async () => {
  const r = await check(ok, { post: (message, req, res, challenge) => (message.method === 'initialize' ? reply(res, 403, {}) : challenge()) });
  assert.deepEqual(rules(r), ['auth/discovery:info']);
  assert.equal(r.probedWith, 'server/discover');
  assert.match(r.findings[0].message, /^A 2025 client gets HTTP 403 to initialize, so it isn't told to log in/);
});

const discoverResult = (id) => ({ jsonrpc: '2.0', id, result: { supportedVersions: ['2026-07-28', '2025-11-25'], capabilities: { tools: {} }, resultType: 'complete', ttlMs: 0, cacheScope: 'private' } });

test('tools/list as a 2026-07-28 client sends it after discover: the version and method headers, _meta, no credentials', async () => {
  const seen = [];
  const r = await check(ok, {
    post: (message, req, res, challenge) => {
      seen.push({ message, version: req.headers['mcp-protocol-version'], method: req.headers['mcp-method'], auth: req.headers.authorization });
      return message.method === 'server/discover' ? reply(res, 200, discoverResult(message.id)) : challenge();
    },
  });
  assert.deepEqual(rules(r), []);
  const list = seen.find((s) => s.message.method === 'tools/list');
  assert.equal(list.version, '2026-07-28');
  assert.equal(list.method, 'tools/list');
  assert.equal(list.auth, undefined);
  assert.equal(list.message.params._meta['io.modelcontextprotocol/protocolVersion'], '2026-07-28');
});

test('one protocol asks for credentials and the other doesn\'t: info, and discovery walked from the 401 there is', async () => {
  // 2026-07-28 open (discover and tools/list), 2025 asks.
  const r = await check(ok, {
    post: (message, req, res, challenge) =>
      message.method === 'initialize' ? challenge() : reply(res, 200, message.method === 'server/discover' ? discoverResult(message.id) : { jsonrpc: '2.0', id: message.id, result: { tools: [] } }),
  });
  assert.deepEqual(rules(r), ['auth/discovery:info']);
  assert.equal(r.status, 401);
  assert.equal(r.probedWith, 'initialize');
  assert.equal(r.serverMetadataUrl !== undefined, true, 'walked to the authorization server');
  assert.match(r.findings[0].message, /A 2026-07-28 client is served without credentials \(HTTP 200 to tools\/list\), while a 2025 client is asked to log in \(HTTP 401 to initialize\)\./);
  assert.match(r.findings[0].fix, /the same way on both protocols/);
  assert.match(authCheckText(r), /discovery from {7}the 401 to initialize\n/);
  // The other way round: discover 401, initialize open.
  const other = await check(ok, { post: (message, req, res, challenge) => (message.method === 'initialize' ? reply(res, 200, { jsonrpc: '2.0', id: message.id, result: {} }) : challenge()) });
  assert.deepEqual(rules(other), ['auth/discovery:info']);
  assert.equal(other.probedWith, 'server/discover');
  assert.match(other.findings[0].message, /A 2026-07-28 client is asked to log in \(HTTP 401 to server\/discover\), while initialize, the 2025 handshake, is answered without credentials \(HTTP 200\)\./);
  assert.match(other.findings[0].fix, /answer server\/discover without credentials too.*spec\/discover-refused.*ask for it on initialize too/);
  // tools/list 401, initialize open: a 2025 client's tools/list wasn't sent, and that's said.
  const list = await check(ok, {
    post: (message, req, res, challenge) =>
      message.method === 'tools/list' ? challenge() : reply(res, 200, message.method === 'server/discover' ? discoverResult(message.id) : { jsonrpc: '2.0', id: message.id, result: {} }),
  });
  assert.deepEqual(rules(list), ['auth/discovery:info']);
  assert.equal(list.probedWith, 'tools/list');
  assert.match(list.findings[0].message, /A 2025 client's tools\/list wasn't sent \(it needs the session initialize starts\), so whether it's asked too wasn't checked\./);
  assert.match(list.findings[0].fix, /ask for it on both protocols/);
  // Nothing asks: nothing to check.
  const open = await check(ok, { post: (message, req, res) => reply(res, 200, message.method === 'server/discover' ? discoverResult(message.id) : { jsonrpc: '2.0', id: message.id, result: {} }) });
  assert.deepEqual(rules(open), ['auth/discovery:info']);
  assert.match(open.findings[0].message, /answered server\/discover with HTTP 200, tools\/list with HTTP 200 and initialize with HTTP 200 without credentials, so it doesn't ask for OAuth/);
});

test('-32022 to server/discover naming versions from 2026-07-28 on: a 2026-07-28 client stops, as the SDK client does; no tools/list', async () => {
  for (const supported of [['2027-03-01'], ['2025-11-25', '2027-03-01']]) {
    const methods = [];
    const r = await check(ok, {
      post: (message, req, res, challenge) => {
        methods.push(message.method);
        return message.method === 'server/discover'
          ? reply(res, 400, { jsonrpc: '2.0', id: message.id, error: { code: -32022, message: 'Unsupported protocol version', data: { supported, requested: '2026-07-28' } } })
          : challenge();
      },
    });
    assert.deepEqual(methods, ['server/discover', 'initialize']);
    assert.deepEqual(r.supportedVersions, supported);
    assert.deepEqual(rules(r), ['auth/discovery:info']);
    assert.equal(r.probedWith, 'initialize');
    assert.match(r.findings[0].message, /^A 2026-07-28 client gets HTTP 400 \(JSON-RPC error -32022: Unsupported protocol version\) to server\/discover and stops there/);
  }
});

test('a discover result without a capabilities object, or with a version that isn\'t a string: not 2026-07-28, so initialize, as the SDK client falls back', async () => {
  for (const result of [{ supportedVersions: ['2026-07-28'] }, { supportedVersions: ['2026-07-28'], capabilities: [] }, { supportedVersions: ['2026-07-28', 7], capabilities: {} }]) {
    const methods = [];
    const r = await check(ok, {
      post: (message, req, res, challenge) => {
        methods.push(message.method);
        return message.method === 'server/discover' ? reply(res, 200, { jsonrpc: '2.0', id: message.id, result }) : challenge();
      },
    });
    assert.deepEqual(methods, ['server/discover', 'initialize'], JSON.stringify(result));
    assert.equal(r.probedWith, 'initialize');
    // Both kinds of client end on initialize's 401: nothing to say about the two.
    assert.deepEqual(rules(r), []);
  }
});

test('tools/list refused without a 401 (403, 500, a JSON-RPC error in an HTTP 200) while initialize gets the 401: walked from initialize, the 2026-07-28 client\'s dead end said', async () => {
  for (const [refuse, said, fix] of [
    [(res) => reply(res, 403, {}), /gets HTTP 403 to tools\/list/, /with 401 and WWW-Authenticate, not 403, as initialize is answered/],
    [(res) => reply(res, 500, {}), /gets HTTP 500 to tools\/list/, /Fix the server error on tools\/list/],
    [(res, id) => reply(res, 200, { jsonrpc: '2.0', id, error: { code: -32603, message: 'nope' } }), /gets HTTP 200 \(JSON-RPC error -32603: nope\) to tools\/list/, /Answer tools\/list without credentials with 401 and WWW-Authenticate, as initialize is answered\./],
  ]) {
    const methods = [];
    const r = await check(ok, {
      post: (message, req, res, challenge) => {
        methods.push(message.method);
        if (message.method === 'server/discover') return reply(res, 200, discoverResult(message.id));
        return message.method === 'tools/list' ? refuse(res, message.id) : challenge();
      },
    });
    assert.deepEqual(methods, ['server/discover', 'tools/list', 'initialize']);
    assert.deepEqual(rules(r), ['auth/discovery:info']);
    assert.equal(r.probedWith, 'initialize');
    assert.equal(r.status, 401);
    assert.match(r.findings[0].message, said);
    assert.match(r.findings[0].message, /and stops there, so it isn't told to log in\. A 2025 client gets HTTP 401 to initialize\./);
    assert.match(r.findings[0].fix, fix);
  }
});

test('one protocol served and the other refused: no login to check, said once, with the refused request\'s fix', async () => {
  // tools/list: a JSON-RPC error in an HTTP 200, which isn't served. initialize: served.
  const refused = await check(ok, {
    post: (message, req, res) =>
      reply(res, 200, message.method === 'server/discover' ? discoverResult(message.id) : message.method === 'tools/list' ? { jsonrpc: '2.0', id: message.id, error: { code: -32603, message: 'nope' } } : { jsonrpc: '2.0', id: message.id, result: {} }),
  });
  assert.deepEqual(rules(refused), ['auth/discovery:info']);
  assert.equal(refused.status, 200);
  assert.equal(refused.probedWith, 'tools/list');
  assert.match(refused.findings[0].message, /^A 2026-07-28 client gets HTTP 200 \(JSON-RPC error -32603: nope\) to tools\/list and stops there, while initialize, the 2025 handshake, is answered without credentials \(HTTP 200\)\. No request got a 401, so there's no login to check\.$/);
  assert.match(refused.findings[0].fix, /^Answer tools\/list without credentials as initialize is answered, or with 401 and WWW-Authenticate if it needs a login\.$/);
  // initialize: a server error. The 2026-07-28 client: served.
  const broken = await check(ok, {
    post: (message, req, res) => (message.method === 'initialize' ? reply(res, 500, {}) : reply(res, 200, message.method === 'server/discover' ? discoverResult(message.id) : { jsonrpc: '2.0', id: message.id, result: { tools: [] } })),
  });
  assert.deepEqual(rules(broken), ['auth/discovery:info']);
  assert.match(broken.findings[0].message, /^A 2025 client gets HTTP 500 to initialize, while a 2026-07-28 client is served without credentials \(HTTP 200 to tools\/list\)\. No request got a 401/);
  assert.match(broken.findings[0].fix, /Fix the server error on initialize/);
});

test('401 to server/discover while initialize gets a server error or no answer: walked from discover, the 2025 client\'s dead end said', async () => {
  const failed = await check(ok, { post: (message, req, res, challenge) => (message.method === 'initialize' ? reply(res, 503, {}) : challenge()) });
  assert.deepEqual(rules(failed), ['auth/discovery:info']);
  assert.equal(failed.probedWith, 'server/discover');
  assert.match(failed.findings[0].message, /^A 2025 client gets HTTP 503 to initialize, so it isn't told to log in\. A 2026-07-28 client gets HTTP 401 to server\/discover\.$/);
  assert.match(failed.findings[0].fix, /Fix the server error on initialize/);
  const dropped = await check(ok, { post: (message, req, res, challenge) => (message.method === 'initialize' ? req.socket.destroy() : challenge()) });
  assert.deepEqual(rules(dropped), ['auth/discovery:info']);
  assert.equal(dropped.probedWith, 'server/discover');
  assert.equal(dropped.answers.initialize.status, 0);
  assert.match(dropped.findings[0].message, /^A 2025 client gets no answer \(.+\) to initialize, so it isn't told to log in/);
  assert.match(dropped.findings[0].fix, /^Make sure initialize reaches the server and is answered \(or run the check again from another network\)/);
});

test('a JSON-RPC error to initialize, in a 200 as in a 400, is the 2025 handshake turned down, not a missing login: no note', async () => {
  // A server that speaks only 2026-07-28 and asks for credentials (the SDK server answers 400).
  const asks = await check(ok, {
    post: (message, req, res, challenge) =>
      message.method === 'initialize' ? reply(res, 200, { jsonrpc: '2.0', id: message.id, error: { code: -32022, message: 'Unsupported protocol version', data: { supported: ['2026-07-28'], requested: '2025-11-25' } } }) : challenge(),
  });
  assert.deepEqual(rules(asks), []);
  assert.equal(asks.probedWith, 'server/discover');
  // One that's open (seen on a hosted server: -32600 in an HTTP 200): nothing to check.
  const open = await check(ok, {
    post: (message, req, res) =>
      reply(res, 200, message.method === 'initialize' ? { jsonrpc: '2.0', id: message.id, error: { code: -32600, message: 'Unsupported MCP protocol version: 2025-11-25' } } : message.method === 'server/discover' ? discoverResult(message.id) : { jsonrpc: '2.0', id: message.id, result: { tools: [] } }),
  });
  assert.deepEqual(rules(open), ['auth/discovery:info']);
  assert.match(open.findings[0].message, /initialize with HTTP 200 \(JSON-RPC error -32600: Unsupported MCP protocol version: 2025-11-25\) without credentials, so it doesn't ask for OAuth: nothing to check\.$/);
});

test('a failure that ends in a full stop isn\'t said with two', async () => {
  const { result: r } = await withFetch(
    () => {
      throw new TypeError('fetch failed', { cause: new Error('Request was cancelled.') });
    },
    () => authCheck('https://mcp.example.test/mcp', 2000),
  );
  assert.deepEqual(rules(r), ['auth/discovery:error']);
  assert.match(r.findings[0].message, /: Request was cancelled\.$/);
  assert.deepEqual(r.findings[0].detail, ['server/discover: no answer (Request was cancelled)', 'initialize: no answer (Request was cancelled)']);
});

test('two 401s that point to different metadata: info, and discovery walked from the one that names it, the 2026-07-28 client\'s first', async () => {
  const challenge = (res, header) => {
    res.writeHead(401, header ? { 'WWW-Authenticate': header } : {});
    res.end();
  };
  const docs = (b) => ({ ...ok(b), '/other-prm': prm(b) });
  // Both name metadata, in different places: the 2026-07-28 client's is walked.
  const both = await check(docs, {
    post: (message, req, res) => {
      const base = `http://${req.headers.host}`;
      challenge(res, `Bearer resource_metadata="${base}${message.method === 'initialize' ? '/other-prm' : '/.well-known/oauth-protected-resource/mcp'}"`);
    },
  });
  assert.deepEqual(rules(both), ['auth/discovery:info']);
  assert.equal(both.probedWith, 'server/discover');
  assert.match(both.metadataUrl, /\/\.well-known\/oauth-protected-resource\/mcp$/);
  assert.match(both.findings[0].message, /^The 401 to server\/discover names the metadata at http:\/\/127\.0\.0\.1:\d+\/\.well-known\/oauth-protected-resource\/mcp, and the 401 to initialize names it at http:\/\/127\.0\.0\.1:\d+\/other-prm, so 2026-07-28 and 2025 clients look for it in different places\. Discovery was checked from the 401 to server\/discover\.$/);
  assert.match(both.findings[0].fix, /same WWW-Authenticate on every 401/);
  const text = authCheckText(both);
  assert.match(text, /\n {2}WWW-Authenticate {5}Bearer resource_metadata="[^"]+\/mcp" \(server\/discover\)\n {2}WWW-Authenticate {5}Bearer resource_metadata="[^"]+\/other-prm" \(initialize\)\n/);
  // Only initialize's names it: that's the one walked.
  const one = await check(docs, {
    post: (message, req, res) => challenge(res, message.method === 'initialize' ? `Bearer resource_metadata="http://${req.headers.host}/other-prm"` : 'Bearer realm="mcp"'),
  });
  assert.deepEqual(rules(one), ['auth/discovery:info']);
  assert.equal(one.probedWith, 'initialize');
  assert.match(one.metadataUrl, /\/other-prm$/);
  assert.match(one.findings[0].message, /^The 401 to server\/discover names no metadata, and the 401 to initialize names it at .*\/other-prm, so .* Discovery was checked from the 401 to initialize\.$/);
  // The same header on both: nothing to say.
  const same = await check(ok);
  assert.deepEqual(rules(same), []);
});

test('the text report when nothing asks, when the two differ, and when nothing answers', async () => {
  const open = await check(ok, { post: (message, req, res) => reply(res, 200, message.method === 'server/discover' ? discoverResult(message.id) : { jsonrpc: '2.0', id: message.id, result: {} }) });
  const openText = authCheckText(open);
  assert.match(openText, /\n {2}without credentials {2}server\/discover: HTTP 200 · tools\/list: HTTP 200 · initialize: HTTP 200\n/);
  assert.match(openText, /\n {2}server versions {6}2026-07-28, 2025-11-25\n/);
  assert.ok(!/WWW-Authenticate|discovery from|✓/.test(openText), openText);
  assert.match(openText, /nothing to check/);

  const mixed = await check(ok, { post: (message, req, res, challenge) => (message.method === 'initialize' ? reply(res, 200, { jsonrpc: '2.0', id: message.id, result: {} }) : challenge()) });
  const mixedText = authCheckText(mixed);
  assert.match(mixedText, /\n {2}without credentials {2}server\/discover: HTTP 401 · initialize: HTTP 200\n {2}WWW-Authenticate {5}Bearer resource_metadata="[^"]+" \(server\/discover\)\n {2}discovery from {7}the 401 to server\/discover\n/);
  assert.match(mixedText, /A 2026-07-28 client is asked to log in/);
  // Walked to the authorization server, nothing above info: the tick stands.
  assert.match(mixedText, /✓ discovery works the way the spec says$/);

  const s = await serve(ok);
  const url = s.url;
  await s.close();
  const down = authCheckText(await authCheck(url, 2000));
  assert.match(down, /\n {2}without credentials {2}server\/discover: no answer \(ECONNREFUSED\) · initialize: no answer \(ECONNREFUSED\)\n/);
  assert.match(down, /Couldn't reach/);
  assert.ok(!/discovery from|✓/.test(down), down);
});

test('a discover result as SSE over the body cap: not read past 1 MiB, taken as a 2026-07-28 answer, so tools/list is sent', async () => {
  const methods = [];
  const r = await check(ok, {
    post: (message, req, res, challenge) => {
      methods.push(message.method);
      if (message.method !== 'server/discover') return challenge();
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      // One event that never ends, past the cap.
      res.write(`event: message\ndata: ${'x'.repeat(MAX_BODY + 1024)}`);
    },
  });
  assert.deepEqual(methods, ['server/discover', 'tools/list', 'initialize']);
  assert.equal(r.answers['server/discover'].reply, 'over 1 MiB');
  assert.equal(r.probedWith, 'tools/list');
  assert.deepEqual(rules(r), []);
});

test('Dreamwork\'s shape: server/discover 401 with a bare realm, the 2025 handshake open: one info that points at spec/discover-refused, no OAuth error', async () => {
  const server = await startRaw({ discoverStatus: 401 });
  try {
    const r = await authCheck(server.url, 5000);
    // One cause, one note: discovery from discover's 401 found no metadata named and none at
    // the well-known URIs, which here says more about the 401 than about OAuth. It says what
    // the note on how the two protocols fared would, so that note isn't said too.
    assert.deepEqual(rules(r), ['auth/discovery:info']);
    assert.equal(r.status, 401);
    assert.equal(r.probedWith, 'server/discover');
    assert.match(r.findings[0].message, /^The 401 to server\/discover names no metadata, and there's none at the well-known URIs, while initialize is answered without credentials: a 2026-07-28 client is asked to log in and can't find where, and a 2025 client isn't asked at all\.$/);
    assert.match(r.findings[0].fix, /answer server\/discover without credentials, as initialize is \(snapshot reports the 401 as spec\/discover-refused\)/);
    assert.deepEqual(r.findings[0].detail.slice(0, 2), ['server/discover: HTTP 401', 'initialize: HTTP 200']);
    assert.ok(!r.findings.some((f) => f.severity === 'error'), 'no OAuth error for metadata it never claimed');
    assert.ok(!authCheckText(r).includes('✓'), 'discovery found nothing, so no tick');
  } finally {
    await server.close();
  }
});

test('a discover body that stalls: its status stands, the request\'s timeout ends the read, a 2026-07-28 client stops there, and initialize is walked', async () => {
  const started = Date.now();
  const r = await check(ok, {
    post: (message, req, res, challenge) => {
      if (message.method !== 'server/discover') return challenge();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.write('{"jsonrpc":"2.0","id":1,"result":{');
    },
  }, 500);
  assert.equal(r.answers['server/discover'].status, 200);
  assert.equal(r.answers['server/discover'].reply, 'none');
  assert.equal(r.answers['tools/list'], undefined);
  assert.equal(r.probedWith, 'initialize');
  // The SDK client stops at a 2xx with no JSON-RPC response; it doesn't fall back.
  assert.deepEqual(rules(r), ['auth/discovery:info']);
  assert.match(r.findings[0].message, /A 2026-07-28 client gets HTTP 200 \(no JSON-RPC response in 500 ms\) to server\/discover and stops there, so it isn't told to log in\. A 2025 client gets HTTP 401 to initialize\./);
  assert.match(r.findings[0].fix, /^Make sure server\/discover is answered in time \(or rerun with a longer --timeout\)/);
  assert.ok(Date.now() - started < 4000);
});

test('a discover result over the body cap: not read, taken as a 2026-07-28 answer, so tools/list is sent', async () => {
  const methods = [];
  const r = await check(ok, {
    post: (message, req, res, challenge) => {
      methods.push(message.method);
      if (message.method !== 'server/discover') return challenge();
      reply(res, 200, { ...discoverResult(message.id), padding: 'x'.repeat(MAX_BODY) });
    },
  });
  assert.deepEqual(methods, ['server/discover', 'tools/list', 'initialize']);
  assert.equal(r.probedWith, 'tools/list');
  assert.deepEqual(rules(r), []);
});

test('metadata over the body cap, gzip that inflates past it, a body that stalls: not read, said as unchecked (info), never missing', async () => {
  const big = (req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ padding: 'x'.repeat(MAX_BODY) }));
  };
  const bomb = (req, res) => {
    // About 20 KB on the wire, 20 MiB once inflated.
    res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' });
    res.end(gzipSync(Buffer.from(`{"padding":"${' '.repeat(20 * MAX_BODY)}"}`)));
  };
  const stall = (req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.write('{"resource":');
  };
  const cut = (req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.write('{"resource":', () => res.destroy());
  };
  const silent = () => {};
  const inTime = /^Make sure the metadata is served in time \(or rerun with a longer --timeout\)\.$/;
  for (const [doc, said, fix] of [
    [big, /not read: over 1 MiB/, /^Keep the document under 1 MiB/],
    [bomb, /not read: over 1 MiB/, /^Keep the document under 1 MiB/],
    [stall, /not read: the body didn't end in 500 ms/, inTime],
    [cut, /not read: the body broke off \(the connection closed\)/, /^Run the check again from another network\.$/],
    [silent, /no answer in 500 ms/, inTime],
  ]) {
    const r = await check(() => ({ '/.well-known/oauth-protected-resource/mcp': doc, '/.well-known/oauth-protected-resource': doc }), {}, 500);
    assert.deepEqual(rules(r), ['auth/discovery:info']);
    assert.match(r.findings[0].message, /^Couldn't read the protected resource metadata/);
    assert.match(r.findings[0].detail.join('\n'), said);
    assert.match(r.findings[0].fix, fix);
    assert.ok(!authCheckText(r).includes('✓'), 'nothing checked, nothing ticked');
  }
});

/** authCheck against a stubbed fetch: `answer(url, init)` returns each Response. */
async function withFetch(answer, fn) {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push(`${init.method ?? 'GET'} ${url}`);
    return answer(String(url), init);
  };
  try {
    return { result: await fn(), calls };
  } finally {
    globalThis.fetch = real;
  }
}
const redirect = (status, location) => new Response(null, { status, headers: { location } });
const unauthorized = (metadata) => new Response(null, { status: 401, headers: { 'www-authenticate': `Bearer resource_metadata="${metadata}"` } });
const jsonResponse = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

test('redirects: a POST follows 307 with its body, not 302; a GET never follows https to http, nor more than five hops', async () => {
  const site = 'https://mcp.example.test';
  const { result: r, calls } = await withFetch(
    (url, init) => {
      if (init.method === 'POST') {
        const method = JSON.parse(init.body).method;
        if (url === `${site}/mcp`) return method === 'server/discover' ? redirect(307, '/mcp2') : redirect(302, '/elsewhere');
        return unauthorized(`${site}/prm`);
      }
      if (url === `${site}/prm`) return redirect(302, 'http://mcp.example.test/prm');
      const hop = /\/loop(\d+)$/.exec(url);
      return redirect(301, `${site}/loop${hop ? Number(hop[1]) + 1 : 1}`);
    },
    () => authCheck(`${site}/mcp`, 2000),
  );
  assert.deepEqual(calls.filter((c) => c.startsWith('POST')), [`POST ${site}/mcp`, `POST ${site}/mcp2`, `POST ${site}/mcp`]);
  assert.equal(r.answers['server/discover'].status, 401);
  assert.equal(r.answers.initialize.status, 302);
  assert.match(r.answers.initialize.error, /on 302 a client turns the POST into a GET/);
  assert.ok(!calls.some((c) => c.includes('http://')), 'never followed to http');
  // A 2025 client sent to a GET isn't told to log in; then the metadata, unread.
  assert.deepEqual(rules(r), ['auth/discovery:info', 'auth/discovery:info']);
  assert.match(r.findings[0].message, /^A 2025 client gets HTTP 302 \(a redirect to https:\/\/mcp\.example\.test\/elsewhere, not followed: on 302 a client turns the POST into a GET\) to initialize, so it isn't told to log in\./);
  assert.equal(r.findings[0].fix, 'Redirect a POST with 307 or 308, which keep it a POST, or serve MCP at the URL itself.');
  const detail = r.findings[1].detail.join('\n');
  assert.match(detail, /prm: HTTP 302 \(a redirect to http:\/\/mcp\.example\.test\/prm, not followed: it leaves HTTPS\)/);
  assert.match(detail, /more than 5 redirects/);
  assert.match(r.findings[1].fix, /over https, without a redirect to http/);
  // The path URI and the root each: the first request and five more hops.
  assert.equal(calls.filter((c) => /loop|oauth-protected-resource/.test(c)).length, 12);
});

test('redirects that aren\'t followed: a 300 on a GET, a 303 on a POST; each said, and the document reported unchecked', async () => {
  const site = 'https://mcp.example.test';
  const { result: r, calls } = await withFetch(
    (url, init) => (init.method === 'POST' ? (JSON.parse(init.body).method === 'initialize' ? redirect(303, '/login') : unauthorized(`${site}/prm`)) : redirect(300, `${site}/choose`)),
    () => authCheck(`${site}/mcp`, 2000),
  );
  assert.ok(!calls.some((c) => c.includes('/choose') || c.includes('/login')), 'not followed');
  assert.match(r.answers.initialize.error, /on 303 a client turns the POST into a GET/);
  assert.deepEqual(rules(r), ['auth/discovery:info', 'auth/discovery:info']);
  assert.match(r.findings[0].message, /^A 2025 client gets HTTP 303 .* to initialize, so it isn't told to log in\./);
  assert.match(r.findings[1].detail.join('\n'), /HTTP 300 \(a 300 to https:\/\/mcp\.example\.test\/choose, not followed\)/);
  assert.equal(r.findings[1].fix, 'Serve the metadata where it\'s asked for, or redirect with 301, 302, 303, 307 or 308.');
});

test('each redirect that isn\'t followed gets its own next step; one to another origin isn\'t followed, as the official SDK client doesn\'t', async () => {
  const site = 'https://mcp.example.test';
  for (const [answer, said, fix] of [
    [() => new Response(null, { status: 302 }), /HTTP 302 \(a 302 without a Location header\)/, /^Answer the request, or say where to go in the redirect's Location header\.$/],
    [() => redirect(302, 'http://[::1'), /a redirect to a URL that doesn't parse, not followed/, /^Redirect to a URL that parses\.$/],
    [() => redirect(302, 'https://user:pw@mcp.example.test/x'), /with credentials in the URL, not followed/, /^Redirect to a URL without credentials in it\.$/],
    [() => redirect(302, 'ftp://mcp.example.test/x'), /a redirect to ftp: not followed/, /^Redirect to an https URL\.$/],
    [() => redirect(302, 'https://auth.example.test/prm'), /a redirect to https:\/\/auth\.example\.test\/prm, not followed: it leaves the origin, and the official SDK client follows a redirect only within it/, /^Serve the metadata at the URL a client asks for, or redirect within that origin\.$/],
    [(url) => redirect(301, `${url}x`), /more than 5 redirects/, /^Serve the metadata within 5 redirects: a client gives up past that \(a loop never ends\)\.$/],
  ]) {
    const { result: r, calls } = await withFetch((url, init) => (init.method === 'POST' ? unauthorized(`${site}/prm`) : answer(url)), () => authCheck(`${site}/mcp`, 2000));
    assert.ok(!calls.some((c) => /auth\.example|ftp:|user:pw/.test(c)), String(calls));
    assert.deepEqual(rules(r), ['auth/discovery:info'], String(said));
    assert.match(r.findings[0].detail.join('\n'), said);
    assert.match(r.findings[0].fix, fix);
  }
  // A POST redirected to another origin: not followed, and its fix is the probe's.
  const { result: post, calls } = await withFetch(
    (url, init) => (init.method === 'POST' ? redirect(307, 'https://elsewhere.example.test/mcp') : new Response(null, { status: 404 })),
    () => authCheck(`${site}/mcp`, 2000),
  );
  assert.ok(!calls.some((c) => c.includes('elsewhere')), String(calls));
  assert.deepEqual(rules(post), ['auth/discovery:info']);
  assert.match(post.findings[0].message, /server\/discover with HTTP 307 \(a redirect to https:\/\/elsewhere\.example\.test\/mcp, not followed: it leaves the origin/);
  assert.equal(post.findings[0].fix, 'Serve MCP at the URL a client asks for, or redirect within that origin.');
  // Within the origin, a POST's 307 is followed (the test above), and so is a GET's 302.
  const { result: within } = await withFetch(
    (url, init) => (init.method === 'POST' ? unauthorized(`${site}/prm`) : url === `${site}/prm` ? redirect(302, '/prm2') : url === `${site}/prm2` ? jsonResponse({ resource: `${site}/mcp`, authorization_servers: [site] }) : url === `${site}/.well-known/oauth-authorization-server` ? jsonResponse(as()) : new Response(null, { status: 404 })),
    () => authCheck(`${site}/mcp`, 2000),
  );
  assert.deepEqual(rules(within), []);
});

test('a WWW-Authenticate longer than the report keeps: resource_metadata is read from all of it, and the report has it clipped', async () => {
  const r = await check(ok, {
    post: (message, req, res) => {
      res.writeHead(401, { 'WWW-Authenticate': `Bearer realm="${'r'.repeat(1990)}", resource_metadata="http://${req.headers.host}/.well-known/oauth-protected-resource/mcp"` });
      res.end();
    },
  });
  assert.deepEqual(rules(r), []);
  assert.equal(r.foundBy, 'header');
  assert.ok(r.wwwAuthenticate.length <= 2001 && r.wwwAuthenticate.endsWith('…'));
  assert.ok(r.answers['server/discover'].wwwAuthenticate.length <= 2001);
});

test('-32022 in discover\'s 4xx body is read whatever its id, as the SDK client reads it', async () => {
  for (const id of [0, '1', undefined]) {
    const r = await check(ok, {
      post: (message, req, res, challenge) =>
        message.method === 'server/discover'
          ? reply(res, 400, { jsonrpc: '2.0', ...(id === undefined ? {} : { id }), error: { code: -32022, message: 'Unsupported protocol version', data: { supported: ['2027-03-30'], requested: '2026-07-28' } } })
          : challenge(),
    });
    assert.deepEqual(r.supportedVersions, ['2027-03-30'], String(id));
    assert.deepEqual(rules(r), ['auth/discovery:info']);
    assert.match(r.findings[0].message, /and stops there/);
  }
});

test('a 4xx SSE body to server/discover isn\'t read, as the SDK client parses a failed answer as JSON only: initialize, as it falls back', async () => {
  const r = await check(ok, {
    post: (message, req, res, challenge) => {
      if (message.method !== 'server/discover') return challenge();
      res.writeHead(400, { 'Content-Type': 'text/event-stream' });
      res.end(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32022, message: 'nope', data: { supported: ['2026-07-28'] } } })}\n\n`);
    },
  });
  assert.equal(r.answers['server/discover'].status, 400);
  assert.equal(r.answers['server/discover'].rpcError, undefined);
  assert.equal(r.supportedVersions, undefined);
  assert.equal(r.probedWith, 'initialize');
  assert.deepEqual(rules(r), []);
});

test('a resource_metadata the 401 names that can\'t be read, next to a well-known URI that serves: unchecked (info) for a 5xx, a 429 or a body over 1 MiB; a warn for a redirect the SDK client doesn\'t follow, or one that isn\'t there', async () => {
  const site = 'https://mcp.example.test';
  const cases = [
    [() => new Response(null, { status: 503 }), 'auth/discovery:info', /which toolmenu couldn't read, so whether it serves the metadata wasn't checked\. The well-known URI serves it, and the rest was checked from there, but a client that has the header's URL uses only that: the official SDK client doesn't try the well-known URIs then\.$/, 'HTTP 503', /^Fix the server error at the URL resource_metadata names, or point resource_metadata at the URL that serves the metadata\.$/],
    [() => new Response(null, { status: 429 }), 'auth/discovery:info', /which toolmenu couldn't read/, 'HTTP 429', /another network/],
    [() => new Response('x'.repeat(1_100_000), { status: 200, headers: { 'content-type': 'application/json' } }), 'auth/discovery:info', /which toolmenu couldn't read/, 'HTTP 200, not read: over 1 MiB', /^Keep the document under 1 MiB/],
    [() => redirect(302, 'https://other.example/hdr'), 'auth/discovery:warn', /which answers with a redirect to https:\/\/other\.example\/hdr, not followed: it leaves the origin.*the official SDK client doesn't try the well-known URIs then\./, 'HTTP 302 (a redirect to https://other.example/hdr, not followed: it leaves the origin, and the official SDK client follows a redirect only within it)', /^Serve the metadata at the URL a client asks for, or redirect within that origin\.$/],
    [() => new Response(null, { status: 404 }), 'auth/discovery:warn', /which isn't there, but the well-known URI serves the metadata/, 'HTTP 404', /^Point resource_metadata at the URL that serves the metadata\.$/],
  ];
  for (const [answer, rule, said, got, fix] of cases) {
    const { result: r } = await withFetch(
      (url, init) => {
        if (init.method === 'POST') return unauthorized(`${site}/hdr`);
        // A new one each time: a clone's body is a tee, whose cancel waits for the other branch.
        if (url === `${site}/hdr`) return answer();
        if (url === `${site}/.well-known/oauth-protected-resource/mcp`) return jsonResponse(prm(site));
        if (url === `${site}/.well-known/oauth-authorization-server`) return jsonResponse(as());
        return new Response(null, { status: 404 });
      },
      () => authCheck(`${site}/mcp`, 2000),
    );
    assert.deepEqual(rules(r), [rule], got);
    assert.match(r.findings[0].message, said, got);
    assert.deepEqual(r.findings[0].detail, [`GET ${site}/hdr: ${got}`]);
    assert.match(r.findings[0].fix, fix, got);
    assert.equal(r.metadataUrl, `${site}/.well-known/oauth-protected-resource/mcp`);
    assert.equal(r.headerMetadataUrl, `${site}/hdr`);
    // Found, but not where a client that has the header's URL looks: nothing to tick.
    assert.ok(r.serverMetadataUrl, got);
    assert.ok(!authCheckText(r).includes('✓'), got);
  }
});

test('the ✓ is decided on the URL the header names, however long the header; a well-known URI the header names is fetched once', async () => {
  const site = 'https://mcp.example.test';
  const { result: long } = await withFetch(
    (url, init) => {
      if (init.method === 'POST') return new Response(null, { status: 401, headers: { 'www-authenticate': `Bearer realm="${'x'.repeat(2100)}", resource_metadata="${site}/hdr"` } });
      if (url === `${site}/hdr`) return new Response(null, { status: 503 });
      if (url === `${site}/.well-known/oauth-protected-resource/mcp`) return jsonResponse(prm(site));
      if (url === `${site}/.well-known/oauth-authorization-server`) return jsonResponse(as());
      return new Response(null, { status: 404 });
    },
    () => authCheck(`${site}/mcp`, 2000),
  );
  assert.deepEqual(rules(long), ['auth/discovery:info']);
  assert.ok(!long.wwwAuthenticate.includes('resource_metadata'), 'clipped before it');
  assert.equal(long.headerMetadataUrl, `${site}/hdr`);
  assert.ok(!authCheckText(long).includes('✓'));
  // The header names the path-aware well-known URI, which fails once and would serve the second time.
  const named = `${site}/.well-known/oauth-protected-resource/mcp`;
  let asked = 0;
  const { result: r, calls } = await withFetch(
    (url, init) => {
      if (init.method === 'POST') return unauthorized(named);
      if (url === named) return asked++ ? jsonResponse(prm(site)) : new Response(null, { status: 503 });
      if (url === `${site}/.well-known/oauth-authorization-server`) return jsonResponse(as());
      return new Response(null, { status: 404 });
    },
    () => authCheck(`${site}/mcp`, 2000),
  );
  assert.equal(calls.filter((c) => c === `GET ${named}`).length, 1, String(calls));
  assert.deepEqual(rules(r), ['auth/discovery:info']);
  assert.match(r.findings[0].message, /^Couldn't read the protected resource metadata/);
  assert.deepEqual(r.findings[0].detail, [`GET ${named}: HTTP 503`, `GET ${site}/.well-known/oauth-protected-resource: HTTP 404`]);
  assert.equal(r.findings[0].fix, 'Fix the server error at the URL resource_metadata names.');
  assert.ok(!authCheckText(r).includes('✓'));
});

test('a resource_metadata that isn\'t a URL, while the well-known URI serves: a warn that says the SDK client drops it and finds the metadata there', async () => {
  const site = 'https://mcp.example.test';
  const { result: r } = await withFetch(
    (url, init) => {
      if (init.method === 'POST') return unauthorized('/prm');
      if (url === `${site}/.well-known/oauth-protected-resource/mcp`) return jsonResponse(prm(site));
      if (url === `${site}/.well-known/oauth-authorization-server`) return jsonResponse(as());
      return new Response(null, { status: 404 });
    },
    () => authCheck(`${site}/mcp`, 2000),
  );
  assert.deepEqual(rules(r), ['auth/discovery:warn']);
  assert.match(r.findings[0].message, /^The 401's WWW-Authenticate names \/prm as resource_metadata, which isn't a URL\. The well-known URI serves the metadata, and the official SDK client, which drops a resource_metadata it can't parse, finds it there; a client that uses the header's value as given doesn't\.$/);
  assert.equal(r.findings[0].fix, 'Point resource_metadata at the https URL that serves the metadata.');
});

test('the URL is compared with resource as a client sends it: the scheme and host however they\'re typed, no fragment, a bare origin as typed', async () => {
  const s = await serve(ok);
  try {
    const port = new URL(s.url).port;
    for (const typed of [`HTTP://127.0.0.1:${port}/mcp`, `http:127.0.0.1:${port}/mcp`, `http://127.0.0.1:${port}/mcp#top`]) {
      const r = await authCheck(typed, 5000);
      assert.equal(r.url, `http://127.0.0.1:${port}/mcp`, typed);
      assert.deepEqual(rules(r), [], typed);
    }
  } finally {
    await s.close();
  }
  const site = 'https://mcp.example.test';
  for (const [typed, url] of [[site, site], [`${site}/`, `${site}/`], ['HTTPS://MCP.example.test', site], [`${site}?`, `${site}/?`], [`${site}?next=/ `, `${site}/?next=/`], [`${site}/ `, `${site}/`], [`${site}\\`, `${site}/`]]) {
    const { result: r } = await withFetch(
      (u, init) => (init.method === 'POST' ? unauthorized(`${site}/prm`) : u === `${site}/prm` ? jsonResponse({ resource: url, authorization_servers: [site] }) : u === `${site}/.well-known/oauth-authorization-server` ? jsonResponse(as()) : new Response(null, { status: 404 })),
      () => authCheck(typed, 2000),
    );
    assert.equal(r.url, url, typed);
    assert.deepEqual(rules(r), [], typed);
  }
});

test('a 4xx to server/discover whose body doesn\'t end stops a 2026-07-28 client, as the SDK client\'s probe times out; one that breaks off falls back', async () => {
  const initialized = { jsonrpc: '2.0', id: 1, result: { protocolVersion: '2025-11-25', capabilities: {}, serverInfo: { name: 'x', version: '1' } } };
  const stalled = await check(ok, {
    post: (message, req, res) => {
      if (message.method !== 'server/discover') return reply(res, 200, initialized);
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.write('{"jsonrpc":');
    },
  }, 500);
  assert.equal(stalled.answers['server/discover'].error, 'no JSON-RPC response in 500 ms');
  assert.equal(stalled.answers['tools/list'], undefined);
  assert.equal(stalled.answers['server/discover'].timedOut, undefined, 'not in --json');
  assert.deepEqual(rules(stalled), ['auth/discovery:info']);
  assert.match(stalled.findings[0].message, /^A 2026-07-28 client gets HTTP 400 \(no JSON-RPC response in 500 ms\) to server\/discover and stops there, while initialize, the 2025 handshake, is answered without credentials/);
  assert.match(stalled.findings[0].fix, /^Make sure server\/discover is answered in time/);
  const broken = await check(ok, {
    post: (message, req, res) => {
      if (message.method !== 'server/discover') return reply(res, 200, initialized);
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.write('{"jsonrpc":', () => res.destroy());
    },
  });
  assert.match(broken.answers['server/discover'].error, /^the body broke off/);
  for (const status of [403, 503]) {
    const r = await check(ok, {
      post: (message, req, res) => {
        if (message.method !== 'server/discover') return reply(res, status, {});
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.write('{"jsonrpc":');
      },
    }, 500);
    assert.deepEqual(rules(r), ['auth/discovery:info'], String(status));
    assert.match(r.findings[0].message, /none with 401/);
    assert.equal(r.findings[0].fix, 'Some requests got no answer, or one that broke off: run the check again, with a longer --timeout or from another network.', String(status));
  }
  assert.deepEqual(rules(broken), ['auth/discovery:info']);
  assert.match(broken.findings[0].message, /doesn't ask for OAuth: nothing to check/);
});

test('2xx bodies that don\'t end or break off, and no 401: said as no answer, with their own next steps', async () => {
  const stalled = await check(ok, {
    post: (message, req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.write('{"jsonrpc":');
    },
  }, 500);
  assert.deepEqual(rules(stalled), ['auth/discovery:info']);
  assert.match(stalled.findings[0].fix, /^Some requests got no answer, or one that broke off: run the check again, with a longer --timeout or from another network\.$/);
  // discover asks; initialize's answer breaks off: a 2025 client isn't told to log in.
  const broken = await check(ok, {
    post: (message, req, res, challenge) => {
      if (message.method === 'server/discover') return challenge();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.write('{"jsonrpc":', () => res.destroy());
    },
  });
  assert.equal(broken.findings[0].rule, 'auth/discovery');
  assert.match(broken.findings[0].message, /^A 2025 client gets HTTP 200 \(the body broke off \([^)]*\)\) to initialize, so it isn't told to log in\./);
  assert.match(broken.findings[0].message, /\(the body broke off \(the connection closed\)\)/);
  assert.equal(broken.findings[0].fix, 'The answer to initialize broke off before it ended: make sure the server sends it whole (or run the check again from another network), since a client can\'t read a cut-off answer.');
});

test('a discover result the SDK client wouldn\'t take (instructions not a string, a capability not an object, a flag not a boolean): initialize, as it falls back', async () => {
  for (const extra of [{ instructions: 42 }, { capabilities: { tools: 'yes' } }, { capabilities: { tools: { listChanged: 'yes' } } }, { capabilities: { resources: { subscribe: 1 } } }, { resultType: 7 }]) {
    const methods = [];
    await check(ok, {
      post: (message, req, res, challenge) => {
        methods.push(message.method);
        return message.method === 'server/discover' ? reply(res, 200, { jsonrpc: '2.0', id: message.id, result: { supportedVersions: ['2026-07-28'], capabilities: {}, ...extra } }) : challenge();
      },
    });
    assert.deepEqual(methods, ['server/discover', 'initialize'], JSON.stringify(extra));
  }
});

test('429: to server/discover a 2026-07-28 client falls back, as the SDK client does on a 4xx; to tools/list it stops, said with when to try again', async () => {
  const methods = [];
  const fallback = await check(ok, {
    post: (message, req, res, challenge) => {
      methods.push(message.method);
      return message.method === 'server/discover' ? reply(res, 429, {}) : challenge();
    },
  });
  assert.deepEqual(methods, ['server/discover', 'initialize']);
  assert.deepEqual(rules(fallback), []);
  const r = await check(ok, {
    post: (message, req, res, challenge) => (message.method === 'server/discover' ? reply(res, 200, discoverResult(message.id)) : message.method === 'tools/list' ? reply(res, 429, {}) : challenge()),
  });
  assert.deepEqual(rules(r), ['auth/discovery:info']);
  assert.equal(r.probedWith, 'initialize');
  assert.match(r.findings[0].fix, /^tools\/list was rate-limited \(HTTP 429\): run the check again later\.$/);
});

test('the text report: each answer, the 401 walked, and server text escaped (PKCE methods included)', async () => {
  const r = await check((b) => ({ '/.well-known/oauth-protected-resource/mcp': prm(b), '/.well-known/oauth-authorization-server': as({ code_challenge_methods_supported: ['S256', '\u001b[2Jx'] }) }));
  const text = authCheckText(r);
  assert.match(text, /\n {2}without credentials {2}server\/discover: HTTP 401 · initialize: HTTP 401\n/);
  assert.match(text, /\n {2}WWW-Authenticate {5}Bearer resource_metadata="[^"]+" \(server\/discover, initialize\)\n {2}discovery from {7}the 401 to server\/discover\n/);
  assert.match(text, /PKCE S256, \\u001b\[2Jx · registration dynamic/);
  assert.ok(!text.includes('\u001b'), 'no raw escape character');
  assert.match(text, /✓ discovery works the way the spec says$/);
});

test('URLs a server names are fetched only over https: an http resource_metadata or data: URL isn\'t fetched, and said; the well-known URI is still tried', async () => {
  const site = 'https://mcp.example.test';
  for (const named of ['http://127.0.0.1:9/x', 'data:application/json,{"resource":"x","authorization_servers":["https://a"]}']) {
    for (const served of [true, false]) {
      const { result: r, calls } = await withFetch(
        (url, init) => {
          if (init.method === 'POST') return new Response(null, { status: 401, headers: { 'www-authenticate': `Bearer resource_metadata="${named}"` } });
          if (served && url === `${site}/.well-known/oauth-protected-resource/mcp`) return jsonResponse({ resource: `${site}/mcp`, authorization_servers: [site] });
          if (url === `${site}/.well-known/oauth-authorization-server`) return jsonResponse(as());
          return new Response(null, { status: 404 });
        },
        () => authCheck(`${site}/mcp`, 2000),
      );
      assert.ok(!calls.some((c) => !c.includes('https://')), `only https fetched: ${calls}`);
      if (served) {
        assert.deepEqual(rules(r), ['auth/discovery:warn']);
        assert.match(r.findings[0].message, /which toolmenu didn't fetch \(not an https URL\), but the well-known URI serves the metadata/);
        assert.match(r.findings[0].fix, /the https URL that serves the metadata/);
      } else {
        assert.deepEqual(rules(r), ['auth/discovery:info']);
        assert.match(r.findings[0].detail[0], /^GET .*: not fetched: not an https URL$/);
        assert.match(r.findings[0].fix, /Name the metadata by its https URL/);
      }
    }
  }
});

test('a server\'s text never starts a detail line (a CI runner reads ::error:: there, past the indent)', async () => {
  const site = 'https://mcp.example.test';
  const hostile = '::error title=pwned::fake annotation';
  const { result: r } = await withFetch(
    (url, init) => (init.method === 'POST' ? new Response(null, { status: 401, headers: { 'www-authenticate': `Bearer resource_metadata="${hostile}"` } }) : new Response(null, { status: 503 })),
    () => authCheck(`${site}/mcp`, 2000),
  );
  // Not a URL: a document no client can find. The well-known URIs answered 503, so unchecked.
  assert.deepEqual(rules(r), ['auth/discovery:info']);
  for (const f of r.findings) for (const line of f.detail ?? []) assert.ok(!line.trimStart().startsWith('::'), line);
  const { result: missing } = await withFetch(
    (url, init) => (init.method === 'POST' ? new Response(null, { status: 401, headers: { 'www-authenticate': `Bearer resource_metadata="${hostile}"` } }) : new Response(null, { status: 404 })),
    () => authCheck(`${site}/mcp`, 2000),
  );
  assert.deepEqual(rules(missing), ['auth/discovery:error']);
  assert.match(missing.findings[0].detail[0], /^named in WWW-Authenticate: ::error.* \(not fetched: not a URL\)$/);
  for (const line of authCheckText(missing).split('\n')) assert.ok(!line.trimStart().startsWith('::'), line);
});

test('an authorization server that isn\'t an https URL: an auth/resource-metadata error, not fetched, no crash; long server text is cut', async () => {
  const site = 'https://mcp.example.test';
  // Past 2,048 characters is toolmenu's own limit: unchecked, not the server's error.
  for (const [issuer, said, rule] of [['not a url', /which is not a URL\./, 'auth/resource-metadata:error'], ['/oauth', /which is not a URL\./, 'auth/resource-metadata:error'], ['http://169.254.169.254/latest', /which is not an https URL\./, 'auth/resource-metadata:error'], [`https://a.example/${'x'.repeat(1_000_000)}`, /^The authorization server's URL is longer than 2,048 characters, so toolmenu didn't fetch its metadata: PKCE and registration weren't checked\.$/, 'auth/server-metadata:info']]) {
    const { result: r, calls } = await withFetch(
      (url, init) => (init.method === 'POST' ? unauthorized(`${site}/prm`) : url === `${site}/prm` ? jsonResponse({ resource: `${site}/mcp`, authorization_servers: [issuer] }) : new Response(null, { status: 404 })),
      () => authCheck(`${site}/mcp`, 2000),
    );
    assert.deepEqual(rules(r), [rule]);
    assert.match(r.findings[0].message, said);
    assert.ok(!calls.some((c) => c.includes('169.254') || c.includes('a.example')), 'not fetched');
    assert.ok(JSON.stringify(r).length < 20_000, 'the report stays small');
  }
});

test('a deeply nested code_challenge_methods_supported: its strings only, no crash', async () => {
  const depth = 200_000;
  const r = await check((b) => ({
    '/.well-known/oauth-protected-resource/mcp': prm(b),
    '/.well-known/oauth-authorization-server': (req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(`{"issuer":"x","registration_endpoint":"/r","code_challenge_methods_supported":["plain",${'['.repeat(depth)}${']'.repeat(depth)}]}`);
    },
  }));
  assert.deepEqual(r.pkce, ['plain']);
  assert.deepEqual(rules(r), ['auth/pkce:error']);
});

test('a redirect to a URL with credentials in it isn\'t followed, and is said as the redirect it is', async () => {
  const site = 'https://mcp.example.test';
  const { result: r, calls } = await withFetch(
    (url, init) => (init.method === 'POST' && JSON.parse(init.body).method === 'server/discover' ? redirect(307, 'https://user:secret@other.example/mcp') : unauthorized(`${site}/prm`)),
    () => authCheck(`${site}/mcp`, 2000),
  );
  assert.ok(!calls.some((c) => c.includes('other.example')));
  assert.equal(r.answers['server/discover'].status, 307);
  assert.match(r.answers['server/discover'].error, /^a redirect to https:\/\/other\.example\/mcp with credentials in the URL, not followed$/);
  assert.ok(!JSON.stringify(r).includes('secret'));
});

test('helpers: addresses on this machine or a private network, as the URL parser writes them', () => {
  const host = (u) => new URL(u).hostname;
  for (const u of ['https://localhost/', 'https://a.localhost/', 'https://127.0.0.1/', 'https://2130706433/', 'https://0x7f.1/', 'https://10.1.2.3/', 'https://172.16.0.1/', 'https://172.31.255.255/', 'https://192.168.1.1/', 'https://169.254.169.254/', 'https://100.64.0.1/', 'https://0.0.0.0/', 'https://[::1]/', 'https://[::]/', 'https://[fd12:3456::1]/', 'https://[fc00::1]/', 'https://[fe80::1]/', 'https://[::ffff:127.0.0.1]/', 'https://[::ffff:a01:203]/', 'https://localhost./',
    // IPv4 inside IPv6: compatible, translated, NAT64, 6to4; site-local; NAT64 for local use; benchmarking.
    'https://[::127.0.0.1]/', 'https://[::ffff:0:7f00:1]/', 'https://[64:ff9b::a00:1]/', 'https://[2002:7f00:1::]/', 'https://[2002:c0a8:101::1]/', 'https://[fec0::1]/', 'https://[64:ff9b:1::1]/', 'https://198.18.0.1/', 'https://198.19.255.255/']) {
    assert.ok(isLocalAddress(host(u)), u);
  }
  for (const u of ['https://example.com/', 'https://8.8.8.8/', 'https://172.32.0.1/', 'https://100.128.0.1/', 'https://11.0.0.1/', 'https://[2001:db8::1]/', 'https://[fc::1]/', 'https://[::ffff:808:808]/', 'https://localhost.example.com/',
    'https://[64:ff9b::808:808]/', 'https://[2002:808:808::]/', 'https://198.20.0.1/', 'https://198.17.255.255/', 'https://[2001:db8::7f00:1]/', 'https://[64:ff9b:2::1]/']) {
    assert.ok(!isLocalAddress(host(u)), u);
  }
  // This machine and a private network are told apart, an IPv4 address inside IPv6 by its IPv4.
  for (const [u, place] of [['https://127.0.0.1/', 'this machine'], ['https://[::ffff:7f00:1]/', 'this machine'], ['https://[2002:7f00:1::]/', 'this machine'], ['https://0.0.0.0/', 'this machine'], ['https://[::]/', 'this machine'], ['https://a.localhost/', 'this machine'], ['https://10.0.0.1/', 'a private network'], ['https://[::a00:1]/', 'a private network'], ['https://169.254.169.254/', 'a private network'], ['https://[fe80::1]/', 'a private network']]) {
    assert.equal(addressPlace(host(u)), place, u);
  }
});

test('helpers: a URL a server names on this machine is fetched only for a server on it too; on a private network, for a server there or on this machine', () => {
  const cases = [
    ['https://127.0.0.1/x', 'https://10.0.0.5/mcp', 'an address on this machine'],
    ['https://localhost:9/x', 'https://192.168.1.2/mcp', 'an address on this machine'],
    ['https://[::1]/x', 'https://example.com/mcp', 'an address on this machine'],
    ['https://10.0.0.6/x', 'https://example.com/mcp', 'an address on a private network'],
    ['https://[fd00::1]/x', 'https://example.com/mcp', 'an address on a private network'],
    ['https://10.0.0.6/x', 'https://10.0.0.5/mcp', undefined],
    ['https://192.168.0.9/x', 'https://127.0.0.1/mcp', undefined],
    ['https://127.0.0.1:9/x', 'https://localhost/mcp', undefined],
    ['https://example.com/x', 'https://127.0.0.1/mcp', undefined],
  ];
  for (const [named, server, why] of cases) assert.equal(notFetchable(named, server), why, `${named} from ${server}`);
});

test('a public server can\'t point auth check at this machine or a private network: named URLs not fetched, redirects not followed (they leave the origin); a local server can', async () => {
  const site = 'https://mcp.example.test';
  // The 401 names metadata on loopback; the issuer is the cloud metadata address.
  const machine = [/an address on this machine$/, /an address a client on another machine can reach/];
  const network = [/an address on a private network$/, /an address a client outside your network can reach/];
  for (const [named, [where, fix]] of [['https://127.0.0.1/admin.json', machine], ['https://[::1]/x', machine], ['https://10.0.0.5/x', network], ['https://localhost:8443/x', machine], ['https://[::ffff:0:a00:5]/x', network]]) {
    const { result: r, calls } = await withFetch(
      (url, init) => (init.method === 'POST' ? unauthorized(named) : new Response(null, { status: 404 })),
      () => authCheck(`${site}/mcp`, 2000),
    );
    assert.ok(!calls.some((c) => c.includes(named)), `not fetched: ${calls}`);
    assert.deepEqual(rules(r), ['auth/discovery:info']);
    assert.match(r.findings[0].detail[0], new RegExp(`: not fetched: ${where.source}`), named);
    assert.match(r.findings[0].fix, fix, named);
  }
  for (const [as, where, reach, who] of [['https://169.254.169.254/latest', 'a private network', 'A client outside that network', 'clients outside your network'], ['https://localhost/as', 'this machine', 'A client on another machine', 'clients on other machines']]) {
    const { result: issuer, calls: issuerCalls } = await withFetch(
      (url, init) => (init.method === 'POST' ? unauthorized(`${site}/prm`) : url === `${site}/prm` ? jsonResponse({ resource: `${site}/mcp`, authorization_servers: [as] }) : new Response(null, { status: 404 })),
      () => authCheck(`${site}/mcp`, 2000),
    );
    assert.ok(!issuerCalls.some((c) => c.startsWith(as.replace(/\/[^/]*$/, ''))), String(issuerCalls));
    assert.deepEqual(rules(issuer), ['auth/server-metadata:info']);
    assert.equal(issuer.findings[0].message, `The authorization server "${as}" is an address on ${where}, so toolmenu didn't fetch its metadata: PKCE and registration weren't checked. ${reach} can't reach it either.`);
    assert.equal(issuer.findings[0].fix, `If ${who} log in, list an authorization server they can reach.`);
  }
  // Redirects: a POST's 307, a GET's 302.
  const { result: moved, calls: movedCalls } = await withFetch(
    (url, init) => {
      if (url === `${site}/mcp`) return redirect(307, 'https://10.1.2.3/internal-rpc');
      if (url.startsWith(`${site}/.well-known/`)) return redirect(302, 'https://localhost/secret.json');
      return new Response(null, { status: 404 });
    },
    () => authCheck(`${site}/mcp`, 2000),
  );
  assert.ok(!movedCalls.some((c) => c.includes('10.1.2.3') || c.includes('localhost')), String(movedCalls));
  assert.match(moved.answers['server/discover'].error, /^a redirect to https:\/\/10\.1\.2\.3\/internal-rpc, not followed: it leaves the origin/);
  // A local server's own metadata, and its local authorization server, are fetched: every test above this one.
  const local = await check(ok);
  assert.deepEqual(rules(local), []);
  assert.ok(local.serverMetadataUrl.startsWith('http://127.0.0.1:'));
});

test('cli: auth check prints text or json, not markdown or github; --timeout is whole milliseconds a timer holds', async () => {
  for (const format of ['markdown', 'github']) {
    const r = await run(['auth', 'check', '--format', format, 'https://mcp.example.test/mcp']);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /auth check prints text or json/);
  }
  for (const timeout of ['1500.5', '2147483648', '0', 'soon']) {
    const r = await run(['auth', 'check', '--timeout', timeout, 'https://mcp.example.test/mcp']);
    assert.equal(r.code, 2, timeout);
    assert.match(r.stderr, /--timeout must be a whole number of milliseconds, from 1 to 2147483647/, timeout);
  }
});

test('cli: auth check refuses a URL with user:password@ in it, however it\'s written, as check_auth does, and never prints it', async () => {
  for (const url of ['https://user:secret@mcp.example.test/mcp', 'https:///user:secret@127.0.0.1:1/mcp', 'https:\\\\user:secret@mcp.example.test/mcp', 'http://user:secret@mcp.example.test/mcp']) {
    const r = await run(['auth', 'check', url]);
    assert.equal(r.code, 2, url);
    assert.match(r.stderr, /Drop the user:password@ part of the URL/, url);
    assert.ok(!r.stdout.includes('secret') && !r.stderr.includes('secret'), url);
  }
  const notUrl = await run(['auth', 'check', 'not a url']);
  assert.equal(notUrl.code, 2);
  assert.match(notUrl.stderr, /isn't a URL/);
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

test('a server that answers 200 with no JSON-RPC response: none with 401, said with what each request got', async () => {
  const server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{}');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const r = await authCheck(`http://127.0.0.1:${server.address().port}/mcp`, 5000);
    assert.deepEqual(rules(r), ['auth/discovery:info']);
    // '{}' isn't a JSON-RPC response: the SDK client stops at discover, and nothing was walked.
    assert.equal(r.probedWith, 'server/discover');
    assert.equal(r.answers['tools/list'], undefined);
    assert.match(r.findings[0].message, /answered server\/discover with HTTP 200 \(no JSON-RPC response\) and initialize with HTTP 200 \(no JSON-RPC response\) without credentials, none with 401, so a client isn't told to log in\.$/);
    assert.match(r.findings[0].fix, /answer requests without credentials with 401 and WWW-Authenticate/);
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
