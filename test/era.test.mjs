// Which clients can reach the server (plan 0.31, phase 1): the raw request helper, the
// era probe (spec/era-coverage, menu/era-variance, server.eras), version and method
// errors (spec/version-error, spec/unknown-method), and a silent server/discover
// (spec/discover-silent), on test/fixtures/era-server.mjs over stdio and HTTP.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { findAnswer, modernRequest, rawHttp, rawStdio, RawProcess } from '../dist/raw.js';
import { discoverSilent, wireProbes, eraDifferences, erasOf, refusal, supportedIn, unstable } from '../dist/era.js';
import { start as startRaw } from './fixtures/raw-http-server.mjs';
import { start as startEra } from './fixtures/era-server.mjs';
import { FIXTURES, run, tempDir, tool } from './helpers.mjs';

const ERA = join(FIXTURES, 'era-server.mjs');
const stdio = (era) => ['--env', `ERA=${era}`, '--', process.execPath, ERA];
const RULES = ['spec/era-coverage', 'menu/era-variance', 'spec/version-error', 'spec/unknown-method', 'spec/discover-silent'];

async function snap(args, opts) {
  const r = await run(['snapshot', '--json', '--timeout', '5000', ...args], opts);
  const out = JSON.parse(r.stdout);
  return { ...r, out, ours: out.findings.filter((f) => RULES.includes(f.rule)) };
}

async function overHttp(era, extra = [], opts) {
  const s = await startEra({ era });
  try {
    const r = await snap([...extra, s.url], opts);
    return { ...r, requests: s.requests };
  } finally {
    await s.close();
  }
}

// --- the raw helper -----------------------------------------------------------------

test('findAnswer: a JSON body, a batch, an event stream; only the response with that id', () => {
  assert.deepEqual(findAnswer('{"jsonrpc":"2.0","id":1,"result":{"a":1}}', 'application/json', 1), { result: { a: 1 } });
  assert.deepEqual(findAnswer('[{"jsonrpc":"2.0","id":2,"result":{}},{"jsonrpc":"2.0","id":1,"error":{"code":-32601}}]', 'application/json', 1), { error: { code: -32601 } });
  const sse = 'event: message\ndata: {"jsonrpc":"2.0","method":"notifications/message","params":{}}\n\nevent: message\ndata: {"jsonrpc":"2.0","id":"p","result":{"ok":true}}\n\n';
  assert.deepEqual(findAnswer(sse, 'text/event-stream', 'p'), { result: { ok: true } });
  assert.equal(findAnswer('{"jsonrpc":"2.0","id":2,"result":{}}', 'application/json', 1), undefined, 'another id');
  assert.deepEqual(findAnswer('{"jsonrpc":"2.0","id":null,"error":{"code":-32600,"message":"Unsupported"}}', 'application/json', 1), { error: { code: -32600, message: 'Unsupported' } }, 'an error with a null id answers a request whose id the server could not read');
  assert.deepEqual(findAnswer('{"jsonrpc":"2.0","error":{"code":-32600,"message":"Unsupported"}}', 'application/json', 1), { error: { code: -32600, message: 'Unsupported' } }, 'an error with no id at all, as subtensor.com sends');
  assert.equal(findAnswer('{"jsonrpc":"2.0","id":null,"result":{}}', 'application/json', 1), undefined, 'a result is never for a null id');
  assert.equal(findAnswer('<html>', 'text/html', 1), undefined);
  assert.equal(findAnswer('{"jsonrpc":"2.0","id":1,"method":"x"}', 'application/json', 1), undefined, 'a request with that id is not an answer');
});

test('modernRequest: the version, client and capabilities in _meta', () => {
  const r = modernRequest(7, 'tools/list', '1900-01-01');
  assert.equal(r.params._meta['io.modelcontextprotocol/protocolVersion'], '1900-01-01');
  assert.equal(r.params._meta['io.modelcontextprotocol/clientInfo'].name, 'toolmenu');
  assert.deepEqual(r.params._meta['io.modelcontextprotocol/clientCapabilities'], {});
});

