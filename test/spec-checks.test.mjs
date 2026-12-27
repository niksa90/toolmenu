// Phase 3 of plan 0.31, cheaper spec checks: error codes (spec/error-code), cacheScope on
// every page (spec/cache-scope-pages), secrets in x-mcp-header (spec/x-mcp-header-secret),
// -32020 on the SDK client's own calls (session/header-mismatch), exit when stdin closes
// (spec/stdin-exit), and capabilities remembered across requests (spec/capability-inferred).
// Most cases run on test/fixtures/modern-server.mjs, a hand-rolled 2026-07-28 stdio server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { FIXTURES, run } from './helpers.mjs';

const MODERN = join(FIXTURES, 'modern-server.mjs');

/** snapshot --json on modern-server.mjs with CASE=kase; `rule`'s findings. */
async function snap(kase, rule, args = []) {
  const r = await run(['snapshot', '--json', '--no-write', '--timeout', '5000', '--processes', '1', ...args, '--env', `CASE=${kase}`, '--', process.execPath, MODERN]);
  const out = JSON.parse(r.stdout);
  return { ...r, out, ours: out.findings.filter((f) => f.rule === rule) };
}

// --- 3b: cacheScope on every page ----------------------------------------------------

test('spec/cache-scope-pages: tools/list pages with different cacheScope values are an error that names the pages', async () => {
  const { ours } = await snap('pages-scope', 'spec/cache-scope-pages');
  assert.equal(ours.length, 1);
  assert.equal(ours[0].severity, 'error');
  assert.equal(ours[0].message, 'tools/list\'s 2 pages carry different cacheScope values: "private" on page 1; "public" on page 2. Servers MUST apply the same cacheScope to all pages of a list, so a client can cache the list as one. A shared cache may serve the "public" pages to other callers while the rest stay private to this one.');
  assert.equal(ours[0].fix, 'Set one cacheScope for the whole tools/list result and send it on every page: "private" if any page depends on the caller.');
});

