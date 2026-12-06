// bench/scripts/stdio-delta.py and npm-downloads.py: which stdio servers the weekly bench
// checks. Candidates are ranked by last week's npm downloads, with at most N from one
// publisher; the downloads come from a cache that npm-downloads.py refreshes politely.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, tempDir } from './helpers.mjs';

const DELTA = join(ROOT, 'bench/scripts/stdio-delta.py');
const DOWNLOADS = join(ROOT, 'bench/scripts/npm-downloads.py');
const today = new Date().toISOString().slice(0, 10);

// Registry rows: id, pkg@ver, repo. "gen" publishes many packages under one GitHub owner.
const REGISTRY = [
  ['g1', '@gen/one@1.0.0', 'https://github.com/Gen/one'],
  ['g2', '@gen/two@1.0.0', 'https://github.com/Gen/two'],
  ['g3', 'gen-three@1.0.0', 'https://github.com/gen/three'],
  ['a', 'alpha@2.0.0', 'https://github.com/alice/alpha'],
  ['b', '@bob/beta@1.1.0', ''],
  ['c', 'gamma@0.3.0', 'https://github.com/carol/gamma'],
  ['old', 'stale@1.0.0', 'https://github.com/dan/stale'],
].map((r) => r.join('\t')).join('\n') + '\n';

function files(dir) {
  writeFileSync(join(dir, 'registry.tsv'), REGISTRY);
  writeFileSync(join(dir, 'versions.tsv'), 'stale\t1.0.0\t2026-11-29\n');
  writeFileSync(join(dir, 'downloads.tsv'), [
    `@gen/one\t900\t${today}`, `@gen/two\t800\t${today}`, `gen-three\t700\t${today}`,
    `alpha\t50\t${today}`, `gamma\t5000\t${today}`,
  ].join('\n') + '\n');
}
const py = (args) => spawnSync('python3', ['-I', ...args], { encoding: 'utf8' });