test('rawHttp: against raw-http-server, --header values sent, the answer read, no redirect followed', async () => {
  const s = await startRaw({ requireAuth: true });
  try {
    const target = { kind: 'http', url: s.url };
    const init = { id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } } };
    const refused = await rawHttp(target, init, { timeoutMs: 5000 });
    assert.equal(refused.status, 401);
    assert.equal(refused.none, 'body', 'a 401 body with no JSON-RPC answer');
    const answered = await rawHttp({ ...target, headers: { Authorization: 'Bearer anything' } }, init, { timeoutMs: 5000 });
    assert.equal(answered.status, 200);
    assert.equal(answered.result.protocolVersion, '2025-11-25');
  } finally {
    await s.close();
  }
  const r = createServer((req, res) => res.writeHead(307, { location: 'http://127.0.0.1:9/elsewhere' }).end()).listen(0, '127.0.0.1');
  await new Promise((ok) => r.once('listening', ok));
  try {
    const a = await rawHttp({ kind: 'http', url: `http://127.0.0.1:${r.address().port}/mcp`, headers: { Authorization: 'Bearer secret' } }, { id: 1, method: 'ping' }, { timeoutMs: 5000 });
    assert.equal(a.status, 307);
    assert.equal(a.none, 'redirect');
  } finally {
    await new Promise((ok) => r.close(ok));
  }
});

test('rawHttp: a server that never answers is a timeout, not an error', async () => {
  const r = createServer(() => {}).listen(0, '127.0.0.1');
  await new Promise((ok) => r.once('listening', ok));
  try {
    const a = await rawHttp({ kind: 'http', url: `http://127.0.0.1:${r.address().port}/mcp` }, { id: 1, method: 'ping' }, { timeoutMs: 300 });
    assert.equal(a.none, 'timeout');
  } finally {
    r.closeAllConnections();
    await new Promise((ok) => r.close(ok));
  }
});

test('rawHttp: an event stream that stays open after the answer is read up to the answer, not to the timeout', async () => {
  const r = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('event: message\ndata: {"jsonrpc":"2.0","id":1,"error":{"code":-32601,"message":"Method not found"}}\n\n');
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => r.once('listening', ok));
  try {
    const started = Date.now();
    const a = await rawHttp({ kind: 'http', url: `http://127.0.0.1:${r.address().port}/mcp` }, { id: 1, method: 'x' }, { timeoutMs: 5000 });
    assert.equal(a.error?.code, -32601);
    assert.ok(Date.now() - started < 4000, 'did not wait for the timeout');
  } finally {
    r.closeAllConnections();
    await new Promise((ok) => r.close(ok));
  }
});

test('rawStdio: against raw-server, on its own process; a command that does not start is no answer', async () => {
  const a = await rawStdio({ kind: 'stdio', command: process.execPath, args: [join(FIXTURES, 'raw-server.mjs')], env: { FIXTURE: 'smells' } }, { id: 'x', method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } } }, 5000);
  assert.equal(typeof a.result?.protocolVersion, 'string');
  const unknown = await rawStdio({ kind: 'stdio', command: process.execPath, args: [join(FIXTURES, 'raw-server.mjs')] }, { id: 2, method: 'toolmenu/probe-unknown' }, 5000);
  assert.equal(unknown.error?.code, -32601);
  const none = await rawStdio({ kind: 'stdio', command: join(tempDir(), 'no-such-server'), args: [] }, { id: 1, method: 'ping' }, 2000);
  assert.ok(none.none, 'no answer');
});

test('RawProcess: an error with a null id answers what is waiting (stdio), as over HTTP', async () => {
  const script = "require('readline').createInterface({input:process.stdin}).on('line',(l)=>{const m=JSON.parse(l);process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32600,message:'bad'}})+'\\n')})";
  const started = Date.now();
  const a = await rawStdio({ kind: 'stdio', command: process.execPath, args: ['-e', script] }, { id: 'x', method: 'tools/list' }, 5000);
  assert.equal(a.error?.code, -32600);
  assert.ok(Date.now() - started < 4000, 'not a timeout');
});

// --- the era helpers ----------------------------------------------------------------

