// bench/scripts/monthly-report.py on made-up weeks: the window, menu churn, client
// failures, vendor endpoints and the long tail, vendor verdicts and toolmenu's own changes
// read from CHANGES.md, the notes, and the files it writes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, tempDir } from './helpers.mjs';

const HTTP_COLS = ['url', 'name', 'mode', 'protocol', 'tools', 'tokens', 'menu_hash', 'calls', 'answered', 'error', 'warn', 'info', 'review', 'tool_names'];
const STDIO_COLS = ['pkg', 'repo', 'protocol', 'tools', 'tokens', 'calls', 'answered', 'error', 'warn', 'info', 'review'];
const tsv = (cols, rows) => [cols.join('\t'), ...rows.map((r) => cols.map((c) => r[c] ?? '').join('\t'))].join('\n') + '\n';
const jsonl = (list) => list.map((x) => JSON.stringify(x)).join('\n') + '\n';

// Three hosted servers: a changes in both steps, b in one, c in none; d is down in one week
// so it isn't counted; e fails in a client (no resultType) in the last week.
const HASHES = {
  '2026-10-25': { a: 'a1', b: 'b1', c: 'c1', d: 'd1', e: 'e1' },
  '2026-11-01': { a: 'a2', b: 'b1', c: 'c1', e: 'e1' },
  '2026-11-08': { a: 'a3', b: 'b2', c: 'c1', d: 'd2', e: 'e1' },
};
const CHANGES = `### Vendors' own servers

98 this week.

- new release: \`acme-mcp@1.4.0\` → \`acme-mcp@1.5.0\`
- new release: \`other-mcp@2.0.0\` → \`other-mcp@2.0.1\`
- menu changed: \`acme-mcp@1.5.0\`: removed old_tool (5 → 4 tools) · review: **breaking**, ✗ don't accept as is: 3 breaking changes, and no release versions.
- menu changed: \`other-mcp@2.0.1\`: same tools, definitions changed (2 → 2 tools) · review: **safe**, ✓ safe to accept.

### Docker's MCP catalog

10 this week.

- new release: \`mcp/thing@sha256:aaa\` → \`mcp/thing@sha256:bbb\`
- menu changed: \`mcp/thing@sha256:bbb\`: same tools, definitions changed (3 → 3 tools) · review: **breaking**, ✗ don't accept as is: 1 breaking change, and no release versions.

### Trend
`;

// The section compare-weeks.py opens CHANGES.md with when toolmenu changed since the week
// before; the line after the entries is the hosted count, under no heading of its own.
const toolmenuChanged = (now, was, entries = [], more = 0) => '### toolmenu changed\n\n' +
  `This week ran toolmenu ${now}; last week ${was}. ` +
  (entries.length
    ? 'New in its CHANGELOG since then, any of which can move the numbers below:\n\n' + entries.map((e) => `- ${e}\n`).join('') + (more ? `- … and ${more} more\n` : '')
    : 'Its CHANGELOG has no new entry; check the commits between them if numbers moved.\n') +
  '\n6 hosted servers this week, 6 last week. 2 menus changed, 0 servers changed how they answer.\n\n';

