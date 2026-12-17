import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { FIXTURES, run, tempDir } from './helpers.mjs';
import { bodyExcerpt, formatBlock, isCredentialHeader, namedHeader, startupHint, stderrFact, Trace } from '../dist/explain.js';
import { setupFailureAdvice } from '../dist/failures.js';

const broken = (mode, timeout = 5000) => ['snapshot', '--no-write', '--timeout', String(timeout), '--env', `MODE=${mode}`, '--', process.execPath, join(FIXTURES, 'broken-server.mjs')];

test('errors: stdout that isn\'t JSON-RPC is quoted, with the fix', async () => {
  const r = await run(broken('stray', 800));
  assert.equal(r.code, 2);
  assert.match(r.stderr, /^toolmenu: initialize timed out after [\d.]+ s: the server wrote lines that aren't JSON-RPC to stdout/);
  assert.match(r.stderr, /stdout +“hello I am not json”\n +“Server listening on stdio”/);
  assert.match(r.stderr, /→ Next: Log to stderr; stdout carries the protocol/);
});

test('errors: a silent server says which stage timed out, how long each waited, and why twice', async () => {
  const r = await run(broken('silent', 800));
  assert.equal(r.code, 2);
  assert.match(r.stderr, /^toolmenu: initialize timed out after [\d.]+ s: the server is running but never answered\./);
  assert.match(r.stderr, /waited +[\d.]+ s on server\/discover \(no answer\), then [\d.]+ s on initialize \(--timeout 800 applies to each request\)/);
  assert.match(r.stderr, /why twice +server\/discover/);
  assert.match(r.stderr, /stderr +\(nothing\)/);
});

test('errors: a crash gives the exit code, the stage and the stderr', async () => {
  const r = await run(broken('crash'));
  assert.equal(r.code, 2);
  assert.match(r.stderr, /^toolmenu: The server exited with code 3 before it answered initialize\./);
  assert.match(r.stderr, /│ boom: missing config/);
  const killed = await run(broken('signal'));
  assert.match(killed.stderr, /^toolmenu: The server was killed by SIGKILL/);
});

test('errors: a wrapper that keeps stderr open: the timeout is the cause, not toolmenu stopping it', async () => {
  // Quoted for sh: a checkout path can hold spaces.
  const sh = (s) => `'${s.replaceAll("'", `'\\''`)}'`;
  const r = await run(['snapshot', '--no-write', '--timeout', '800', '--env', 'MODE=silent', '--', 'sh', '-c', `${sh(process.execPath)} ${sh(join(FIXTURES, 'broken-server.mjs'))}; true`]);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /^toolmenu: initialize timed out after [\d.]+ s: the server is running but never answered\./);
  assert.doesNotMatch(r.stderr, /killed by SIGTERM/);
  assert.match(r.stderr, /→ Next: Check the command starts an MCP server on stdio/);
});

test('errors: the server\'s own error answer is its words, even when they say "timed out"', async () => {
  const r = await run(broken('rpcerror'));
  assert.equal(r.code, 2);
  assert.match(r.stderr, /^toolmenu: The server answered initialize with an error: “upstream API request timed out” \(-32603\)\./);
  assert.doesNotMatch(r.stderr, /never answered|closed its stdout/);
  assert.match(r.stderr, /→ Next: /);
});

test('errors: a long stderr shows its last lines, and says how many were cut', async () => {
  const r = await run(broken('longerr'));
  assert.equal(r.code, 2);
  assert.match(r.stderr, /last 12 of 301 lines \(289 earlier lines not shown\)/);
  assert.match(r.stderr, /│ Error: the real reason, at the end/);
  assert.doesNotMatch(r.stderr, /header-1:/);
  assert.ok(r.stderr.split('\n').length < 25, r.stderr);
});

test('errors: a server whose stderr says its key was rejected: the headline says so, as a guess', async () => {
  const hung = await run(broken('badkey', 800));
  assert.equal(hung.code, 2);
  assert.match(hung.stderr, /^toolmenu: initialize timed out after [\d.]+ s: the server is running but never answered; its stderr looks like rejected credentials \(“401 Unauthorized”\)\./);
  assert.match(hung.stderr, /→ Next: .*API key or token.*not certain/);
  const exited = await run(broken('badkeyexit'));
  assert.equal(exited.code, 2);
  assert.match(exited.stderr, /^toolmenu: The server exited with code 1 before it answered initialize; its stderr looks like rejected credentials \(“401”\)\./);
  assert.match(exited.stderr, /→ Next: .*API key or token/);
});

test('errors: a server that dies on tools/list: its stderr is read to the end, reason included', async () => {
  const r = await run(broken('listcrash'));
  assert.equal(r.code, 2);
  assert.match(r.stderr, /^toolmenu: The server exited with code 1 before it answered tools\/list\./);
  assert.match(r.stderr, /│ Error: the tool registry failed to load/);
});

test('errors: a missing module is called a packaging problem', async () => {
  const r = await run(broken('missing'));
  assert.match(r.stderr, /missing one of its own dependencies/);
});

test('errors: a missing binary', async () => {
  const r = await run(['snapshot', '--no-write', '--', 'no-such-mcp-server-x', '--stdio']);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /^toolmenu: Couldn't start the server: “no-such-mcp-server-x” wasn't found \(spawn ENOENT\)\.\n +command +no-such-mcp-server-x --stdio\n +→ Next: Check it's installed/);
});

function serve(handler) {
  return new Promise((resolve) => {
    const server = createServer(handler);
    server.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) }));
  });
}

test('errors: a web page isn\'t an MCP endpoint: status, type, URL, a short excerpt, never the body', async () => {
  const page = `<!doctype html><html><head><title>Acme Docs</title><style>body{color:red}</style></head><body>${'<p>lorem ipsum</p>'.repeat(200)}</body></html>`;
  const s = await serve((req, res) => res.writeHead(req.url === '/sse' ? 404 : 405, { 'content-type': 'text/html; charset=utf-8' }).end(page));
  try {
    const r = await run(['snapshot', '--no-write', `${s.url}/mcp`]);
    assert.equal(r.code, 2);
    assert.match(r.stderr, new RegExp(`^toolmenu: ${s.url}/mcp isn't an MCP endpoint: initialize got HTTP 405 Method Not Allowed \\(text/html\\)`));
    assert.match(r.stderr, /page +“Acme Docs”/);
    assert.doesNotMatch(r.stderr, /<html|lorem|color:red/);
    assert.match(r.stderr, /→ Next: Check the endpoint's path/);
    const sse = await run(['snapshot', '--no-write', `${s.url}/sse`]);
    assert.match(sse.stderr, /HTTP 404 Not Found/);
    assert.match(sse.stderr, new RegExp(`try ${s.url}/mcp`));
  } finally {
    await s.close();
  }
});

test('errors: a 200 web page, a 502 and a JSON-RPC refusal', async () => {
  const s = await serve((req, res) => {
    if (req.url === '/html') res.writeHead(200, { 'content-type': 'text/html' }).end('<html><body>Welcome</body></html>');
    else if (req.url === '/down') res.writeHead(502, { 'content-type': 'text/plain' }).end('upstream connect error');
    else res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Missing tenant query parameter' } }));
  });
  try {
    const html = await run(['snapshot', '--no-write', `${s.url}/html`]);
    assert.match(html.stderr, /isn't an MCP endpoint/);
    const down = await run(['snapshot', '--no-write', `${s.url}/down`]);
    assert.match(down.stderr, /^toolmenu: 127\.0\.0\.1 failed: server\/discover got HTTP 502 Bad Gateway\./);
    assert.match(down.stderr, /body +“upstream connect error”/);
    const rpc = await run(['snapshot', '--no-write', `${s.url}/rpc`]);
    assert.match(rpc.stderr, /The server refused initialize \(HTTP 400 Bad Request\): “Missing tenant query parameter”/);
  } finally {
    await s.close();
  }
});

test('errors: refused, blocked port, unknown host', async () => {
  const s = await serve(() => {});
  const url = s.url;
  await s.close();
  const refused = await run(['snapshot', '--no-write', `${url}/mcp`]);
  assert.equal(refused.code, 2);
  assert.match(refused.stderr, /^toolmenu: Nothing is listening at 127\.0\.0\.1:\d+: the connection was refused \(ECONNREFUSED\)\./);
  assert.match(refused.stderr, /stage +server\/discover, the first request/);
  const blocked = await run(['snapshot', '--no-write', 'http://127.0.0.1:9/mcp']);
  assert.match(blocked.stderr, /port 9: it's one of the ports Node blocks/);
  const dns = await run(['snapshot', '--no-write', 'https://toolmenu-test.invalid/mcp']);
  assert.match(dns.stderr, /^toolmenu: Couldn(?:'t find|'t look up) toolmenu-test\.invalid/);
});

test('errors: an HTTP server that never answers', async () => {
  const s = await serve(() => {});
  try {
    const r = await run(['snapshot', '--no-write', '--timeout', '500', `${s.url}/mcp`]);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /^toolmenu: server\/discover timed out after 0\.5 s: no response from 127\.0\.0\.1\./);
  } finally {
    s.close();
  }
});

test('errors: an HTTP server\'s own error answer is its words, not a timeout', async () => {
  const s = await serve((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const message = JSON.parse(body);
      if (message.id === undefined) return res.writeHead(202).end();
      const error = message.method === 'initialize' ? { code: -32603, message: 'upstream API request timed out' } : { code: -32601, message: 'Method not found' };
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: message.id, error }));
    });
  });
  try {
    const r = await run(['snapshot', '--no-write', '--timeout', '3000', `${s.url}/mcp`]);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /^toolmenu: The server answered initialize with an error: “upstream API request timed out” \(-32603\)\./);
    assert.doesNotMatch(r.stderr, /no JSON-RPC reply|no response from/);
  } finally {
    await s.close();
  }
});

