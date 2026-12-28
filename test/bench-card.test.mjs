// bench/scripts/weekly-stats.py and bench-card.mjs on made-up weeks: the three numbers
// read from trend.tsv, servers.tsv and CHANGES.md, a gap where a week can't give one, the
// README text between the markers, and the two cards. Then the committed card and README
// against the committed latest.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, tempDir } from './helpers.mjs';

const COLS = ['url', 'name', 'mode', 'tools', 'tokens', 'menu_hash', 'menu_hash_loose', 'tool_names'];
const OLD_COLS = COLS.filter((c) => c !== 'menu_hash_loose');
const tsv = (cols, rows) => [cols.join('\t'), ...rows.map((r) => cols.map((c) => r[c] ?? '').join('\t'))].join('\n') + '\n';
const server = (url, hash, loose) => ({ url, name: url, mode: 'open', tools: '1', tokens: '10', menu_hash: hash, menu_hash_loose: loose, tool_names: 't' });

// Week 1 has no loose hash (as before it was added), week 2 compares with week 1 on the
// exact hash only, week 3 has both: a changes beyond dates, b only in a date, c not at all.
const WEEKS = {
  '2026-11-01': { cols: OLD_COLS, rows: [server('a', 'a1'), server('b', 'b1'), server('c', 'c1')] },
  '2026-11-08': { cols: COLS, rows: [server('a', 'a2', 'A2'), server('b', 'b2', 'B1'), server('c', 'c1', 'C1')] },
  '2026-11-15': { cols: COLS, rows: [server('a', 'a3', 'A3'), server('b', 'b3', 'B1'), server('c', 'c1', 'C1')] },
};
const TREND = [
  'week\thosted\thosted_open\thosted_menus_changed\thosted_client_fails\thosted_with_findings\tstdio_rechecked\tstdio_client_fails\tvendors\tvendors_listing\tvendors_menus_changed\tdocker\tdocker_listing\tdocker_menus_changed',
  '2026-11-01\t3\t3\t0\t2\t1\t5\t0',
  '2026-11-08\t3\t3\t2\t1\t1\t4\t0\t10\t9\t2\t6\t6\t0',
  '2026-11-15\t3\t3\t2\t1\t1\t4\t0\t10\t9\t3\t6\t6\t1',
].join('\n') + '\n';
const changes = (breaking) => `### Menus that changed

- **a** (\`a\`): same tools, definitions changed (1 → 1 tools, ~10 → ~10 tokens) · review: **breaking**, ✗ don't accept as is.

### Vendors' own servers

10 this week.

- new release: \`acme-mcp@1.4.0\` → \`acme-mcp@1.5.0\`
- new release: \`other-mcp@2.0.0\` → \`other-mcp@2.0.1\`
- new release: \`third-mcp==0.1\` → \`third-mcp==0.2\`
- menu changed: \`acme-mcp@1.5.0\`: removed old_tool, older_tool (5 → 3 tools) · review: **${breaking}**, ✗ don't accept as is: 2 breaking changes.
- menu changed: \`other-mcp@2.0.1\`: added new_tool (2 → 3 tools) · review: **safe**, ✓ safe to accept.
- menu changed: \`no-release-mcp@1.0.0\`: same tools, definitions changed (2 → 2 tools) · review: **breaking**, ✗ don't accept as is.

### Docker's MCP catalog

- menu changed: \`mcp/thing\`: same tools, definitions changed (3 → 3 tools) · review: **breaking**, ✗ don't accept as is.
`;
const README = `# x

<!-- bench:card -->
<picture><img src="card.svg" width="900" alt="old"></picture>

<!-- bench:this-week -->
old
<!-- /bench:this-week -->

<!-- bench:trend -->
<!-- /bench:trend -->
`;

function weeksDir() {
  const dir = tempDir('toolmenu-bench-card-');
  writeFileSync(join(dir, 'trend.tsv'), TREND);
  for (const [week, { cols, rows }] of Object.entries(WEEKS)) {
    mkdirSync(join(dir, week, 'http'), { recursive: true });
    writeFileSync(join(dir, week, 'http', 'servers.tsv'), tsv(cols, rows));
    if (week !== '2026-11-01') writeFileSync(join(dir, week, 'CHANGES.md'), changes(week === '2026-11-15' ? 'breaking' : 'safe'));
  }
  return dir;
}

const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};