test('refusal: a JSON-RPC error to initialize, or an HTTP 400; access and load are not refusals', () => {
  const protocolError = Object.assign(new Error('Unsupported'), { code: -32022, data: { supported: ['2026-07-28'] } });
  assert.deepEqual(refusal(Object.assign(new Error('wrapped'), { cause: protocolError })), { code: -32022, message: 'Unsupported', supported: ['2026-07-28'] });
  class SdkHttpError extends Error {}
  const http = (status, text) => Object.assign(new SdkHttpError('http'), { code: 'CLIENT_HTTP_NOT_IMPLEMENTED', data: { status, text } });
  assert.deepEqual(refusal(http(400, '{"jsonrpc":"2.0","id":0,"error":{"code":-32022,"message":"no","data":{"supported":["2026-07-28"]}}}')), { code: -32022, message: 'no', supported: ['2026-07-28'], status: 400 });
  assert.deepEqual(refusal(http(400, 'Bad Request')), { status: 400, message: 'Bad Request' });
  assert.equal(refusal(http(401, '')), undefined);
  assert.equal(refusal(http(503, '')), undefined);
  assert.equal(refusal(http(503, '{"jsonrpc":"2.0","id":0,"error":{"code":-32603,"message":"Service temporarily unavailable"}}')), undefined, 'a 5xx with a JSON-RPC body is load, not a refusal');
  assert.equal(refusal(http(401, '{"jsonrpc":"2.0","id":0,"error":{"code":-32001,"message":"Unauthorized"}}')), undefined, 'a 401 with a JSON-RPC body is access, not a refusal');
  assert.equal(refusal(http(429, '{"jsonrpc":"2.0","id":0,"error":{"code":-32000,"message":"slow down"}}')), undefined);
  assert.deepEqual(refusal(http(500, '{"jsonrpc":"2.0","id":0,"error":{"code":-32022,"message":"no","data":{"supported":["2026-07-28"]}}}')), { code: -32022, message: 'no', supported: ['2026-07-28'], status: 500 }, 'a body that is about the version is a refusal whatever the status');
  assert.equal(refusal(http(401, '{"jsonrpc":"2.0","id":0,"error":{"code":-32001,"message":"no","data":{"supported":["Bearer"]}}}')), undefined, 'a supported list that is not versions is not about the version');
  assert.equal(refusal(new Error('Request timed out')), undefined);
});

test('supportedIn: data.supported, else the dates the message names', () => {
  assert.deepEqual(supportedIn({ supported: ['2026-07-28'] }, ''), ['2026-07-28']);
  assert.deepEqual(supportedIn(undefined, 'Supported versions: 2026-07-28, 2027-03-30'), ['2026-07-28', '2027-03-30']);
  assert.equal(supportedIn({ supported: [] }, 'No.'), undefined);
  assert.equal(supportedIn(undefined, 'Unsupported protocol version: 2025-11-25'), undefined, 'the version asked for, echoed, is not one supported');
  assert.deepEqual(supportedIn(undefined, 'Unsupported protocol version: 2025-11-25 (supported: 2026-07-28)'), ['2026-07-28']);
});

test('eraDifferences: a root $schema is not a difference; a description is; one-era tools are listed apart', () => {
  const a = tool('a');
  const withDialect = { ...a, inputSchema: { $schema: 'https://json-schema.org/draft/2020-12/schema', ...a.inputSchema } };
  const b = tool('b');
  const b2 = { ...b, description: 'Something else.' };
  const d = eraDifferences([withDialect, b, tool('only_modern')], [a, b2, tool('only_legacy')]);
  assert.deepEqual(d.differ, [{ tool: 'b', fields: ['description'] }]);
  assert.deepEqual(d.onlyModern, ['only_modern']);
  assert.deepEqual(d.onlyLegacy, ['only_legacy']);
  assert.equal(unstable([a], [withDialect]), false);
  assert.equal(unstable([b], [b2]), true);
  assert.deepEqual(erasOf('2026-07-28', { version: '2025-11-25', tools: [] }), ['2025-11-25', '2026-07-28']);
  assert.deepEqual(erasOf('2026-07-28', { refused: { message: 'no' } }), ['2026-07-28']);
  assert.equal(erasOf('2026-07-28', { unknown: 'timeout' }), undefined);
});