test('stdio pick: candidates are the packages whose version was not checked yet', () => {
  const dir = tempDir(); files(dir);
  const r = py([DELTA, 'candidates', join(dir, 'versions.tsv'), join(dir, 'registry.tsv')]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n').map((l) => l.split('\t')[0]), ['g1', 'g2', 'g3', 'a', 'b', 'c']);
});

test('stdio pick: ranked by downloads, at most N per publisher (GitHub owner across scopes), uncounted last', () => {
  const dir = tempDir(); files(dir);
  const r = py([DELTA, 'pick', join(dir, 'versions.tsv'), join(dir, 'registry.tsv'), '10',
    '--downloads', join(dir, 'downloads.tsv'), '--per-publisher', '1', '--log', join(dir, 'picked.tsv')]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n').map((l) => l.split('\t')[0]), ['c', 'g1', 'a', 'b'],
    'gamma (5,000) first; one of gen\'s three, though all three outrank alpha; @bob/beta has no count and comes last');
  assert.deepEqual(readFileSync(join(dir, 'picked.tsv'), 'utf8').trim().split('\n'), [
    'pkg\tpublisher\tdownloads_last_week\trank',
    'gamma@0.3.0\tcarol\t5000\t1', '@gen/one@1.0.0\tgen\t900\t2', 'alpha@2.0.0\talice\t50\t3', '@bob/beta@1.1.0\t@bob\t\t4',
  ]);
  assert.match(r.stderr, /4 to recheck, from 6 candidates and 4 publishers/);
});

test('stdio pick: without --downloads or --per-publisher, the registry order and the max, as before', () => {
  const dir = tempDir(); files(dir);
  const r = py([DELTA, 'pick', join(dir, 'versions.tsv'), join(dir, 'registry.tsv'), '2']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n').map((l) => l.split('\t')[0]), ['g1', 'g2']);
});

test('npm downloads: fetches stale and missing counts only, bulk for unscoped, one by one for scoped, backs off on 429', async () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'candidates.tsv'), ['x\talpha@1.0.0', 'y\tbeta@1.0.0', 'z\t@s/gamma@1.0.0', 'w\tfresh@1.0.0', 'n\t@s/nosuch@1.0.0', 'b\t@s/broken@1.0.0'].join('\n') + '\n');
  writeFileSync(join(dir, 'cache.tsv'), `fresh\t7\t${today}\nalpha\t1\t2020-01-01\n`);
  const seen = [];
  let throttled = false;
  const server = createServer((req, res) => {
    const path = decodeURIComponent(req.url.replace('/downloads/point/last-week/', ''));
    seen.push(path);
    if (!throttled) { throttled = true; res.writeHead(429); return res.end(); }
    res.setHeader('content-type', 'application/json');
    if (path.includes(',')) return res.end(JSON.stringify(Object.fromEntries(path.split(',').map((p) => [p, { downloads: p.length * 10 }]))));
    if (path === '@s/gamma') return res.end(JSON.stringify({ downloads: 123, package: path }));
    if (path === '@s/broken') { res.writeHead(500); return res.end('{}'); }
    res.writeHead(404); res.end('{}');
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const env = { ...process.env, NPM_DOWNLOADS_API: `http://127.0.0.1:${server.address().port}`, NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' };
  let stderr = '';
  const code = await new Promise((ok) => {
    const p = spawn('python3', ['-I', DOWNLOADS, join(dir, 'cache.tsv'), join(dir, 'candidates.tsv'), '60'], { env });
    p.stderr.on('data', (d) => { stderr += d; });
    p.on('exit', ok);
  });
  server.close();
  assert.equal(code, 0);
  assert.ok(!seen.some((p) => p.split(',').includes('fresh')), 'a count fetched today is not fetched again');
  assert.ok(seen.includes('alpha,beta'), 'unscoped packages go together');
  const cache = Object.fromEntries(readFileSync(join(dir, 'cache.tsv'), 'utf8').trim().split('\n').map((l) => l.split('\t')).map(([p, n, d]) => [p, [Number(n), d]]));
  assert.deepEqual(cache, { alpha: [50, today], beta: [40, today], '@s/gamma': [123, today], fresh: [7, today], '@s/nosuch': [0, today] },
    'a package npm doesn\'t know is cached as 0, so it isn\'t asked again next week');
  assert.ok(seen.includes('@s/gamma'), 'scoped names go as @scope/name');
  assert.match(stderr, /1 failed requests/, 'a 500 is a failed request, not a lost budget');
});

test('registry-stdio: the exclude file removes exact packages, not ones that share a name with a scoped package\'s tail', async () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'exclude.tsv'), '_x_proxy\t@x/mcp-proxy@1.0.0\t\tAPI_KEY=toolmenu\t\n');
  const pkg = (identifier) => ({ server: { name: identifier, repository: { url: '' }, packages: [{ registryType: 'npm', identifier, version: '1.0.0', transport: { type: 'stdio' } }] } });
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ servers: [pkg('@x/mcp-proxy'), pkg('mcp-proxy'), pkg('alpha')], metadata: {} }));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const env = { ...process.env, MCP_REGISTRY: `http://127.0.0.1:${server.address().port}`, NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' };
  let stdout = '';
  const code = await new Promise((ok) => {
    const p = spawn('python3', ['-I', join(ROOT, 'bench/scripts/registry-stdio.py'), join(dir, 'exclude.tsv')], { env });
    p.stdout.on('data', (d) => { stdout += d; });
    p.on('exit', ok);
  });
  server.close();
  assert.equal(code, 0);
  assert.deepEqual(stdout.trim().split('\n').map((l) => l.split('\t')[1]).sort(), ['alpha@1.0.0', 'mcp-proxy@1.0.0']);
});