test('errors: a 401 that names its header gets a hint with that header', async () => {
  const s = await serve((req, res) =>
    req.headers['x-mcp-api-key'] === 'good'
      ? res.writeHead(500).end()
      : res.writeHead(401, { 'content-type': 'application/json' }).end('{"error":"missing or invalid x-mcp-api-key header"}'),
  );
  try {
    const none = await run(['snapshot', '--no-write', `${s.url}/mcp`]);
    assert.equal(none.code, 2);
    assert.match(none.stderr, /→ Next: The server asks for an x-mcp-api-key header: pass it with --header "x-mcp-api-key: <key>"\./);
    assert.doesNotMatch(none.stderr, /Authorization: Bearer/);
    const bad = await run(['snapshot', '--no-write', '--header', 'x-mcp-api-key: wrong', `${s.url}/mcp`]);
    assert.match(bad.stderr, /The credentials you sent were refused/);
  } finally {
    await s.close();
  }
});

test('errors: the header a refusal names, and which headers carry credentials', () => {
  assert.equal(namedHeader('{"error":"missing or invalid x-mcp-api-key header"}'), 'x-mcp-api-key');
  assert.equal(namedHeader("header 'X-Api-Key' is required"), 'x-api-key');
  assert.equal(namedHeader('Missing Authorization header'), 'authorization');
  assert.equal(namedHeader('check the header and try again'), undefined);
  assert.equal(namedHeader('unauthorized'), undefined);
  assert.equal(namedHeader('invalid content-type header'), undefined);
  assert.equal(namedHeader(undefined), undefined);
  for (const h of ['Authorization', 'cookie', 'x-mcp-api-key', 'X-Auth-Token', 'api-secret']) assert.ok(isCredentialHeader(h), h);
  for (const h of ['accept', 'x-request-id', 'user-agent', 'x-monkey', 'x-author']) assert.ok(!isCredentialHeader(h), h);
});