// toolmenu: a CHANGES.md section by week; commits: a toolmenu-commit.txt by week.
// stdioFails: how many packages of one publisher, @big, fail in the last week.
function weeks(dir, { toolmenu = {}, commits = {}, stdioFails = 0 } = {}) {
  const W = join(dir, 'weekly');
  for (const [date, hashes] of Object.entries(HASHES)) {
    const d = join(W, date);
    mkdirSync(join(d, 'http'), { recursive: true });
    mkdirSync(join(d, 'stdio'), { recursive: true });
    const rows = Object.entries(hashes).map(([n, h]) => ({ url: `https://${n}.example/mcp`, name: n, mode: 'open', protocol: n === 'e' ? '2026-07-28' : '2025-11-25', tools: n === 'a' ? 200 : 4, tokens: n === 'a' ? 20000 : 400, menu_hash: h, tool_names: n === 'b' && date === '2026-11-08' ? 'x' : 'x,y' }));
    rows.push({ url: 'https://locked.example/mcp', name: 'locked', mode: 'oauth', tools: 0, tokens: 0, menu_hash: '' });
    writeFileSync(join(d, 'http', 'servers.tsv'), tsv(HTTP_COLS, rows));
    const last = date === '2026-11-08';
    writeFileSync(join(d, 'http', 'findings.jsonl'), last ? jsonl([{ url: 'https://e.example/mcp', rule: 'session/result-type', kind: 'spec', severity: 'error', message: 'm', detail: ['t (step 2)'] }]) : '');
    writeFileSync(join(d, 'stdio', 'servers.tsv'), tsv(STDIO_COLS, [{ pkg: `@pub/one@1.0.${date.slice(-1)}`, tools: 2 }, { pkg: 'solo@1.0.0', tools: 1 }]));
    writeFileSync(join(d, 'stdio', 'findings.jsonl'), date === '2026-11-01' ? jsonl([{ pkg: '@pub/one@1.0.1', rule: 'spec/schema', kind: 'spec', severity: 'error', message: 'm' }]) : '');
    if (last && stdioFails) {
      const big = Array.from({ length: stdioFails }, (_, i) => `@big/p${i}@1.0.0`);
      writeFileSync(join(d, 'stdio', 'servers.tsv'), tsv(STDIO_COLS, big.map((pkg) => ({ pkg, protocol: '2026-07-28', tools: 1 }))));
      writeFileSync(join(d, 'stdio', 'findings.jsonl'), jsonl(big.map((pkg) => ({ pkg, rule: 'spec/schema', kind: 'spec', severity: 'error', message: 'm' }))));
    }
    if (date !== '2026-10-25') writeFileSync(join(d, 'CHANGES.md'), '## What changed\n\n' + (toolmenu[date] ?? '') + (date === '2026-11-08' ? CHANGES : ''));
    if (commits[date]) writeFileSync(join(d, 'toolmenu-commit.txt'), commits[date] + '\n');
  }
  writeFileSync(join(W, 'trend.tsv'), [
    'week\thosted\thosted_open\thosted_menus_changed\thosted_client_fails\thosted_with_findings\tstdio_rechecked\tstdio_client_fails',
    '2026-10-25\t6\t5\t0\t0\t0\t2\t0', '2026-11-01\t6\t4\t1\t0\t0\t2\t1', '2026-11-08\t6\t5\t2\t1\t1\t2\t0',
  ].join('\n') + '\n');
  return W;
}

// The script reads KEEP_MENUS and TOOLMENU_REPO: only what a test passes, never the shell's.
function run(dir, extra = [], { env = {}, python = 'python3', ...fixture } = {}) {
  const out = join(dir, 'out');
  const base = { ...process.env };
  delete base.KEEP_MENUS;
  delete base.TOOLMENU_REPO;
  const r = spawnSync(python, ['-I', join(ROOT, 'bench/scripts/monthly-report.py'), '2026-11', out, '--weeks', weeks(dir, fixture), ...extra], { encoding: 'utf8', env: { ...base, ...env } });
  assert.equal(r.status, 0, r.stderr);
  return { out, data: JSON.parse(readFileSync(join(out, 'data.json'), 'utf8')), md: readFileSync(join(out, 'state-of-mcp-2026-11.md'), 'utf8'), html: readFileSync(join(out, 'state-of-mcp-2026-11.html'), 'utf8') };
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);

// The vendor endpoints and the long tail add up to every total they split.
function splitAddsUp(data) {
  const { hosted: h } = data;
  const parts = Object.values(h.split);
  assert.deepEqual(Object.keys(h.split), ['vendor_endpoints', 'long_tail']);
  assert.equal(sum(parts.map((p) => p.servers)), h.panel, 'servers on the panel');
  assert.equal(sum(parts.map((p) => p.answered)), h.answered, 'servers that answered without a login');
  assert.equal(sum(parts.map((p) => p.menus_all_month)), h.menus_all_month, 'servers that listed tools in every run');
  assert.equal(sum(parts.map((p) => p.changed)), h.changed, 'changed at least once');
  assert.deepEqual(h.churn.map((_, k) => sum(parts.map((p) => p.churn[k]))), h.churn, 'servers by how many steps changed, every week included');
  for (const k of Object.keys(h.change_kinds)) assert.equal(sum(parts.map((p) => p.change_kinds[k])), h.change_kinds[k], `changes: ${k}`);
  assert.equal(sum(parts.map((p) => p.client_fails)), h.client_fails, 'servers failing in a client');
  assert.equal(h.client_fails, sum(h.client_fail_groups.map(([, n]) => n)), 'the failure total is the one the causes break down');
}