test('weekly-stats reads the three numbers from the run and says which it could not', () => {
  const dir = weeksDir();
  const readme = join(dir, 'README.md');
  writeFileSync(readme, README);
  run('python3', ['-I', 'bench/scripts/weekly-stats.py', dir, '--readme', readme]);
  const latest = JSON.parse(readFileSync(join(dir, 'latest.json'), 'utf8'));
  const history = JSON.parse(readFileSync(join(dir, 'history.json'), 'utf8'));

  assert.equal(latest.week, '2026-11-15');
  assert.equal(latest.client_fails, 1);
  // a changed beyond its dates; b's loose hash stayed, so it's only dates and IDs.
  assert.equal(latest.menus_changed, 1);
  assert.equal(latest.menus_changed_any, 2);
  // acme's release breaks callers; a breaking menu with no release, or Docker's, isn't counted.
  assert.equal(latest.breaking_releases, 1);
  assert.equal(latest.vendor_new_releases, 3);
  assert.equal(latest.checked_total, 3 + 4 + 10 + 6);
  assert.deepEqual(latest.gaps, []);
  assert.match(latest.this_week[0], /^\*\*acme-mcp 1\.5\.0\*\* removed 2 tools: `old_tool`, `older_tool`\. toolmenu review: breaks callers\.$/);
  assert.match(latest.this_week[1], /^\*\*other-mcp 2\.0\.1\*\* added 1 tool: `new_tool`\. toolmenu review: safe\.$/);
  assert.equal(latest.this_week.length, 2);

  assert.deepEqual(history.map((h) => h.week), ['2026-11-01', '2026-11-08', '2026-11-15']);
  assert.equal(history[0].menus_changed, null);
  assert.match(history[0].gaps.join(), /first run/);
  assert.equal(history[1].menus_changed, null);
  assert.match(history[1].gaps.join(), /2026-11-01's servers\.tsv has no menu_hash_loose/);
  assert.equal(history[1].breaking_releases, 0);

  const text = readFileSync(readme, 'utf8');
  assert.match(text, /alt="toolmenu's weekly bench, run on 2026-11-15: 1 of 3 hosted servers fail in an MCP client, 1 hosted menus changed since the week before, and 1 of 3 new vendor releases broke callers\. 23 servers checked in all\."/);
  assert.match(text, /> \[!NOTE\]\n> \*\*This week\*\*/);
  assert.doesNotMatch(text, /\nold\n/);
  assert.match(text, /x-axis \["11-01", "11-08", "11-15"\]\n {4}y-axis "servers" 0 --> 4\n {4}line \[2, 1, 1\]/);
});

test('weekly-stats refuses a README without the markers', () => {
  const dir = weeksDir();
  const readme = join(dir, 'README.md');
  writeFileSync(readme, '# no markers\n');
  const r = spawnSync('python3', ['-I', 'bench/scripts/weekly-stats.py', dir, '--readme', readme], { cwd: ROOT, encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /bench markers are missing/);
});

test('bench-card draws both schemes from latest.json, with nothing GitHub would strip', () => {
  const dir = weeksDir();
  run('python3', ['-I', 'bench/scripts/weekly-stats.py', dir]);
  const out = tempDir('toolmenu-bench-card-out-');
  run(process.execPath, ['bench/scripts/bench-card.mjs', dir, out]);
  for (const theme of ['light', 'dark']) {
    const svg = readFileSync(join(out, `bench-card-${theme}.svg`), 'utf8');
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(svg, /aria-label="toolmenu's weekly bench, run of 2026-11-15: 1 of 3 hosted servers fail in an MCP client, 1 hosted menus changed since last week, 1 of 3 new vendor releases broke callers; 23 servers checked"/);
    assert.doesNotMatch(svg, /<script|<foreignObject|@import|href=|url\(/);
    // a week with no figure leaves a gap: 1 of 3 runs on the menus line.
    assert.match(svg, /1 of 3 runs · low 1, high 1/);
  }
});

test("the committed card and README say what the committed latest.json says", () => {
  const latest = JSON.parse(readFileSync(join(ROOT, 'bench/results/weekly/latest.json'), 'utf8'));
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  assert.match(readme, new RegExp(`alt="toolmenu's weekly bench, run on ${latest.week}: ${latest.client_fails} of `));
  assert.match(readme, new RegExp(`\\*\\*This week\\*\\* \\(run of ${latest.week}`));
  for (const theme of ['light', 'dark']) {
    const svg = readFileSync(join(ROOT, `docs/bench-card-${theme}.svg`), 'utf8');
    assert.match(svg, new RegExp(`run of ${latest.week}: ${latest.client_fails} of `));
  }
});