test('errors: a 401 keeps the OAuth hint and the status the action looks for', async () => {
  const s = await serve((req, res) => res.writeHead(401, { 'content-type': 'application/json' }).end('{"error":"unauthorized"}'));
  try {
    const r = await run(['snapshot', '--no-write', `${s.url}/mcp`]);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /HTTP 401 Unauthorized/);
    assert.match(r.stderr, new RegExp(`toolmenu auth login ${s.url}/mcp`));
    const own = await run(['snapshot', '--no-write', '--header', 'Authorization: Bearer x', `${s.url}/mcp`]);
    assert.match(own.stderr, /The credentials you sent were refused/);
  } finally {
    await s.close();
  }
});

test('errors: a mistyped option gets the nearest one; a broken menu file says what to do', async () => {
  const r = await run(['snapshot', '--timout', '5', 'https://x']);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /^toolmenu: Unknown option --timout\. Did you mean --timeout\?\n +→ Next: toolmenu snapshot --help lists its options/);
  const missing = await run(['diff', 'nope.json', 'nope.json']);
  assert.match(missing.stderr, /nope\.json: no such file/);
});

test('errors: an unknown option is matched against the command\'s own options', async () => {
  const r = await run(['diff', '--relase', '1..2', 'a.json', 'b.json']);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /Unknown option --relase\. Did you mean --release\?\n +→ Next: toolmenu diff --help lists its options/);
});