const panel = (dir, names) => {
  writeFileSync(join(dir, 'panel.tsv'), names.map((n) => `${n}\thttps://${n}.example/mcp\n`).join(''));
  return ['--panel', join(dir, 'panel.tsv')];
};

test('monthly report: the window starts the week before the month, and churn counts servers up in every run', () => {
  const { data } = run(tempDir());
  assert.deepEqual(data.window, ['2026-10-25', '2026-11-01', '2026-11-08']);
  assert.deepEqual(data.weeks, ['2026-11-01', '2026-11-08']);
  assert.equal(data.hosted.menus_all_month, 4, 'd was down one week, the OAuth server lists nothing');
  assert.deepEqual(data.hosted.churn, [2, 1, 1]);
  assert.equal(data.hosted.changed, 2);
  assert.deepEqual(data.hosted.change_kinds, { 'same tools, definitions changed': 2, 'tools added, none removed': 0, 'a tool removed': 1 });
  assert.equal(data.hosted.removed_a_tool, 1);
  assert.equal(data.hosted.every_week_reshaped, 0, 'a changed every step, but only its definitions');
  assert.equal(data.hosted.over_vs_code, 1);
  assert.equal(data.hosted.over_10k_tokens, 1);
  assert.deepEqual(data.hosted.client_fail_causes, { 'missing 2026-07-28 fields': 1 });
});

test('monthly report: vendor and Docker verdicts come from CHANGES.md', () => {
  const { data, md } = run(tempDir());
  assert.deepEqual(data.vendors.releases, { vendors: 2, docker: 1 });
  assert.deepEqual(data.vendors.menus_changed, { vendors: 2, docker: 1 });
  assert.deepEqual(data.vendors.breaking.map((b) => [b.server, b.release, b.changes, b.catalog, b.removed]), [
    ['acme-mcp', '1.5.0', 3, 'vendors', 'old_tool'],
    ['mcp/thing', 'image of 8 Nov', 1, 'docker', null],
  ]);
  assert.match(md, /\| `acme-mcp` \| 1\.5\.0 \| 3 \(removed `old_tool`\) \|/);
});

