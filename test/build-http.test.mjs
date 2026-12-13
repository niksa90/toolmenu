// bench/scripts/build-http.py: the loose menu hash (numbers, dates and IDs in the text
// left out, names kept exact) and the menus it keeps for next week.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLI, ROOT, tempDir } from './helpers.mjs';

const folder = (url) => url.replace(/^https:\/\//, '').replace(/[^A-Za-z0-9._-]/g, '_');
const tool = (name, description, extra = {}) => ({ name, description, inputSchema: { type: 'object', properties: { q: { type: 'string', description: 'Query', ...extra } } } });

function server(out, url, tools) {
  const d = join(out, folder(url));
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, 'url.txt'), url);
  writeFileSync(join(d, 'name.txt'), url.split('/')[2]);
  const menu = { toolmenu: 1, server: { name: 's', version: '1', protocolVersion: '2025-11-25' }, tools, totalTokens: 100 };
  writeFileSync(join(d, 'snapshot.json'), JSON.stringify({ ...menu, findings: [] }));
  writeFileSync(join(d, 'menu.json'), JSON.stringify(menu));
}

function build(week, data) {
  const dir = tempDir(), out = join(dir, 'out');
  data = data || join(dir, 'data');
  const urls = Object.keys(week);
  for (const u of urls) server(out, u, week[u]);
  writeFileSync(join(dir, 'panel.tsv'), urls.map((u) => `${u.split('/')[2]}\t${u}`).join('\n') + '\n');
  return { dir, out, data, panel: join(dir, 'panel.tsv') };
}

const rows = (data) => {
  const [head, ...lines] = readFileSync(join(data, 'servers.tsv'), 'utf8').trim().split('\n');
  const cols = head.split('\t');
  return Object.fromEntries(lines.map((l) => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], v]))).map((r) => [r.url, r]));
};
const run = (out, data, panel, prev) => {
  const r = spawnSync('python3', ['-I', join(ROOT, 'bench/scripts/build-http.py'), out, data, panel, ...(prev ? ['--prev', prev] : [])],
    { encoding: 'utf8', env: { ...process.env, KEEP_MENUS: '0' } });
  assert.equal(r.status, 0, r.stderr);
  return rows(data);
};

const A = 'https://a.example/mcp', B = 'https://b.example/mcp', C = 'https://c.example/mcp', D = 'https://d.example/mcp';
const week1 = {
  [A]: [tool('prices', 'Prices as of 2026-11-22T08:00:00Z, 1,204 items, id 3f9a2c1d4e5b')],
  [B]: [tool('search', 'Search the docs.')],
  [C]: [tool('get_v1', 'Get a record.')],
  [D]: [tool('find', 'Find things.', { default: 'top 10' })],
};
const week2 = {
  [A]: [tool('prices', 'Prices as of 2026-11-29T08:00:00Z, 1,317 items, id 9b8a7c6d5e4f')],
  [B]: [tool('search', 'Search the docs and the forum.')],
  [C]: [tool('get_v2', 'Get a record.')],
  [D]: [tool('find', 'Find things.', { default: 'top 20' })],
};

test('build-http: the loose hash ignores numbers, dates and IDs in text, not names or wording', () => {
  const w1 = build(week1), w2 = build(week2);
  const r1 = run(w1.out, w1.data, w1.panel), r2 = run(w2.out, w2.data, w2.panel, w1.data);
  for (const u of [A, B, C, D]) assert.notEqual(r1[u].menu_hash, r2[u].menu_hash, `${u}: the exact hash changed`);
  assert.equal(r1[A].menu_hash_loose, r2[A].menu_hash_loose, 'a date, a count and an ID in a description');
  assert.equal(r1[D].menu_hash_loose, r2[D].menu_hash_loose, 'a number in a default');
  assert.notEqual(r1[B].menu_hash_loose, r2[B].menu_hash_loose, 'reworded');
  assert.notEqual(r1[C].menu_hash_loose, r2[C].menu_hash_loose, 'a tool renamed from v1 to v2');
});