test('spec/cache-scope-pages: resources/list pages too; the same value on every page, or one page, stays quiet', async () => {
  const resources = await snap('resources-scope', 'spec/cache-scope-pages', ['--lists', 'resources']);
  assert.equal(resources.ours.length, 1);
  assert.match(resources.ours[0].message, /^resources\/list's 2 pages carry different cacheScope values: "public" on page 1; "private" on page 2\./);
  // Both resources are read, not only the last page's (the SDK client walks the pages itself).
  assert.equal(resources.out.resources, 2);
  assert.deepEqual((await snap('pages-same', 'spec/cache-scope-pages')).ours, []);
  assert.deepEqual((await snap('clean', 'spec/cache-scope-pages', ['--lists', 'resources'])).ours, []);
});

// --- who the SDK client's rejection reaches -------------------------------------------

test('spec/schema: a 2026-07-28-only server without resultType fails every SDK client: the 2025 handshake is refused', async () => {
  const { ours } = await snap('no-result-type', 'spec/schema');
  assert.equal(ours.length, 1);
  assert.equal(ours[0].severity, 'error');
  assert.equal(ours[0].message, "The tools/list result doesn't match the official 2026-07-28 schema, and the official MCP SDK client rejects it, so clients built on it list no tools.");
  assert.match(ours[0].detail.join('\n'), /required property 'resultType'/);
});

test('spec/schema: a server that also speaks 2025 fails only the clients that negotiate 2026-07-28, and the 2025 menu is counted', async () => {
  const { ours } = await snap('dual-no-result-type', 'spec/schema');
  assert.equal(ours.length, 1);
  assert.equal(ours[0].message, "The tools/list result doesn't match the official 2026-07-28 schema, and the official MCP SDK client rejects it, so clients built on it that negotiate 2026-07-28 (versionNegotiation 'auto' or a pin; on the SDK's default, the 2025 handshake, this server listed 2 tools) list no tools.");
});

test('the SDK rejection is narrowed only for its one-line resultType errors, and the 2025 clause only for a menu it took', async () => {
  const { rejectedForResultType, legacyListed, sdkClients } = await import('../dist/rules/spec.js');
  assert.ok(rejectedForResultType('2026-07-28', 'Invalid result for tools/list: missing required resultType — servers implementing protocol revision 2026-07-28 MUST include it'));
  assert.ok(rejectedForResultType('2026-07-28', "Unsupported result type 'done' for resources/read"));
  assert.ok(!rejectedForResultType('2025-11-25', 'Invalid result for tools/list: missing required resultType'), '2025: not a 2026-07-28 field');
  assert.ok(!rejectedForResultType('2026-07-28', 'Invalid result for tools/list: [\n  { "path": ["resultType"] },\n  { "path": ["tools", 0, "inputSchema"] }\n]'), 'an issue list may name more');
  assert.equal(legacyListed({ legacyEra: { version: '2025-11-25', tools: [] } }), undefined, 'an empty 2025 menu');
  assert.equal(legacyListed({ legacyEra: { version: '2025-11-25', tools: [{}], sdkRejected: 'Invalid result' } }), undefined, 'one the SDK refused');
  assert.equal(legacyListed({ legacyEra: { version: '2025-11-25', tools: [{}] } }), 1);
  assert.equal(sdkClients(true, 1), "clients built on it that negotiate 2026-07-28 (versionNegotiation 'auto' or a pin; on the SDK's default, the 2025 handshake, this server listed 1 tool)");
  assert.equal(sdkClients(false, 1), 'clients built on it');
  const { narrowed } = await import('../dist/rules/spec.js');
  assert.equal(narrowed({ legacyEra: { refused: { code: -32022, message: 'Unsupported protocol version' } } }, true), false, '2025 refused: every client fails');
  assert.equal(narrowed({ legacyEra: { version: '2025-11-25', tools: [{}], sdkRejected: 'Invalid result' } }, true), false, '2025 menu refused by the SDK: every client fails');
  assert.equal(narrowed({}, true), false, 'no 2025 attempt: nothing seen, nothing narrowed');
  assert.equal(narrowed({ legacyEra: { unknown: 'timed out' } }, true), false, 'an inconclusive 2025 attempt');
  assert.equal(narrowed({ legacyEra: { version: '2025-11-25', tools: [{}] } }, true), true);
  assert.equal(narrowed({ legacyEra: { version: '2025-11-25', tools: [{}] } }, false), false);
});

test('spec/schema: a 2026-07-28 rejection over something every revision requires stays unnarrowed', async () => {
  const { ours } = await snap('no-input-schema', 'spec/schema');
  assert.equal(ours.length, 1);
  assert.equal(ours[0].message, "The tools/list result doesn't match the official 2026-07-28 schema, and the official MCP SDK client rejects it, so clients built on it list no tools.");
});

// --- 3a: the error-code policy --------------------------------------------------------

test('checkCode: retired codes, the spec\'s own range, a declared extension\'s codes, and 2025', async () => {
  const { checkCode } = await import('../dist/error-codes.js');
  assert.match(checkCode(-32002, 'modern').instead, /^-32602/);
  assert.ok(checkCode(-32042, 'modern'));
  assert.equal(checkCode(-32002, 'legacy'), undefined, '2025 still has -32002');
  for (const ok of [-32020, -32021, -32022, -32600, -32601, -32602, -32603, -32700, -32000, -32019, -32100, -1, 404]) assert.equal(checkCode(ok, 'modern'), undefined, String(ok));
  assert.match(checkCode(-32099, 'modern').why, /reserves for its own codes/);
  assert.match(checkCode(-32023, 'modern').why, /^is io\.modelcontextprotocol\/events's NotFound, but the server doesn't declare that extension/);
  assert.equal(checkCode(-32027, 'modern', ['io.modelcontextprotocol/events']), undefined);
  assert.equal(checkCode('-32002', 'modern'), undefined, 'not a number: not the server\'s JSON-RPC code');
});

test('spec/error-code (snapshot): codes from the lists and resource reads, each said once with where', async () => {
  const { ours } = await snap('codes', 'spec/error-code', ['--lists', 'prompts,resources', '--read-resources']);
  assert.equal(ours.length, 1);
  assert.equal(ours[0].severity, 'error');
  assert.equal(ours[0].message, "The server answered with 2 error codes 2026-07-28 doesn't allow: -32050 (prompts/list) is in -32020 to -32099, which the spec reserves for its own codes, and the spec defines no such code. And 1 more, in the detail.");
  assert.deepEqual(ours[0].detail.map((l) => l.split(' ')[0]), ['-32050', '-32002']);
  assert.match(ours[0].detail[1], /send -32602 \(Invalid params\), which replaced it$/);
  assert.match(ours[0].fix, /^Send a code the spec defines for the case \(https:\/\/modelcontextprotocol\.io\/specification\/2026-07-28\/basic\/index\)/);
  assert.deepEqual((await snap('clean', 'spec/error-code', ['--lists', 'prompts,resources', '--read-resources'])).ours, []);
});

/** session --json with one get_note call on modern-server.mjs with CASE=kase. */
async function callNote(kase) {
  const { tempDir } = await import('./helpers.mjs');
  const { writeFileSync } = await import('node:fs');
  const dir = tempDir();
  const scenario = join(dir, 'get.yml');
  writeFileSync(scenario, 'steps:\n  - call: get_note\n    args: { note_id: "n1" }\n');
  const r = await run(['session', '--json', '--processes', '1', '--timeout', '5000', '--scenario', scenario, '--env', `CASE=${kase}`, '--', process.execPath, MODERN], { cwd: dir });
  return JSON.parse(r.stdout).findings;
}

test('spec/error-code (session): a call\'s code, at its step; an undeclared extension\'s code too, a declared one\'s not', async () => {
  const codes = (await callNote('codes')).filter((f) => f.rule === 'spec/error-code');
  assert.deepEqual(codes.map((f) => [f.severity, f.step]), [['error', 1]]);
  assert.match(codes[0].message, /^The server answered with an error code 2026-07-28 doesn't allow: -32042 \(tools\/call get_note\) is URL elicitation required \(2025-11-25 only\), which 2026-07-28 implementations MUST NOT send: send an input_required result/);
  const undeclared = (await callNote('events-undeclared')).filter((f) => f.rule === 'spec/error-code');
  assert.equal(undeclared.length, 1);
  assert.match(undeclared[0].fix, /If the server implements io\.modelcontextprotocol\/events, declare it in capabilities\.extensions instead: its codes are then allowed\.$/);
  assert.deepEqual((await callNote('events-declared')).filter((f) => f.rule === 'spec/error-code'), []);
});

test('spec/error-code reads the code the server sent: -32002 with data.uri, which the SDK client reads as -32602', async () => {
  const session = (await callNote('codes-uri')).filter((f) => f.rule === 'spec/error-code');
  assert.deepEqual(session.map((f) => [f.severity, f.step]), [['error', 1]]);
  assert.match(session[0].message, /^The server answered with an error code 2026-07-28 doesn't allow: -32002 \(tools\/call get_note\) is resource not found/);
  const { ours } = await snap('codes-uri', 'spec/error-code', ['--lists', 'resources', '--read-resources']);
  assert.match(ours[0]?.message ?? '', /-32002 \(resources\/read note:\/\/1\)/);
});

// --- 3c: x-mcp-header on secrets ------------------------------------------------------

test('secretParam: names that read as secrets or PII, and the ones that only look like it', async () => {
  const { secretParam } = await import('../dist/words.js');
  for (const [name, what] of [['password', 'a password'], ['db_passwd', 'a password'], ['client_secret', 'a secret'], ['api_key', 'an API key'], ['apiKey', 'an API key'], ['APIKEY', 'an API key'], ['access_token', 'a token'], ['authorization', 'a credential'], ['credentials', 'a credential'], ['ssn', 'a social security number']]) {
    assert.equal(secretParam(name), what, name);
  }
  for (const name of ['page_token', 'nextToken', 'max_tokens', 'token_count', 'secret_name', 'secretId', 'api_key_id', 'region', 'tokenizer', 'author']) assert.equal(secretParam(name), undefined, name);
  assert.equal(secretParam('contact', 'email'), 'an email address (format: email)');
});

test('spec/x-mcp-header-secret: a secret-named parameter with x-mcp-header is a warning, unsure, one per tool; look-alikes stay quiet', async () => {
  const r = await run(['snapshot', '--json', '--no-write', '--processes', '1', '--env', 'HEADERS=secret', '--', process.execPath, join(FIXTURES, 'header-server.mjs')]);
  const ours = JSON.parse(r.stdout).findings.filter((f) => f.rule === 'spec/x-mcp-header-secret');
  assert.deepEqual(ours.map((f) => [f.tool, f.severity, f.confidence]), [['header_api_key', 'warn', 'unsure'], ['header_two_secrets', 'warn', 'unsure']]);
  assert.equal(ours[0].message, 'header_api_key\'s api_key reads as an API key and carries x-mcp-header ("Api-Key"), so over HTTP its value travels in the Mcp-Param-Api-Key header, where proxies, load balancers and their logs see it. The spec says servers SHOULD NOT mark sensitive parameters (passwords, API keys, tokens, PII) with x-mcp-header. Read from the name: check it holds what it says.');
  assert.equal(ours[0].fix, 'Remove x-mcp-header from api_key: the value then travels only in the request body. If it isn\'t sensitive, ignore this for header_api_key.');
  assert.match(ours[1].message, /So do contact\./);
  assert.deepEqual(ours[1].detail, ['accessToken (x-mcp-header: "Access-Token"): a token', 'contact (x-mcp-header: "Contact"): an email address (format: email)']);
});

// --- 3d: -32020 on a call from the official SDK client --------------------------------

async function headerRun(kase, steps) {
  const { tempDir } = await import('./helpers.mjs');
  const { writeFileSync } = await import('node:fs');
  const { start } = await import('./fixtures/modern-server.mjs');
  const dir = tempDir();
  const scenario = join(dir, 'find.yml');
  writeFileSync(scenario, `steps:\n${steps.map((t) => `  - call: find_notes\n    args: { title: ${JSON.stringify(t)} }\n`).join('')}`);
  const s = await start({ kase });
  try {
    const r = await run(['session', '--json', '--processes', '1', '--timeout', '5000', '--scenario', scenario, s.url], { cwd: dir });
    return JSON.parse(r.stdout);
  } finally {
    await s.close();
  }
}

test('session/header-mismatch: -32020 to a call the SDK client built is the server\'s check, said once per tool with each step, not step-failed', async () => {
  const out = await headerRun('header-base64', ['Café notes', 'plain', 'Crème']);
  const ours = out.findings.filter((f) => f.rule === 'session/header-mismatch');
  assert.deepEqual(ours.map((f) => [f.severity, f.tool, f.step, f.steps]), [['error', 'find_notes', 1, [1, 3]]]);
  assert.equal(ours[0].message, 'find_notes was refused with -32020 HeaderMismatch (“Header mismatch: Mcp-Param-Title”), though the official TypeScript SDK client built the call, and sent it again after fetching the tool list anew: it derives the headers and the body from the same arguments, so they match. The server\'s header check is wrong, and clients built on it that negotiate 2026-07-28 (versionNegotiation \'auto\' or a pin) fail this call. It sent Mcp-Param-Title for title, a string with characters outside printable ASCII, Base64-wrapped (=?base64?…?=): the server must decode it before comparing.');
  assert.match(ours[0].fix, /^Check the server's header comparison against the spec: decode =\?base64\?…\?= values before comparing/);
  assert.ok(!out.findings.some((f) => f.rule === 'session/step-failed'), 'not also step-failed');
  assert.ok(!out.findings.some((f) => f.rule === 'spec/error-code'), '-32020 is a code the spec defines');
  assert.equal(out.steps[1].outcome, 'answered');
  assert.deepEqual((await headerRun('header-ok', ['Café notes'])).findings.filter((f) => /header-mismatch|step-failed/.test(f.rule)), []);
});

test('headerShapes: how the SDK client sends each value', async () => {
  const { headerShapes } = await import('../dist/rules/headers.js');
  const tool = { name: 't', inputSchema: { type: 'object', properties: { a: { type: 'string', 'x-mcp-header': 'A' }, n: { type: 'integer', 'x-mcp-header': 'N' }, b: { type: 'boolean', 'x-mcp-header': 'B' }, q: { type: 'string' } } } };
  const shapes = (args) => headerShapes(tool, args).map((h) => h.shape.split(',')[0]);
  assert.deepEqual(shapes({ a: 'x', n: 42, b: true }), ['a plain string', 'an integer', 'a boolean']);
  assert.deepEqual(shapes({ a: ' x' }), ['a string with leading or trailing whitespace', 'not sent: the value is absent or null', 'not sent: the value is absent or null']);
  assert.deepEqual(shapes({ a: '' })[0], 'an empty string');
  assert.deepEqual(shapes({ a: '=?base64?eA==?=' })[0], 'a string that looks like the Base64 wrapper');
  // A property name with a dot is one key, as the SDK client walks the arguments.
  const dotted = { name: 't', inputSchema: { type: 'object', properties: { 'user.id': { type: 'string', 'x-mcp-header': 'User' } } } };
  assert.deepEqual(headerShapes(dotted, { 'user.id': 'u1' }).map((h) => [h.path, h.shape]), [['user.id', 'a plain string, as it is']]);
});

// --- 3e: exit when stdin closes -------------------------------------------------------

test('spec/stdin-exit: a server still running 2 s after its stdin closed is a warning; one that exits says nothing', async () => {
  const { ours } = await snap('stay', 'spec/stdin-exit');
  assert.deepEqual(ours.map((f) => [f.severity, f.confidence]), [['warn', undefined]]);
  assert.equal(ours[0].message, "The server didn't exit within 2 s of its stdin closing, so toolmenu's client (the official TypeScript SDK client, 2.4, which waits that long) sent it SIGTERM. The 2026-07-28 stdio transport says servers SHOULD exit promptly when stdin closes: it's the primary graceful-shutdown signal and the only portable one. Every client waits on each session end, and one that doesn't follow up with a signal leaves the process behind.");
  assert.match(ours[0].fix, /^Exit when stdin ends: in Node, process\.stdin\.on\('end', \(\) => process\.exit\(0\)\)/);
  assert.deepEqual((await snap('clean', 'spec/stdin-exit')).ours, []);
  // A server built with the official SDK exits when stdin closes.
  const sdk = await run(['snapshot', '--json', '--no-write', '--processes', '1', '--', process.execPath, join(FIXTURES, 'session-server.mjs')]);
  assert.ok(!JSON.parse(sdk.stdout).findings.some((f) => f.rule === 'spec/stdin-exit'));
  // One that ends itself by a signal at EOF exited, though the SDK client's close signals it
  // too (its exitCode is null): not counted, however close the two land.
  for (let i = 0; i < 3; i++) assert.deepEqual((await snap('exit-signal', 'spec/stdin-exit')).ours, [], `exit-signal, run ${i + 1}`);
  // A 2025 server that stays: the rule starts at 2026-07-28.
  const legacy = await snap('legacy-stay', 'spec/stdin-exit');
  assert.equal(legacy.out.server.era, 'legacy');
  assert.deepEqual(legacy.ours, []);
});

test('spec/stdin-exit: only on 2026-07-28, only when the close was measured; through a container it is unsure', async () => {
  const { stdinExit } = await import('../dist/rules/spec.js');
  const ctx = (extra) => ({ menu: { tools: [] }, pages: [], capabilities: {}, usedAuth: false, ...extra });
  assert.deepEqual(stdinExit.run(ctx({})), []);
  assert.deepEqual(stdinExit.run(ctx({ stdinClose: { exited: true, ms: 12 } })), []);
  assert.equal(stdinExit.run(ctx({ stdinClose: { exited: false, waitedMs: 2003 } })).length, 1);
  const wrapped = stdinExit.run(ctx({ stdinClose: { exited: false, waitedMs: 2003 }, wrapper: true }));
  assert.equal(wrapped[0].confidence, 'unsure');
  assert.match(wrapped[0].message, /through a container \(docker run …\), so the wait may be the container's\.$/);
  assert.equal(stdinExit.since, '2026-07-28');
});

// --- 3f: no capabilities remembered across requests -----------------------------------

test('spec/capability-inferred: a request declaring none gets the menu of an earlier one that declared more; per-request capabilities stay quiet', async () => {
  const kept = await run(['snapshot', '--json', '--no-write', '--timeout', '5000', '--env', 'CASE=caps-remember', '--', process.execPath, MODERN]);
  const ours = JSON.parse(kept.stdout).findings.filter((f) => f.rule === 'spec/capability-inferred');
  assert.deepEqual(ours.map((f) => f.severity), ['error']);
  assert.equal(ours[0].message, "On one server process, tools/list declaring elicitation and MCP Apps got the full menu, and then tools/list declaring no capabilities got the same menu, although a fresh process that declares none gets 2 tools. The server kept the first request's capabilities: 2026-07-28 servers MUST NOT rely on prior requests to establish context, since each request carries its own. A client without those capabilities is shown delete_note, which the server lists only to clients that declare them.");
  assert.match(ours[0].fix, /^Read the client's capabilities from each request's _meta \(io\.modelcontextprotocol\/clientCapabilities\)/);
  const honest = await run(['snapshot', '--json', '--no-write', '--timeout', '5000', '--env', 'CASE=caps-honest', '--', process.execPath, MODERN]);
  const findings = JSON.parse(honest.stdout).findings;
  assert.ok(findings.some((f) => f.rule === 'menu/capability-dependent'));
  assert.ok(!findings.some((f) => f.rule === 'spec/capability-inferred'));
});

test('spec/capability-inferred: says nothing when the raw listing doesn\'t reproduce the main menu, or a listing failed', async () => {
  const { capabilityInferred } = await import('../dist/rules/capabilities.js');
  const t = (name) => ({ name, description: name, inputSchema: { type: 'object' }, tokens: 1 });
  const ctx = (memory) => ({ menu: { tools: [t('a'), t('b')] }, plain: { tools: [t('a')] }, pages: [], capabilities: {}, usedAuth: false, transport: 'stdio', capabilityMemory: memory });
  assert.equal(capabilityInferred.run(ctx({ declared: [t('a'), t('b')], bare: [t('b'), t('a')] })).length, 1, 'order doesn\'t matter');
  assert.deepEqual(capabilityInferred.run(ctx({ declared: [t('a'), t('b')], bare: [t('a')] })), [], 'per request');
  assert.deepEqual(capabilityInferred.run(ctx({ declared: [t('a'), t('c')], bare: [t('a'), t('c')] })), [], 'the raw listing isn\'t the main menu');
  assert.deepEqual(capabilityInferred.run(ctx({ error: 'timeout' })), []);
  assert.deepEqual(capabilityInferred.run({ ...ctx({ declared: [t('a'), t('b')], bare: [t('a'), t('b')] }), plain: undefined }), []);
});

// --- page walks, invalid annotations, 2025's -32020 -----------------------------------

test('--lists: a page the SDK client rejects is still read and the walk goes on', async () => {
  const invalid = await snap('pages-invalid', 'lists/schema', ['--lists', 'resources']);
  assert.equal(invalid.out.resources, 2, 'both pages read');
  assert.ok(invalid.ours.length >= 1);
  assert.ok(!invalid.ours.some((f) => /failed/.test(f.message)), 'a schema finding, not a failed list');
});

test('--lists walks pages as the SDK client does: a page that gives back its cursor and the same items ends the list', async () => {
  // [kase, resources the SDK client lists]
  for (const [kase, count] of [['pages-repeat', 1], ['pages-echo', 2], ['pages-iterator', 4]]) {
    const r = await snap(kase, 'lists/schema', ['--lists', 'resources', '--read-resources']);
    assert.equal(r.out.resources, count, kase);
    assert.ok(!r.out.findings.some((f) => /still had a cursor to follow|at the page limit/.test([f.message, ...(f.detail ?? [])].join(' '))), `${kase}: read whole, nothing said about a cut`);
  }
  // "" is a cursor to follow.
  assert.equal((await snap('pages-empty-cursor', 'lists/schema', ['--lists', 'resources'])).out.resources, 2);
  // Two cursors leading to each other, every page new: the SDK client's limit, said as its failure.
  const cycle = await snap('pages-cycle', 'lists/schema', ['--lists', 'resources']);
  assert.equal(cycle.out.resources, 64);
  assert.deepEqual(cycle.ours.filter((f) => /still had a cursor/.test(f.message)).map((f) => f.severity), ['error']);
  // An error on a later page fails the list, as it does in the SDK client.
  const mid = await snap('pages-error-mid', 'lists/schema', ['--lists', 'resources']);
  assert.ok(mid.ours.some((f) => f.severity === 'warn' && /resources\/list failed: Backend went away/.test(f.message)));
});

test('session/header-mismatch: an annotation the SDK client finds invalid is named as the cause; a 2025 server\'s -32020 is its own code', async () => {
  const invalid = (await headerRun('header-invalid', [1.5])).findings.filter((f) => f.rule === 'session/header-mismatch');
  assert.equal(invalid.length, 1);
  assert.match(invalid[0].message, /^find_notes was refused with -32020 HeaderMismatch \(“Header mismatch: Mcp-Param-Title”\)\. Its x-mcp-header annotation is one the official TypeScript SDK client finds invalid \(title: the parameter is a number/);
  assert.match(invalid[0].message, /Clients built on it that negotiate 2026-07-28 \(versionNegotiation 'auto' or a pin\) fail this call\.$/);
  assert.match(invalid[0].fix, /^Fix find_notes's x-mcp-header annotation/);
  const legacy = (await headerRun('legacy-32020', ['notes'])).findings;
  assert.ok(!legacy.some((f) => f.rule === 'session/header-mismatch'), '2025: no headers to mismatch');
  assert.ok(legacy.some((f) => f.rule === 'session/step-failed'));
  const { headerShapes } = await import('../dist/rules/headers.js');
  const big = headerShapes({ name: 't', inputSchema: { type: 'object', properties: { n: { type: 'integer', 'x-mcp-header': 'N' } } } }, { n: 2 ** 60 });
  assert.match(big[0].shape, /^not sent: the number is outside the range a header can carry$/);
});

test('secretParam: a crypto token\'s public values aren\'t secrets', async () => {
  const { secretParam } = await import('../dist/words.js');
  for (const name of ['token_address', 'tokenSymbol', 'token_mint', 'token_balance']) assert.equal(secretParam(name), undefined, name);
});

test('--lists: the SDK client\'s page limit exactly: 64 pages that end are read whole; a 65th is the SDK client failing the list', async () => {
  const at64 = await snap('pages-64', 'lists/schema', ['--lists', 'resources']);
  assert.equal(at64.out.resources, 64);
  assert.ok(!at64.ours.some((f) => /still had a cursor/.test(f.message)));
  const at65 = await snap('pages-65', 'lists/schema', ['--lists', 'resources']);
  assert.equal(at65.out.resources, 64);
  const cut = at65.ours.filter((f) => /still had a cursor/.test(f.message));
  assert.deepEqual(cut.map((f) => f.severity), ['error']);
  assert.equal(cut[0].fix, 'If the list is that long, send fewer, larger pages; if it loops (a cursor that leads back to an earlier page), end it by leaving nextCursor out of the last page.');
});