test('monthly report: stdio failures over the month, the headline, and every placeholder filled', () => {
  const { data, md, html, out } = run(tempDir());
  assert.deepEqual(data.stdio, {
    with_menu: 2, with_menu_releases: 3, client_fail: 1, client_fail_releases: 1,
    top_publisher: 1, top_publisher_releases: 1,
    top_publisher_weeks: [
      { week: '2026-11-01', checked: 1, failing: 1, protocol: 'none' },
      { week: '2026-11-08', checked: 1, failing: 0, protocol: 'none' },
    ],
  });
  // Every breakdown adds up to the total it breaks down.
  assert.equal(sum(data.hosted.step_changes.map((x) => x.value)), sum(Object.values(data.hosted.change_kinds)), 'weekly bars sum to the changes by kind');
  assert.equal(sum(data.hosted.client_fail_groups.map(([, n]) => n)), 1, 'each failing server counted once');
  splitAddsUp(data);
  assert.equal(data.hosted.split.vendor_endpoints.servers, 0, 'none of these servers is on the repository\'s panel');
  assert.deepEqual(data.hosted.refresh, { changes: 3, kept_every_tool: 2, removed_a_tool: 1 });
  assert.match(md, /### What a refreshed menu could change\n\n2 of the 3 menu changes \(66\.7%\) kept the existing tools available\. That doesn't make them harmless/);
  assert.match(md, /not of how successfully a model would adapt/);
  assert.match(md, /The 1 hosted servers the official SDK client rejects are a separate category, a failure of protocol compliance\./);
  assert.match(md, /^# 50% of hosted MCP servers changed their tool list in November$/m, 'no notes: the computed finding is the title');
  assert.ok(!html.includes('{{'), 'no placeholder left in the page');
  assert.ok(!readFileSync(join(out, 'card.html'), 'utf8').includes('{{'), 'no placeholder left in the card');
  const grid = html.match(/<div class="grid"[^>]*>(.*?)<\/div>/s)[1];
  assert.equal((grid.match(/<i class="c\d"><\/i>/g) || []).length, 4, 'one square per server');
  assert.ok(!html.includes('class="take"'), 'no notes, no takes');
  assert.match(md, /^## How much do MCP tool menus change\?\n\n\*\*50% of the panel changed its menu at least once over 2 weekly runs\. Most changes reworded what was there; about 1 in 3 removed a tool\.\*\*/m);
});

test('monthly report: the notes give the title and a take after each question, escaped', () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'notes.md'), '---\ntitle: Menus move\n---\n\n## opening\n\nServers are not static.\n\n## change\n\n- **A gateway** fixed `ttlMs` <b>once</b>.\n');
  const { md, html } = run(dir, ['--notes', join(dir, 'notes.md')]);
  assert.match(md, /^# Menus move$/m);
  assert.match(md, /Servers are not static\./);
  assert.match(md, /removed a tool\.\*\*\n\n[^]*?\n- \*\*A gateway\*\* fixed `ttlMs`/, 'the take comes after its evidence');
  assert.match(html, /<div class="take"><ul><li><strong>A gateway<\/strong> fixed <code>ttlMs<\/code> &lt;b&gt;once&lt;\/b&gt;\.<\/li><\/ul><\/div>/);
});

test('monthly report: stdio failures get a sentence, and a table only when one publisher makes a cluster', () => {
  const few = run(tempDir());
  assert.match(few.md, /\n1 package on stdio failed in a client this month, out of 2 that listed tools\. They come from 1 publisher\.\n/);
  assert.ok(!few.md.includes('Its packages checked') && !few.html.includes('run by run'), 'no table');
  const nine = run(tempDir(), [], { stdioFails: 9 });
  assert.match(nine.md, /10 packages on stdio failed[^\n]*They come from 2 publishers, none with more than 9\./);
  const many = run(tempDir(), [], { stdioFails: 10 });
  assert.match(many.md, /10 packages from this publisher failed in a client, out of 11 packages on stdio[^\n]*The publisher isn't named[^\n]*\n\n\| Run \| Its packages checked[^\n]*\n[^\n]*\n\| 1 Nov \| 0 \| 0 \| – \|\n\| 8 Nov \| 10 \| 10 \| 2026-07-28 \|/);
  assert.match(many.html, /run by run<\/p><div class="scroll"><table/);
});

test('monthly report: publishers that tie are ordered by name, not by a set\'s order', () => {
  const seen = new Set();
  // Each python process hashes strings with its own seed, so six runs would differ.
  for (let i = 0; i < 6; i++) {
    seen.add(JSON.stringify(run(tempDir(), [], { stdioFails: 1 }).data.stdio.top_publisher_weeks));
  }
  assert.deepEqual([...seen], [JSON.stringify([{ week: '2026-11-01', checked: 0, failing: 0, protocol: null }, { week: '2026-11-08', checked: 1, failing: 1, protocol: '2026-07-28' }])], '@big before @pub');
});

test('monthly report: the notes sort toolmenu\'s changes into groups, every one once', () => {
  const toolmenu = { '2026-11-08': toolmenuChanged('0.31.0 (ccccccc)', '0.30.2 (bbbbbbb)', ['`rule/a` (warn): a thing.', 'Fix B.']) };
  const notes = (text) => { const dir = tempDir(); writeFileSync(join(dir, 'notes.md'), text); return [dir, ['--notes', join(dir, 'notes.md')]]; };
  const [dir, extra] = notes('---\nsummary: What it says.\n---\n\n## toolmenu\n\nOne matters.\n\n### Rules\n\n- `rule/a`\n\n### Fixes\n\n- Fix\n');
  const { md, html } = run(dir, extra, { toolmenu });
  assert.match(md, /^summary: "What it says\."$/m);
  assert.match(md, /What changed is listed below, by kind\.\n/);
  assert.match(md, /\(2, each listed once\)\n\nOne matters\.\n\n\*\*Rules\*\* \(1\)\n\n- `rule\/a` \(warn\): a thing\.\n\n\*\*Fixes\*\* \(1\)\n\n- Fix B\.\n/);
  assert.match(html, /<details class="tm">[^]*<h3>Rules \(1\)<\/h3><ul><li><code>rule\/a<\/code>/);
  for (const [text, error] of [['- `rule/a`\n', /in no group: Fix B/], ['- `rule/a`\n- Fix\n- Gone\n', /"- Gone" under "Rules" matches 0/]]) {
    const [d, x] = notes(`## toolmenu\n\n### Rules\n\n${text}`);
    const r = spawnSync('python3', ['-I', join(ROOT, 'bench/scripts/monthly-report.py'), '2026-11', join(d, 'out'), '--weeks', weeks(d, { toolmenu }), ...x], { encoding: 'utf8' });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, error);
  }
});

test('monthly report: an unknown part in the notes is an error, not a dropped paragraph', () => {
  const dir = tempDir();
  writeFileSync(join(dir, 'notes.md'), '## chnage\n\nTypo.\n');
  const r = spawnSync('python3', ['-I', join(ROOT, 'bench/scripts/monthly-report.py'), '2026-11', join(dir, 'out'), '--weeks', weeks(dir), '--notes', join(dir, 'notes.md')], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /unknown part "## chnage"/);
});

test('monthly report: vendor endpoints and the long tail, from the panel file\'s first rows, next to the totals', () => {
  const dir = tempDir();
  // KEEP_MENUS=2: a (changed in both steps) and e (fails in a client) are the vendors.
  const { data, md, html } = run(dir, panel(dir, ['a', 'e', 'b', 'c', 'd', 'locked']), { env: { KEEP_MENUS: '2' } });
  assert.deepEqual(data.hosted.split_by, { panel: join(dir, 'panel.tsv'), vendor_rows: 2 });
  assert.deepEqual(data.hosted.split, {
    vendor_endpoints: { servers: 2, answered: 2, menus_all_month: 2, changed: 1, churn: [1, 0, 1], change_kinds: { 'same tools, definitions changed': 2, 'tools added, none removed': 0, 'a tool removed': 0 }, client_fails: 1 },
    long_tail: { servers: 4, answered: 3, menus_all_month: 2, changed: 1, churn: [1, 1, 0], change_kinds: { 'same tools, definitions changed': 0, 'tools added, none removed': 0, 'a tool removed': 1 }, client_fails: 0 },
  }, 'the OAuth server is long tail, and answered nothing without a login');
  splitAddsUp(data);
  // In the Q1 evidence, next to the totals; the headline stays the whole panel's.
  assert.match(md, /\| \| Vendor endpoints \| Long tail \| All \|\n\|---\|---\|---\|---\|\n\| Listed tools in every run \| 2 \| 2 \| 4 \|\n\| Changed their menu at least once \| 1 \(50%\) \| 1 \(50%\) \| 2 \(50%\) \|\n\| Changed it every week \| 1 \| 0 \| 1 \|\n\| Changes: same tools, definitions changed \| 2 \| 0 \| 2 \|\n\| Changes: tools added, none removed \| 0 \| 0 \| 0 \|\n\| Changes: a tool removed \| 0 \| 1 \| 1 \|/);
  assert.match(md, /Vendor endpoints are the panel's first 2 rows, the vendors' own; the long tail is the other 4 servers/);
  assert.match(md, /^# 50% of hosted MCP servers changed their tool list in November$/m);
  // In the Q3 evidence, under the causes, out of the servers a call could fail on.
  assert.match(md, /Why the 1 hosted servers fail[^\n]*\n\n\| Cause \| Hosted servers \|\n\|---\|---\|\n\| missing 2026-07-28 fields \| 1 \|\n\nBy part of the panel, out of the servers that answered without a login: 1 of 2 vendor endpoints and 0 of 3 in the long tail\./);
  assert.match(html, /<tr><td>Changed it every week<\/td><td class="n r">1<\/td><td class="n r">0<\/td><td class="n r"><b>1<\/b><\/td><\/tr>/);
  assert.match(html, /<p class="fnote">By part of the panel, out of the servers that answered without a login: 1 of 2 vendor endpoints and 0 of 3 in the long tail\.<\/p>/);
});

test('monthly report: the vendors are the panel\'s first rows as build-http.py counts them, not the shell\'s KEEP_MENUS', () => {
  const dir = tempDir();
  const filler = Array.from({ length: 108 }, (_, i) => `vendor${i}`);
  const keep = Number(readFileSync(join(ROOT, 'bench/scripts/build-http.py'), 'utf8').match(/os\.environ\.get\('KEEP_MENUS', '(\d+)'\)/)[1]);
  assert.equal(keep, 109);
  process.env.KEEP_MENUS = '0'; // a value build-http's tests use: it doesn't reach the script
  try {
    const { data, md } = run(dir, panel(dir, [...filler, 'a', 'e', 'b']));
    assert.equal(data.hosted.split_by.vendor_rows, 109);
    assert.equal(data.hosted.split.vendor_endpoints.menus_all_month, 1, 'a, row 109, is a vendor');
    assert.equal(data.hosted.split.vendor_endpoints.client_fails, 0, 'e, row 110, is not');
    assert.equal(data.hosted.split.long_tail.client_fails, 1);
    assert.match(md, /Vendor endpoints are the panel's first 109 rows, the vendors' own \(1 of them in the last run\); the long tail is the other 5 servers/, 'rows, and how many of them the run had');
    splitAddsUp(data);
  } finally {
    delete process.env.KEEP_MENUS;
  }
});

test('monthly report: the caveat lists the toolmenu versions that ran and its new CHANGELOG entries, each once', () => {
  const { data, md, html } = run(tempDir(), [], {
    toolmenu: {
      '2026-11-01': toolmenuChanged('0.30.2 (bbbbbbb)', '0.30.1 (aaaaaaa)', ['`rule/a` (warn): a thing.', 'Fix B.']),
      '2026-11-08': toolmenuChanged('0.31.0 (ccccccc)', '0.30.2 (bbbbbbb)', ['Fix B.', 'Rule C'], 2),
    },
  });
  assert.deepEqual(data.toolmenu.ran, [{ week: '2026-10-25', version: '0.30.1' }, { week: '2026-11-01', version: '0.30.2' }, { week: '2026-11-08', version: '0.31.0' }]);
  assert.deepEqual([data.toolmenu.first, data.toolmenu.last, data.toolmenu.one_version], ['0.30.2', '0.31.0', false]);
  assert.deepEqual(data.toolmenu.changelog, ['`rule/a` (warn): a thing.', 'Fix B.', 'Rule C'], 'in order, each once; the hosted count after them is not an entry');
  assert.equal(data.toolmenu.changelog_not_listed, 2);
  assert.ok(!md.includes('moving instrument'));
  assert.match(md, /^- \*\*toolmenu changed too\.\*\* The 3 runs from 25 Oct to 8 Nov used toolmenu 0\.30\.1 \(25 Oct\), 0\.30\.2 \(1 Nov\) and 0\.31\.0 \(8 Nov\)\. A new rule or a changed check moves these numbers as surely as a server does; the failures discussed here were checked against the raw output\. New in toolmenu's CHANGELOG over these runs \(3, each listed once, and 2 more its CHANGES\.md didn't list\):\n  - `rule\/a` \(warn\): a thing\.\n  - Fix B\.\n  - Rule C\n\n### What each figure is out of/m);
  assert.match(html, /<div class="log"><h3>New in toolmenu&#x27;s CHANGELOG over these runs \(3, each listed once, and 2 more its CHANGES\.md didn&#x27;t list\)<\/h3><ul><li><code>rule\/a<\/code> \(warn\): a thing\.<\/li><li>Fix B\.<\/li><li>Rule C<\/li><\/ul><\/div>/);
});

test('monthly report: a month on one toolmenu version says so', () => {
  const same = toolmenuChanged('0.30.2 (ccccccc)', '0.30.2 (bbbbbbb)');
  const { data, md, html } = run(tempDir(), [], { toolmenu: { '2026-11-01': same, '2026-11-08': same } });
  assert.equal(data.toolmenu.one_version, true);
  assert.deepEqual(data.toolmenu.changelog, []);
  assert.match(md, /^- \*\*One version of toolmenu\.\*\* Every run from 25 Oct to 8 Nov used toolmenu 0\.30\.2, and its CHANGELOG gained no entry\./m);
  assert.ok(!html.includes('class="log"'));
});

// A repository standing in for toolmenu's history: each commit a version, its CHANGELOG
// lines, and the hosted panel.
function toolmenuRepo(dir) {
  const repo = join(dir, 'repo');
  mkdirSync(join(repo, 'bench/corpus'), { recursive: true });
  const g = (...args) => spawnSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).stdout.trim();
  g('init', '-q');
  const commit = (version, lines, panelNames) => {
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ version }));
    writeFileSync(join(repo, 'CHANGELOG.md'), '# Changelog\n\n' + lines.join('\n') + '\n');
    writeFileSync(join(repo, 'bench/corpus/http-panel.tsv'), panelNames.map((n) => `${n}\thttps://${n}.example/mcp\n`).join(''));
    g('add', '-A'); g('commit', '-q', '-m', version);
    return g('rev-parse', 'HEAD');
  };
  return { repo, commit };
}