test('errors: a mistyped --help or --version is still suggested within a command', async () => {
  const help = await run(['snapshot', '--hlep']);
  assert.match(help.stderr, /Unknown option --hlep\. Did you mean --help\?/);
  const version = await run(['diff', '--verison']);
  assert.match(version.stderr, /Unknown option --verison\. Did you mean --version\?/);
});

test('errors: an option value that is a command name isn\'t taken for the command', async () => {
  const r = await run(['--out', 'diff', 'snapshot', '--bogus']);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /→ Next: toolmenu snapshot --help lists its options/);
});

test('errors: the no-server example keeps the scenario path, quoted when it has spaces', async () => {
  const init = await run(['session', '--init', '--scenario', 'my scen.yml']);
  assert.equal(init.code, 2);
  assert.match(init.stderr, /→ Next: toolmenu session --init --scenario 'my scen\.yml' -- node dist\/server\.js \(stdio\)/);
  const dir = tempDir();
  writeFileSync(join(dir, 'my scen.yml'), 'steps:\n  - list\n');
  const scripted = await run(['session', '--scenario', 'my scen.yml'], { cwd: dir });
  assert.equal(scripted.code, 2);
  assert.match(scripted.stderr, /→ Next: toolmenu session --scenario 'my scen\.yml' -- node dist\/server\.js \(stdio\)/);
});

test('errors: an unknown option with no command points to the overview and command help', async () => {
  const r = await run(['--bogus']);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /→ Next: toolmenu --help lists the commands; toolmenu <command> --help lists its options/);
});

test('errors: snapshot without a server shows both forms', async () => {
  const r = await run(['snapshot']);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /→ Next: toolmenu snapshot -- node dist\/server\.js \(stdio\) or toolmenu snapshot https:\/\/example\.com\/mcp \(HTTP\)/);
});

test('errors: session without a server keeps --auto in the example', async () => {
  const r = await run(['session', '--auto']);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /→ Next: toolmenu session --auto -- node dist\/server\.js \(stdio\)/);
});

test('explain: the pieces', () => {
  const t = new Trace();
  t.stdout('{"jsonrpc":"2.0","id":1,"result":{}}\n{"level":30,"msg":"pino log"}\nplain line\n');
  t.stdout('partial ');
  t.stdout('line\n');
  assert.deepEqual(t.stray, ['{"level":30,"msg":"pino log"}', 'plain line']);
  assert.equal(t.strayCount, 3);
  const e = new Trace();
  e.stderr('\x1b[31mred\x1b[0m\n');
  for (let i = 0; i < 20; i++) e.stderr(`line ${i}\n`);
  e.stderr('no newline at the end');
  const [, text] = stderrFact(e);
  assert.match(text, /^last 12 of 22 lines \(10 earlier lines not shown\)/);
  assert.match(text, /│ no newline at the end$/);
  assert.doesNotMatch(text, /\x1b/);
  assert.equal(bodyExcerpt('<html><head><title>Not Found</title></head></html>'), 'Not Found');
  assert.equal(bodyExcerpt('{"error":{"message":"Bad \\"tenant\\""}}'), 'Bad "tenant"');
  assert.equal(bodyExcerpt('x'.repeat(500)).length, 100);
  assert.equal(bodyExcerpt('  '), undefined);
  assert.equal(formatBlock('Head.', [['a', 'one'], ['long', 'two\nthree']], 'Do it.'), 'Head.\n  a     one\n  long  two\n        three\n  → Next: Do it.');
});