test('build-http: with --prev, a menu is kept the first time it is seen and when it changes; compare-weeks reviews against the newest kept copy', () => {
  const weeks = tempDir();
  const at = (date) => join(weeks, date, 'http');
  const w1 = build(week1, at('2026-11-15')), w2 = build(week1, at('2026-11-22')), w3 = build({ ...week2, [B]: week1[B] }, at('2026-11-29'));
  const kept = (w, u) => existsSync(join(w.data, 'menus', folder(u) + '.json.gz'));
  run(w1.out, w1.data, w1.panel);
  assert.ok(!kept(w1, A), 'no --prev, KEEP_MENUS 0: nothing kept');
  run(w2.out, w2.data, w2.panel, w1.data);
  assert.ok(kept(w2, A) && kept(w2, B), 'first seen with --prev: kept, though unchanged');
  run(w3.out, w3.data, w3.panel, w2.data);
  assert.ok(kept(w3, A), 'A changed: kept');
  assert.ok(!kept(w3, B), 'B unchanged and kept before: not kept again');
  for (const d of ['2026-11-22', '2026-11-29']) mkdirSync(join(weeks, d, 'stdio'), { recursive: true });
  const r = spawnSync('python3', ['-I', join(ROOT, 'bench/scripts/compare-weeks.py'), join(weeks, '2026-11-22'), join(weeks, '2026-11-29'), CLI], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\*\*c\.example\*\* \(`https:\/\/c\.example\/mcp`\): added get_v2; removed get_v1 [^\n]*review: \*\*breaking\*\*/,
    'C changed for the first time in week 3: reviewed against the copy kept in week 2');
});