test('monthly report: a CHANGES.md from before the section: the same list from git, between the weeks\' commits', () => {
  const dir = tempDir();
  const { repo, commit } = toolmenuRepo(dir);
  const old = commit('0.29.0', ['- **An old fix.** More.'], ['a', 'b']);
  const now = commit('0.30.2', ['- **`rule/x`** (warn): a tool says one thing and does another. It fires on every call.', '- **An old fix.** Reworded since.'], ['e', 'a']);
  const env = { TOOLMENU_REPO: repo, KEEP_MENUS: '1' };
  const { data, md } = run(dir, [], { env, commits: { '2026-10-25': old, '2026-11-01': now, '2026-11-08': now } });
  assert.deepEqual(data.toolmenu.steps, [{ week: '2026-11-01', entries: ['`rule/x` (warn): a tool says one thing and does another.'], more: 0, listed: true, source: 'git', from: '0.29.0', to: '0.30.2' }],
    'new by lead, listed by first sentence; the same commit both weeks is no change');
  assert.match(md, /used toolmenu 0\.29\.0 \(25 Oct\) and 0\.30\.2 \(1 Nov and 8 Nov\)\. [^\n]*\(1, each listed once\):\n  - `rule\/x` \(warn\): a tool says one thing and does another\.\n/);
  // The panel as the month's last run had it, not the working tree's: e is its first row.
  assert.deepEqual(data.hosted.split_by, { panel: `bench/corpus/http-panel.tsv at ${now.slice(0, 7)}`, vendor_rows: 1 });
  assert.equal(data.hosted.split.vendor_endpoints.client_fails, 1);
  splitAddsUp(data);
  // A recorded commit that isn't in this checkout is not a run that recorded nothing.
  const gone = run(tempDir(), [], { env, commits: { '2026-10-25': '0123456789abcdef0123456789abcdef01234567', '2026-11-01': now, '2026-11-08': now } });
  assert.deepEqual(gone.data.toolmenu.changelog, []);
  assert.match(gone.md, /^- \*\*Which toolmenu ran\.\*\* The 3 runs from 25 Oct to 8 Nov used toolmenu 0\.30\.2 \(1 Nov and 8 Nov\); the commit the 25 Oct run recorded isn't in this checkout \(fetch the bench\/weekly branch\)\. A new rule or a changed check moves these numbers as surely as a server does\. Its changes before the 1 Nov run aren't listed\.\n/m);
});