test('setupFailureAdvice: a next step per class, marked unsure', () => {
  const a = setupFailureAdvice(['auth'], 'http');
  assert.equal(a.confidence, 'unsure');
  assert.match(a.fix, /--header "Authorization: …"/);
  assert.match(setupFailureAdvice(['environment', 'network'], 'stdio').fix, /install it.*reach it/);
});


// Real output from servers in the registry scan (2026-10-31).
function traced(stdout = [], stderr = []) {
  const t = new Trace();
  if (stdout.length) t.stdout(stdout.join('\n') + '\n');
  if (stderr.length) t.stderr(stderr.join('\n') + '\n');
  return t;
}

test('startupHint: a server that opened an HTTP port instead of stdio gets its address, not "log to stderr"', () => {
  const pdf = traced(['MCP server listening on http://localhost:3001/mcp'], ['[pdf-server] Ready (1 URL(s) configured)']);
  assert.match(startupHint(pdf, 'mcp-server-pdf'), /^The server started an HTTP server \(http:\/\/localhost:3001\/mcp\) instead of talking on its stdin and stdout\. .*toolmenu snapshot http:\/\/localhost:3001\/mcp$/);
  const figma = traced(['Configuration:'], ['[INFO] HTTP server listening on port 3333', '[INFO] StreamableHTTP endpoint available at http://127.0.0.1:3333/mcp']);
  assert.match(startupHint(figma, 'figma-developer-mcp'), /\(http:\/\/127\.0\.0\.1:3333\/mcp\)/);
  const bound = traced([], ['Listening on http://0.0.0.0:8080/mcp. Use --stdio for stdio.']);
  assert.match(startupHint(bound, 'x'), /\(http:\/\/localhost:8080\/mcp\).*its output mentions --stdio/);
});