test('version and method rules: nothing said when the control tools/list got no result', async () => {
  const { versionError, unknownMethod } = await import('../dist/rules/era.js');
  const ctx = (control) => ({ menu: { tools: [] }, pages: [], capabilities: {}, usedAuth: false, transport: 'stdio', protocolVersion: '2026-07-28', wireProbes: { control, version: { result: { tools: [] } }, method: { result: {} } } });
  assert.deepEqual(versionError.run(ctx({ error: { code: -32002, message: 'Server is not initialized' } })), []);
  assert.deepEqual(unknownMethod.run(ctx({ none: 'timeout' })), []);
  assert.equal(versionError.run(ctx({ result: { tools: [] } })).length, 1, 'with the control answered, the same answers are findings');
  assert.equal(unknownMethod.run(ctx({ result: { tools: [] } })).length, 1);
});

// --- snapshot, over stdio and HTTP --------------------------------------------------

for (const transport of ['stdio', 'http']) {
  const snapshotOf = (era, extra = []) => (transport === 'stdio' ? snap([...extra, ...stdio(era)]) : overHttp(era, extra));

  test(`${transport}: a dual-era server with one menu: no finding, both eras in the menu file, the report line`, async () => {
    const dir = tempDir();
    const r = transport === 'stdio'
      ? await run(['snapshot', '--timeout', '5000', '--out', join(dir, 'menu.json'), ...stdio('dual')])
      : await (async () => {
          const s = await startEra({ era: 'dual' });
          try {
            return await run(['snapshot', '--timeout', '5000', '--out', join(dir, 'menu.json'), s.url]);
          } finally {
            await s.close();
          }
        })();
    assert.match(r.stdout, /reachable by: 2025 and 2026 clients\n/);
    for (const rule of RULES) assert.doesNotMatch(r.stdout, new RegExp(rule));
    const menu = JSON.parse(readFileSync(join(dir, 'menu.json'), 'utf8'));
    assert.deepEqual(menu.server.eras, ['2025-11-25', '2026-07-28']);
  });

  if (transport === 'http') {
    test('http: the 2025 probe does not make later connections in the run start on 2025', async () => {
      const r = await overHttp('dual');
      assert.equal(r.requests.filter((q) => q.method === 'initialize').length, 1, 'only the era probe sends initialize');
    });
  }

  test(`${transport}: menu/era-variance on a tool defined differently; quiet on a $schema-only difference and a one-era tool`, async () => {
    const r = await snapshotOf('differ');
    assert.equal(r.ours.length, 1);
    const [f] = r.ours;
    assert.equal(f.rule, 'menu/era-variance');
    assert.equal(f.severity, 'warn');
    assert.equal(f.tool, 'get_note');
    assert.match(f.message, /listed on both protocols but defined differently/);
    assert.deepEqual(f.detail, ['get_note: description differs']);
    assert.match(f.fix, /Build each tool once/);
    assert.match(r.out.reach, /only on 2026: trigger_event/);
  });

  test(`${transport}: menu/era-variance stays quiet when the 2025 menu doesn't hold still`, async () => {
    const r = await snapshotOf('unstable');
    assert.deepEqual(r.ours, []);
  });

  test(`${transport}: spec/era-coverage on a modern-only server, with and without the versions named`, async () => {
    const named = await snapshotOf('modern-only');
    assert.equal(named.ours.length, 1);
    assert.equal(named.ours[0].rule, 'spec/era-coverage');
    assert.equal(named.ours[0].severity, 'warn');
    assert.match(named.ours[0].message, /refused the 2025 handshake: initialize in protocol 2025-11-25 got “Unsupported protocol version: 2025-11-25” \(-32022/);
    assert.match(named.ours[0].message, /The error names 2026-07-28/);
    assert.match(named.ours[0].fix, /Serve initialize as well as server\/discover/);
    assert.deepEqual(named.out.server.eras, ['2026-07-28']);
    assert.match(named.out.reach, /2026 clients only/);
    const bare = await snapshotOf('modern-only-bare');
    assert.equal(bare.ours[0].rule, 'spec/era-coverage');
    assert.equal(bare.ours[0].severity, 'warn');
    assert.match(bare.ours[0].message, /SHOULD do \(-32022 with data\.supported\)/);
    const echo = await snapshotOf('modern-only-echo');
    assert.equal(echo.ours[0].rule, 'spec/era-coverage');
    assert.match(echo.ours[0].message, /SHOULD do/, 'the version asked for, echoed in the message, is not a version named');
    assert.match(echo.ours[0].fix, /data: \{ supported: \["2026-07-28"\] \}/);
    assert.doesNotMatch(echo.out.reach, /names/);
    assert.match(bare.ours[0].fix, /data: \{ supported: \["2026-07-28"\] \}/);
  });

  test(`${transport}: spec/version-error on -32602, and on -32022 without data.supported`, async () => {
    const wrongCode = await snapshotOf('version-32602');
    assert.equal(wrongCode.ours.length, 1);
    assert.equal(wrongCode.ours[0].rule, 'spec/version-error');
    assert.equal(wrongCode.ours[0].severity, 'error');
    assert.match(wrongCode.ours[0].message, /got error -32602 \(“Invalid params: protocol version”\), not -32022 UnsupportedProtocolVersion/);
    assert.match(wrongCode.ours[0].message, /falls back to initialize/);
    assert.match(wrongCode.ours[0].fix, /-32022 UnsupportedProtocolVersion and data: \{ supported: \["2026-07-28"\], requested \}/);
    const bare = await snapshotOf('version-bare');
    assert.equal(bare.ours[0].rule, 'spec/version-error');
    assert.equal(bare.ours[0].severity, 'error');
    assert.match(bare.ours[0].message, /its -32022 has no data\.supported list/);
    assert.match(bare.ours[0].fix, /-32022 UnsupportedProtocolVersion and data/);
    const nullId = await snapshotOf('version-nullid');
    assert.equal(nullId.ours[0].rule, 'spec/version-error');
    assert.match(nullId.ours[0].message, /it got error -32600 \(“Unsupported version 1900-01-01”\)/, 'an error with a null id is the answer, over stdio as over HTTP');
  });

  test(`${transport}: spec/unknown-method when an unknown method gets a result`, async () => {
    const r = await snapshotOf('unknown-200');
    assert.equal(r.ours.length, 1);
    assert.equal(r.ours[0].rule, 'spec/unknown-method');
    assert.equal(r.ours[0].severity, 'error');
    assert.match(r.ours[0].message, /toolmenu\/probe-unknown, in 2026-07-28\) wasn't answered as the spec says: it got a result/);
    if (transport === 'http') assert.match(r.ours[0].message, /over HTTP the status was 200, not 404/);
    assert.match(r.ours[0].fix, /-32601 Method not found/);
  });

  test(`${transport}: --protocol pinned: no era, version or method probe, and no reach line`, async () => {
    const r = await snapshotOf('version-32602', ['--protocol', 'modern']);
    assert.deepEqual(r.ours, []);
    assert.equal(r.out.reach, undefined);
    assert.equal(r.out.server.eras, undefined);
    if (transport === 'http') {
      assert.ok(!r.requests.some((q) => q.method === 'initialize'), 'no 2025 handshake');
      assert.ok(!r.requests.some((q) => q.version === '1900-01-01' || q.method === 'toolmenu/probe-unknown'), 'no protocol probe');
    }
  });
}

test('http: spec/version-error when the -32022 comes with HTTP 200; the header and _meta agree', async () => {
  const r = await overHttp('version-200');
  assert.equal(r.ours.length, 1);
  assert.equal(r.ours[0].rule, 'spec/version-error');
  assert.match(r.ours[0].message, /over HTTP the status was 200, not 400/);
  assert.equal(r.ours[0].severity, 'error');
  assert.match(r.ours[0].message, /MUST answer an unsupported version with 400/);
  assert.match(r.ours[0].fix, /with HTTP 400/);
  const probe = r.requests.find((q) => q.version === '1900-01-01');
  assert.equal(probe.header, '1900-01-01');
});

test('http: spec/unknown-method when -32601 comes with HTTP 200: the status is the finding, the code is right', async () => {
  const r = await overHttp('unknown-status');
  assert.equal(r.ours.length, 1);
  assert.equal(r.ours[0].rule, 'spec/unknown-method');
  assert.equal(r.ours[0].severity, 'error');
  assert.match(r.ours[0].fix, /-32601 Method not found and HTTP 404/);
  assert.match(r.ours[0].message, /wasn't answered as the spec says: over HTTP the status was 200, not 404\. The JSON-RPC error is right; the status isn't/);
  assert.match(r.ours[0].message, /MUST answer an unknown method with 404 and -32601/);
  assert.doesNotMatch(r.ours[0].message, /can't tell that apart/);
});

test('http: spec/version-error on a plain-text 400 (no -32022), saying what came back', async () => {
  const r = await overHttp('version-text');
  assert.equal(r.ours.length, 1);
  assert.equal(r.ours[0].rule, 'spec/version-error');
  assert.equal(r.ours[0].severity, 'error');
  assert.match(r.ours[0].message, /it got HTTP 400 with no JSON-RPC answer in its body \(text\/plain; charset=utf-8\), not -32022/);
  assert.match(r.ours[0].fix, /with HTTP 400/);
});

test('http: rules off: no probe for them', async () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'toolmenu.config.json'), JSON.stringify({ rules: { 'spec/era-coverage': 'off', 'menu/era-variance': 'off', 'spec/version-error': 'off' } }));
  const r = await overHttp('dual', [], { cwd: dir });
  assert.ok(!r.requests.some((q) => q.method === 'initialize'), 'no 2025 handshake with both era rules off');
  assert.ok(!r.requests.some((q) => q.version === '1900-01-01'), 'no version probe with its rule off');
  assert.ok(r.requests.some((q) => q.method === 'toolmenu/probe-unknown'), 'the method probe still runs');
});