test('stdio pick: unscoped packages with no repository are capped by their registry namespace', () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'versions.tsv'), '');
  writeFileSync(join(dir, 'registry.tsv'), [
    ['u1', 'gen-one@1.0.0', '', '', '', 'com.genco/one'],
    ['u2', 'gen-two@1.0.0', '', '', '', 'com.genco/two'],
    ['u3', 'gen-three@1.0.0', '', '', '', 'io.github.Genco/three'],
    ['solo', 'solo@1.0.0', '', '', '', 'io.github.someone/solo'],
    ['bare', 'bare@1.0.0'],
  ].map((r) => r.join('\t')).join('\n') + '\n');
  const r = py([DELTA, 'pick', join(dir, 'versions.tsv'), join(dir, 'registry.tsv'), '10', '--per-publisher', '1', '--log', join(dir, 'picked.tsv')]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trim().split('\n').map((l) => l.split('\t')[0]), ['u1', 'u3', 'solo', 'bare'],
    'com.genco once; io.github.Genco is the owner genco, a different namespace from com.genco; no namespace: the package');
  assert.deepEqual(readFileSync(join(dir, 'picked.tsv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t')[1]), ['com.genco', 'genco', 'someone', 'bare']);
});

test('registry-stdio: the registry\'s fixed arguments go in the arguments column; a required one with no value still skips the package', async () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'exclude.tsv'), '');
  const entry = (identifier, packageArguments) => ({ server: { name: `io.example/${identifier}`, repository: { url: '' },
    packages: [{ registryType: 'npm', identifier, version: '1.0.0', transport: { type: 'stdio' }, packageArguments }] } });
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ servers: [
      entry('snyk', [{ type: 'positional', value: 'mcp' }, { type: 'named', name: '-t', value: 'stdio' }]),
      entry('needs-a-path', [{ type: 'positional', isRequired: true, valueHint: 'path' }]),
      entry('spacey', [{ type: 'positional', value: 'two words' }]),
      entry('plain', null),
    ], metadata: {} }));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const env = { ...process.env, MCP_REGISTRY: `http://127.0.0.1:${server.address().port}`, NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' };
  let stdout = '';
  const code = await new Promise((ok) => {
    const p = spawn('python3', ['-I', join(ROOT, 'bench/scripts/registry-stdio.py'), join(dir, 'exclude.tsv')], { env });
    p.stdout.on('data', (d) => { stdout += d; });
    p.on('exit', ok);
  });
  server.close();
  assert.equal(code, 0);
  const rows = Object.fromEntries(stdout.trim().split('\n').map((l) => l.split('\t')).map((c) => [c[1], c[4] ?? '']));
  assert.deepEqual(rows, { 'snyk@1.0.0': 'mcp -t stdio', 'plain@1.0.0': '' },
    'snyk starts as `snyk mcp -t stdio`; a required argument with no value, or a value with a space, skips the package');
});

test('stdio pick: a package tried without the registry\'s arguments is a candidate again once it has them, then not until a new release', () => {
  const dir = tempDir();
  const versions = join(dir, 'versions.tsv'), registry = join(dir, 'registry.tsv'), tried = join(dir, 'try.tsv');
  writeFileSync(versions, 'snyk\t1.0.0\t2026-12-06\nplain\t1.0.0\t2026-12-06\n');
  writeFileSync(registry, ['snyk\tsnyk@1.0.0\t\t\tmcp -t stdio\tio.snyk/mcp', 'plain\tplain@1.0.0\t\t\t\tio.example/plain'].join('\n') + '\n');
  const ids = () => py([DELTA, 'candidates', versions, registry]).stdout.trim().split('\n').filter(Boolean).map((l) => l.split('\t')[0]);
  assert.deepEqual(ids(), ['snyk'], 'started bare last time; the registry gives arguments now');
  writeFileSync(tried, 'snyk\tsnyk@1.0.0\t\t\tmcp -t stdio\tio.snyk/mcp\n');
  assert.equal(py([DELTA, 'record', versions, tried, '2026-12-13']).status, 0);
  assert.ok(readFileSync(versions, 'utf8').includes('snyk\t1.0.0\t2026-12-13\tmcp -t stdio\n'), 'the arguments are recorded');
  assert.deepEqual(ids(), [], 'same version, same arguments: not again');
});