test('monthly report: a run with no recorded commit and one version otherwise isn\'t a change', () => {
  const dir = tempDir();
  const { repo, commit } = toolmenuRepo(dir);
  const now = commit('0.30.2', ['- **A fix.** More.'], ['a']);
  const { data, md } = run(dir, [], { env: { TOOLMENU_REPO: repo }, commits: { '2026-11-01': now, '2026-11-08': now } });
  assert.equal(data.toolmenu.one_version, false, '25 Oct is unknown');
  assert.match(md, /^- \*\*Which toolmenu ran\.\*\* The 3 runs from 25 Oct to 8 Nov used toolmenu 0\.30\.2 \(1 Nov and 8 Nov\); the 25 Oct run didn't record which toolmenu it used\. A new rule or a changed check moves these numbers as surely as a server does\. Its changes before the 1 Nov run aren't listed\.\n/m);
  assert.ok(!md.includes('toolmenu changed too'));
});

test('monthly report: entries with no version known still read as a sentence', () => {
  // compare-weeks labels a run by its commit alone when it has no version; none is here.
  const { data, md } = run(tempDir(), [], {
    toolmenu: { '2026-11-01': toolmenuChanged('bbbbbbb', 'aaaaaaa', ['Fix A.']), '2026-11-08': toolmenuChanged('ccccccc', 'bbbbbbb', ['Fix B.']) },
  });
  assert.deepEqual(data.toolmenu.changelog, ['Fix A.', 'Fix B.']);
  assert.match(md, /^- \*\*toolmenu changed too\.\*\* The 25 Oct, 1 Nov and 8 Nov runs didn't record which toolmenu they used\. A new rule/m);
  assert.ok(!md.includes('used toolmenu ;'));
});

test('monthly report: runs that recorded no toolmenu version say that, not that one version ran', () => {
  const { data, md } = run(tempDir());
  assert.deepEqual(data.toolmenu.ran.map((r) => r.version), [null, null, null]);
  assert.equal(data.toolmenu.one_version, false);
  assert.match(md, /^- \*\*Which toolmenu ran\.\*\* The 25 Oct, 1 Nov and 8 Nov runs didn't record which toolmenu they used\./m);
});

test('monthly report: a toolmenu section it can\'t read is unlisted, not a crash or an empty list', () => {
  const { data, md } = run(tempDir(), [], {
    toolmenu: { '2026-11-01': '### toolmenu changed\n\n', '2026-11-08': '### toolmenu changed\n\nThe wording of this changed.\n\n- Fix A.\n\n' },
  });
  // An empty section is as good as none; a reworded one is CHANGES.md's, unread.
  assert.deepEqual(data.toolmenu.steps.map((x) => [x.week, x.listed, x.source]), [['2026-11-01', false, null], ['2026-11-08', false, 'CHANGES.md']]);
  assert.deepEqual(data.toolmenu.changelog, []);
  assert.match(md, /Its changes before the 1 Nov and 8 Nov runs aren't listed\./);
});

test('monthly report: without git, the runs\' versions are unknown, and the report is still written', () => {
  const dir = tempDir();
  const { commit } = toolmenuRepo(dir);
  const old = commit('0.29.0', ['- **A.** More.'], ['a']);
  const now = commit('0.30.2', ['- **B.** More.'], ['a']);
  const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
  const { data, md } = run(dir, [], { python, env: { PATH: join(dir, 'nothing-here') }, commits: { '2026-10-25': old, '2026-11-01': now, '2026-11-08': now } });
  assert.deepEqual(data.toolmenu.steps.map((x) => [x.week, x.listed, x.source]), [['2026-11-01', false, 'git']]);
  assert.match(md, /^- \*\*Which toolmenu ran\.\*\* The commits the 25 Oct, 1 Nov and 8 Nov runs recorded aren't in this checkout \(fetch the bench\/weekly branch\)\./m);
});