test('stdio: spec/discover-silent on a 2025 server that never answers server/discover; quiet on one that refuses it', async () => {
  const silent = await snap(['--timeout', '3000', ...stdio('silent')]);
  assert.equal(silent.ours.length, 1);
  const [f] = silent.ours;
  assert.equal(f.rule, 'spec/discover-silent');
  assert.equal(f.severity, 'warn');
  assert.match(f.message, /server\/discover went unanswered: toolmenu waited for it until its --timeout \(3 s\) ran out/);
  assert.match(f.message, /60 s unless set/);
  assert.match(f.fix, /-32601 Method not found/);
  const refusing = await snap(['--timeout', '3000', ...stdio('legacy')]);
  assert.deepEqual(refusing.ours, []);
  assert.equal(refusing.out.reach, undefined, 'no era probe on a 2025 server');
});

test('http: spec/era-coverage stays quiet on a 503 or 401 to initialize, whatever the body; the reach is unknown', async () => {
  for (const era of ['init-503', 'init-401']) {
    const r = await overHttp(era);
    assert.deepEqual(r.ours, [], era);
    assert.match(r.out.reach, /reachable by 2025 clients: unknown/, era);
    assert.equal(r.out.server.eras, undefined, era);
  }
});

test('http: version and method probes answered 503 say nothing', async () => {
  const r = await overHttp('probes-503');
  assert.deepEqual(r.ours, []);
});