test('build-http: failed calls that were the run\'s (busy, needing access) are kept as run notes; timeouts and schema errors stay', () => {
  const w = build({ [A]: week1[A] });
  const step = (message, rule = 'session/step-failed', severity = 'error') => ({ rule, severity, message });
  writeFileSync(join(w.out, folder(A), 'session.json'), JSON.stringify({ steps: [], findings: [
    step('Calling get_network_summary failed: “server busy, retry shortly”.'),
    step('Calling list_domains failed: “temporarily_busy”.'),
    step('Calling get_signal failed: “\'get_signal\' requires GammaRips Pro ($29/month ($299/year), 7-day free trial).”'),
    step('Calling prices failed: “{"x402Version":2,"error":"X-PAYMENT header is required"}”'),
    step('Calling pysr_run failed: “Request timed out”.'),
    step('get_pricing returned an error: “Output validation error: Invalid structured content for tool get_pricing: x402.prices: Invalid input”.', 'session/tool-error', 'warn'),
    step('Calling parse_date failed: “Invalid date format, please try again with YYYY-MM-DD”.'),
    step('Calling get_item failed: “item 503 not found”.'),
    step('Calling negotiate failed: “Invalid argument: upgrade to protocol version 2025-06-18”.'),
  ] }));
  run(w.out, w.data, w.panel);
  const fs = readFileSync(join(w.data, 'findings.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const by = (text) => fs.find((f) => f.message.includes(text));
  assert.equal(by('server busy').kind, 'run'); assert.equal(by('server busy').transient, true);
  assert.equal(by('temporarily_busy').transient, true, 'an underscore for the space');
  assert.equal(by('GammaRips Pro').kind, 'run'); assert.equal(by('GammaRips Pro').needs_access, true);
  assert.equal(by('X-PAYMENT').needs_access, true);
  assert.notEqual(by('timed out').kind, 'run', 'a timeout fails in a client too');
  assert.notEqual(by('Output validation').kind, 'run', 'x402 in a field name is not a payment');
  assert.equal(by('timed out').severity, 'error', 'severity is never changed, only the kind');
  for (const text of ['please try again with', 'item 503', 'upgrade to protocol']) assert.notEqual(by(text).kind, 'run', `${text}: the tool's own error`);
});

test('build-http: a registry URL the server\'s metadata doesn\'t name is the registry\'s when discovery passes at the one it does', () => {
  const E = 'https://e.example', F = 'https://f.example', G = 'https://g.example', H = 'https://h.example/mcp';
  const w = build({ [E]: [], [F]: [], [G]: [], [H]: [] });
  const mismatch = (url, resource) => ({ command: 'auth check', url, status: 401, resource, metadataUrl: `${url}/.well-known/oauth-protected-resource`,
    findings: [{ rule: 'auth/resource-metadata', severity: 'error', message: `The protected resource metadata says resource "${resource}", not "${url}", the URL the client called.` }] });
  for (const [u, status, there] of [[E, 401, []], [F, 401, [{ rule: 'auth/server-metadata', severity: 'error', message: 'No authorization server metadata.' }]],
    [G, 404, [{ rule: 'auth/discovery', severity: 'info', message: 'No 401 here, so no OAuth discovery.' }]]]) {
    const d = join(w.out, folder(u));
    writeFileSync(join(d, 'snapshot.json'), JSON.stringify({ findings: [] }));
    writeFileSync(join(d, 'auth.json'), JSON.stringify(mismatch(u, `${u}/mcp`)));
    writeFileSync(join(d, 'auth-resource.json'), JSON.stringify({ command: 'auth check', url: `${u}/mcp`, status, findings: there,
      ...(status === 401 ? { metadataUrl: `${u}/.well-known/oauth-protected-resource/mcp`, resource: `${u}/mcp` } : {}) }));
  }
  run(w.out, w.data, w.panel);
  const fs = readFileSync(join(w.data, 'findings.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const e = fs.find((f) => f.url === E && f.rule === 'auth/resource-metadata'), f = fs.find((x) => x.url === F && x.rule === 'auth/resource-metadata');
  assert.equal(e.kind, 'registry'); assert.equal(e.serves_at, `${E}/mcp`); assert.equal(e.severity, 'error');
  assert.equal(f.kind, 'spec', 'discovery fails at the named URL too: the server\'s');
  {
    // Listed at /mcp, the metadata names the root, and an auth layer answers 401 there too:
    // the server's own loose metadata, not the registry's.
    const d = join(w.out, folder(H)), root = 'https://h.example/';
    writeFileSync(join(d, 'snapshot.json'), JSON.stringify({ findings: [] }));
    writeFileSync(join(d, 'auth.json'), JSON.stringify(mismatch(H, root)));
    writeFileSync(join(d, 'auth-resource.json'), JSON.stringify({ command: 'auth check', url: root, status: 401, findings: [], metadataUrl: `${root}.well-known/oauth-protected-resource`, resource: root }));
  }
  run(w.out, w.data, w.panel);
  const fs2 = readFileSync(join(w.data, 'findings.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(fs2.find((x) => x.url === H && x.rule === 'auth/resource-metadata').kind, 'spec', 'metadata naming a parent of the listed URL: the server\'s');
  const g = fs.find((x) => x.url === G && x.rule === 'auth/resource-metadata');
  assert.equal(g.kind, 'spec', 'no 401 at the named URL: no discovery ran there, so no verdict on the registry');
});

test('refile-registry: an earlier week\'s registry findings follow the rule: below the listed URL stays the registry\'s, a parent goes back to the server', () => {
  const dir = tempDir();
  const f = (url, serves_at) => ({ url, name: 'x', command: 'auth', rule: 'auth/resource-metadata', kind: 'registry', severity: 'warn', message: 'm', serves_at });
  writeFileSync(join(dir, 'findings.jsonl'), [f('https://mcp.oathlayer.com', 'https://mcp.oathlayer.com/mcp'), f('https://mcp.x.com/mcp', 'https://mcp.x.com/'),
    f('https://m.dev/mcp?ref=a', 'https://m.dev/mcp')].map((x) => JSON.stringify(x)).join('\n') + '\n');
  const once = spawnSync('python3', ['-I', join(ROOT, 'bench/scripts/refile-registry.py'), dir], { encoding: 'utf8' });
  assert.equal(once.status, 0, once.stderr);
  const rows = readFileSync(join(dir, 'findings.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(rows.map((r) => [r.url, r.kind, r.serves_at ?? null]), [
    ['https://mcp.oathlayer.com', 'registry', 'https://mcp.oathlayer.com/mcp'],
    ['https://mcp.x.com/mcp', 'spec', null],
    ['https://m.dev/mcp?ref=a', 'spec', null],
  ]);
  const twice = spawnSync('python3', ['-I', join(ROOT, 'bench/scripts/refile-registry.py'), dir], { encoding: 'utf8' });
  assert.match(twice.stdout, /0 findings back to the server's, 1 still the registry's/);
});