test('startupHint: a CLI that printed its usage gets the subcommand its usage lists', () => {
  const hint = (stdout, stderr) => startupHint(traced(stdout, stderr), 'tool');
  assert.match(hint(['usage: hashgrid [-h] [--version] {mcp} ...']), /Its usage lists “mcp”: try tool mcp$/);
  assert.match(hint([], ['usage: mirobody [-h]', '  {serve,dev,worker,doctor,mcp,migrate} ...', 'mirobody: error: the following arguments are required: command']), /lists “mcp”/);
  assert.match(hint(['USAGE', 'mcp start [--transport stdio|sse] [--port value]']), /lists “mcp start”: try tool mcp start$/);
  assert.match(hint(['Azure.Mcp.Server 4.0.0-beta.4', 'Description:'], ['Required command was not provided.', '  server start   Starts Azure MCP Server.']), /lists “server start”/);
  assert.match(hint(['agent-device <command> [args] [--json]', 'Automates iOS, Android, macOS, TV, and web apps for AI agents.']), /wants a subcommand or an argument it wasn't given\. Its usage \(above\)/);
  // A name that only contains "mcp" is not the subcommand.
  assert.doesNotMatch(hint(['agentation-mcp - MCP server for Agentation', 'Usage:', '  agentation-mcp init   Set up']), /lists “mcp”/);
});

test('startupHint: credential errors and plain logs get no hint', () => {
  assert.equal(startupHint(traced([], ['ERROR: GITLAB_PERSONAL_ACCESS_TOKEN environment variable is not set']), 'x'), undefined);
  assert.equal(startupHint(traced(['Starting server...', 'Loaded 12 tools']), 'x'), undefined);
});

// 0.16.1: what the review of 0.15/0.16 found the hints getting wrong.
test('startupHint: ordinary log lines are not usage text', () => {
  assert.equal(startupHint(traced([], ['[info] memory usage 120MB', 'Error: database connection refused']), 'srv'), undefined);
  assert.equal(startupHint(traced(['Options: {"debug":false}'], ['Error: boom']), 'srv'), undefined);
  // A real header still counts, and so does "Usage: prog …".
  assert.match(startupHint(traced(['Usage: prog [options]', '', 'Options:', '  --port <n>   Port the server listens on', '  --help       Show help']), 'srv'), /printed its usage/);
});

test('startupHint: a docs or update link is not the server\'s HTTP address', () => {
  assert.equal(startupHint(traced([], ['Server running on stdio. Docs at https://github.com/acme/mcp', 'Error: crashed']), 'srv'), undefined);
  assert.equal(startupHint(traced([], ['Update available: https://github.com/acme/mcp/releases']), 'srv'), undefined);
  assert.match(startupHint(traced([], ['Listening on http://0.0.0.0:8080/mcp']), 'srv'), /\(http:\/\/localhost:8080\/mcp\)/);
  assert.match(startupHint(traced([], ['Server available at https://mcp.internal:8443/mcp']), 'srv'), /\(https:\/\/mcp\.internal:8443\/mcp\)/);
});

test('startupHint: a subcommand comes from where commands go, never from an option description', () => {
  const opts = startupHint(traced(['Usage: srv [options]', 'Options:', '  --port <n>   Port the server listens on', '  --verbose    Log more']), 'srv');
  assert.match(opts, /printed its usage/);
  assert.doesNotMatch(opts, /lists “server”/);
  assert.match(startupHint(traced(['Commands:', '  mcp       Start the MCP server', '  login     Sign in']), 'srv'), /lists “mcp”: try srv mcp$/);
  assert.match(startupHint(traced(['usage: srv mcp [--port N]']), 'srv'), /lists “mcp”/);
  // The suggestion is the whole command, however long, so it runs as written.
  const long = `npx -y @scope/a-really-long-package-name-for-testing@1.2.3 --config ${'x'.repeat(120)}`;
  assert.ok(startupHint(traced(['usage: srv {mcp,login}']), long).endsWith(`try ${long} mcp`));
});

test('a server still running (timeout) never gets "printed its usage and exited"; rejected credentials come before an address', async () => {
  const t = traced([], ['Usage: srv [options]', 'Options:', '  --help   Show help']);
  assert.equal(startupHint(t, 'srv', { exited: false }), undefined);
  assert.match(startupHint(traced([], ['listening on http://localhost:3001/mcp']), 'srv', { exited: false }), /started an HTTP server/);
});

test('startupHint: a command table whose "Usage:" line scrolled out of the stderr kept still reads as usage; padded log levels don\'t', () => {
  const rows = ['  recall          Search memories.', '  remember        Store a memory.', '  serve           Start the Poppy MCP server.', '  stats           Show memory stats.'];
  assert.match(startupHint(traced([], rows), 'poppy-memory'), /lists “serve”: try poppy-memory serve$/);
  assert.equal(startupHint(traced([], ['INFO     Starting', 'WARNING  Low disk', 'ERROR    Crashed']), 'srv'), undefined);
});

test('startupHint: a wrapped description line or a log line offers no subcommand', () => {
  const wrapped = ['Commands:', '  start      Start the service. Use this to run the', '             server in the background.', '  stop       Stop it.', '  status     Show status.'];
  assert.match(startupHint(traced(wrapped), 'tool'), /lists “start”: try tool start$/);
  assert.match(startupHint(traced(['Usage: tool [options]', 'Options:', '  --help   Show help', '  --port   Port'], ['Error: server crashed']), 'tool'), /Its usage \(above\) or its docs say/);
  assert.match(startupHint(traced(['USAGE', '  mcp start [--transport stdio|sse] [--port value]']), 'tool'), /lists “mcp start”/);
});

test('startupHint: closed stdout without a recorded exit is not "exited"', () => {
  assert.equal(startupHint(traced(['Usage: srv [options]', 'Options:', '  --help   Show help']), 'srv', { exited: false }), undefined);
});

test('startupHint: commander rows with [options] or <args> after the command offer it', () => {
  const commander = ['Usage: agentation-mcp [options] [command]', '', 'Commands:', '  init              Set up', '  server [options]  Start the MCP server', '  doctor            Check'];
  assert.match(startupHint(traced(commander), 'agentation-mcp'), /lists “server”: try agentation-mcp server$/);
});

// 0.20.1: behind a proxy Node's fetch ignores, every host "doesn't resolve" (found scanning hosted servers).
test('a proxy Node\'s fetch ignores is named, with what to do on this Node', async () => {
  const { ignoredProxy, proxyAdvice } = await import('../dist/explain.js');
  assert.equal(ignoredProxy({ HTTPS_PROXY: 'http://proxy:8080' }), 'HTTPS_PROXY');
  assert.equal(ignoredProxy({ http_proxy: 'http://proxy:8080' }), 'http_proxy');
  assert.equal(ignoredProxy({ HTTPS_PROXY: 'http://proxy:8080', NODE_USE_ENV_PROXY: '1' }), undefined);
  assert.equal(ignoredProxy({}), undefined);
  // A host NO_PROXY exempts goes direct: its DNS failure isn't the proxy's.
  assert.equal(ignoredProxy({ HTTPS_PROXY: 'http://p', NO_PROXY: 'localhost,.internal.example' }, 'mcp.internal.example'), undefined);
  assert.equal(ignoredProxy({ HTTPS_PROXY: 'http://p', NO_PROXY: 'localhost' }, 'mcp.example.com'), 'HTTPS_PROXY');
  assert.match(proxyAdvice('HTTPS_PROXY', '22.21.0'), /rerun as NODE_USE_ENV_PROXY=1 toolmenu/);
  assert.match(proxyAdvice('HTTPS_PROXY', '24.1.0'), /rerun as NODE_USE_ENV_PROXY=1 toolmenu/);
  assert.match(proxyAdvice('HTTPS_PROXY', '22.12.0'), /Node 22\.12\.0 can't be told to: Node 22\.21 or later reads it with NODE_USE_ENV_PROXY=1/);
});

test('a proxy that won\'t open the tunnel is said as that, with the HTTP status it answered (0.20.1)', async () => {
  const { explain, Trace } = await import('../dist/explain.js');
  const target = { kind: 'http', url: 'https://down.example/mcp' };
  const chain = (status) => {
    const inner = Object.assign(new Error(`Proxy response (${status}) !== 200 when HTTP Tunneling`), { code: 'UND_ERR_ABORTED' });
    const cancelled = Object.assign(new Error('Request was cancelled.', { cause: inner }), { code: 0 });
    const fetchFailed = new TypeError('fetch failed', { cause: cancelled });
    return Object.assign(new Error('Version negotiation probe failed: fetch failed', { cause: fetchFailed }), { code: 'ERA_NEGOTIATION_FAILED' });
  };
  const down = explain(chain(502), new Trace(), { target });
  assert.match(down.message.split('\n')[0], /^The proxy couldn't open a connection to down\.example: it answered the tunnel request with HTTP 502\.$/);
  assert.match(down.next, /the host is down or doesn't answer/);
  const refused = explain(chain(403), new Trace(), { target });
  assert.match(refused.next, /^The proxy refused down\.example: check what HTTPS_PROXY's policy allows/);
});

test('startupHint: a CLI that names its commands when given none gets the one that runs the server (@cloudflare/mcp-server-cloudflare)', () => {
  const cf = traced([], ["[DEBUG 2026-11-03T21:20:40.713Z] Uncaught exception: Error: Unknown command: undefined. Expected 'init' or 'run'."]);
  assert.match(startupHint(cf, 'mcp-server-cloudflare'), /Its usage lists “run”: try mcp-server-cloudflare run$/);
  // An error that names no commands isn't read as one.
  assert.equal(startupHint(traced([], ['Error: Unknown option --foo. Expected a number.']), 'x'), undefined);
});

// 0.21: stdio servers behind a proxy get NODE_USE_ENV_PROXY=1, and Node 22 warns about it.
test('errors: Node\'s warning about NODE_USE_ENV_PROXY, which toolmenu set, isn\'t shown as the server\'s stderr', async () => {
  const { Trace } = await import('../dist/explain.js');
  const t = new Trace();
  t.stderr('(node:4242) [UNDICI-EHPA] Warning: EnvHttpProxyAgent is experimental, expect them to change at any time.\n(Use `node --trace-warnings ...` to show where the warning was created)\nError: the real reason\n');
  assert.deepEqual(t.stderrExcerpt(), { lines: ['Error: the real reason'], total: 1 });
  const other = new Trace();
  other.stderr('(Use `node --trace-warnings ...` to show where the warning was created)\n');
  assert.equal(other.stderrExcerpt().total, 1, 'the hint after a warning of the server\'s own stays');
});