test('stdio: a version request and an unknown method left unanswered say nothing (a fresh process may still be starting)', async () => {
  // The probes do run: the control is answered, the other two are not.
  const w = await wireProbes({ kind: 'stdio', command: process.execPath, args: [ERA], env: { ERA: 'version-silent' } }, 2000, { version: true, method: true });
  assert.ok(w.control?.result, 'control answered');
  assert.equal(w.version?.none, 'timeout');
  assert.equal(w.method?.none, 'timeout');
  const r = await snap(['--timeout', '3000', ...stdio('version-silent')]);
  assert.deepEqual(r.ours, []);
});

test('stdio: menu/era-variance stays quiet when the menu differs per process (--processes 1 and 2), or the 2026 menu between lists', async () => {
  const one = await snap(['--processes', '1', ...stdio('pid')]);
  assert.deepEqual(one.ours, [], 'no second process to tell a per-process difference from a per-protocol one');
  const two = await snap(stdio('pid'));
  assert.deepEqual(two.ours, []);
  assert.ok(two.out.findings.some((f) => f.rule === 'menu/process-variance'), 'the per-process rule speaks');
  const main = await snap(stdio('main-unstable'));
  assert.deepEqual(main.ours, []);
  assert.ok(main.out.findings.some((f) => f.rule === 'menu/nondeterministic'));
});

test('http: a --header MCP-Protocol-Version or Mcp-Method does not change what the probes send', async () => {
  const r = await overHttp('version-200', ['--header', 'MCP-Protocol-Version: 2025-11-25', '--header', 'Mcp-Method: ping']);
  const probe = r.requests.find((q) => q.version === '1900-01-01');
  assert.equal(probe.header, '1900-01-01');
  assert.equal(probe.methodHeader, 'tools/list');
  assert.equal(r.requests.find((q) => q.method === 'toolmenu/probe-unknown').methodHeader, 'toolmenu/probe-unknown');
});

test('RawProcess: a null-id error after a request timed out is put down to no one, not to the next request', async () => {
  const script = `require('readline').createInterface({input:process.stdin}).on('line',(l)=>{const m=JSON.parse(l);const out=(o,ms)=>setTimeout(()=>process.stdout.write(JSON.stringify(o)+'\\n'),ms);if(m.id==='v')out({jsonrpc:'2.0',id:null,error:{code:-32600,message:'late version'}},1500);else if(m.id==='c')out({jsonrpc:'2.0',id:'c',result:{tools:[]}},0);else out({jsonrpc:'2.0',id:m.id,error:{code:-32601,message:'Method not found'}},800)})`;
  const p = await RawProcess.start({ kind: 'stdio', command: process.execPath, args: ['-e', script] });
  try {
    assert.equal((await p.request({ id: 'v', method: 'tools/list' }, 1000)).none, 'timeout');
    assert.ok((await p.request({ id: 'c', method: 'tools/list' }, 3000)).result);
    const m = await p.request({ id: 'm', method: 'toolmenu/probe-unknown' }, 3000);
    assert.equal(m.error?.code, -32601, 'the method probe keeps its own answer');
    assert.equal(p.unattributed, 1);
  } finally {
    await p.close();
  }
});

test('http: a -32022 naming the supported versions is a refusal even with HTTP 500', async () => {
  const r = await overHttp('init-500-version');
  assert.equal(r.ours.length, 1);
  assert.equal(r.ours[0].rule, 'spec/era-coverage');
  assert.match(r.ours[0].message, /\(-32022, HTTP 500\)/);
});

test('discoverSilent: an error with no id while server/discover and initialize both wait is not silence', async () => {
  // Reads both lines, then answers: a null-id error first (whose is it?), initialize second.
  const script = `let n=0;require('readline').createInterface({input:process.stdin}).on('line',(l)=>{const m=JSON.parse(l);if(++n<2)return;setTimeout(()=>{process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32600,message:'bad'}})+'\\n');process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:'toolmenu-initialize',result:{protocolVersion:'2025-11-25',capabilities:{},serverInfo:{name:'x',version:'1'}}})+'\\n')},100)})`;
  assert.equal(await discoverSilent({ kind: 'stdio', command: process.execPath, args: ['-e', script] }, 3000), false);
  // The same server without the null-id error: silence.
  const quiet = script.replace("process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32600,message:'bad'}})+'\\n');", '');
  assert.equal(await discoverSilent({ kind: 'stdio', command: process.execPath, args: ['-e', quiet] }, 3000), true);
});

test('stdio: spec/discover-silent stays quiet when server/discover gets an error with a null id', async () => {
  const r = await snap(['--timeout', '3000', ...stdio('discover-nullid')]);
  assert.deepEqual(r.ours, []);
});

test('the official SDK server (dual-era by default): none of these findings', async () => {
  const r = await snap(['--', process.execPath, join(FIXTURES, 'sdk-server.mjs')]);
  assert.deepEqual(r.ours, []);
  assert.deepEqual(r.out.server.eras, ['2025-11-25', '2026-07-28']);
  const legacyOnly = await snap(['--env', 'LEGACY=1', '--', process.execPath, join(FIXTURES, 'sdk-server.mjs')]);
  assert.deepEqual(legacyOnly.ours, []);
});
