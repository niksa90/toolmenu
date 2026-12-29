// bench/scripts/weekly-stats.py and bench-card.mjs on made-up weeks: the three numbers
// read from trend.tsv, servers.tsv and CHANGES.md, a gap where a week can't give one, the
// two cards and their this_week lines. Then where the README loads the card from: the
// real files are on the bench/weekly branch, so there are none here to check.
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
  run('python3', ['-I', 'bench/scripts/weekly-stats.py', dir]);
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

const cards = (latest) => {
  const dir = weeksDir();
  run('python3', ['-I', 'bench/scripts/weekly-stats.py', dir]);
  const path = join(dir, 'latest.json');
  writeFileSync(path, JSON.stringify({ ...JSON.parse(readFileSync(path, 'utf8')), ...latest }));
  run(process.execPath, ['bench/scripts/bench-card.mjs', dir, dir]);
  return ['light', 'dark'].map((theme) => readFileSync(join(dir, `bench-card-${theme}.svg`), 'utf8'));
};
const weekLines = (svg) => [...svg.matchAll(/^ {2}<text x="24" y="(\d+)" font-size="13"[^>]*>(.*)<\/text>$/gm)].map((m) => ({ y: Number(m[1]), text: m[2] }));
const height = (svg) => Number(svg.match(/^<svg [^>]*? height="(\d+)"/)[1]);

test('bench-card draws the this_week lines: markdown gone, tools in mono, cut to fit, escaped', () => {
  const long = `**long-mcp 1.0.0** added 3+ tools: ${Array.from({ length: 12 }, (_, i) => `\`a_long_tool_name_${i}\``).join(', ')}. toolmenu review: safe.`;
  for (const svg of cards({ this_week: ['**a-mcp 1.0.0** removed 1 tool: `old_tool`. toolmenu review: breaks callers.', '**b-mcp 2.0.0** added `<b>&"x"`.', long, 'a fourth line'] })) {
    const lines = weekLines(svg);
    assert.equal(lines.length, 3);
    assert.match(lines[0].text, /^a-mcp 1\.0\.0 removed 1 tool: <tspan font-family="[^"]*monospace">old_tool<\/tspan>\. toolmenu review: breaks callers\.$/);
    assert.match(lines[1].text, /^b-mcp 2\.0\.0 added <tspan [^>]*>&lt;b&gt;&amp;&quot;x&quot;<\/tspan>\.$/);
    const shown = lines[2].text.replace(/<[^>]+>/g, '');
    assert.match(shown, /^long-mcp 1\.0\.0 added 3\+ tools: a_long_tool_name_0, .*[^ ]…$/);
    // 852px at 13px: more than 100 characters fit, and 140 of mostly mono wouldn't.
    assert.ok(shown.length > 100 && shown.length < 140, `${shown.length} characters`);
    assert.doesNotMatch(svg, /\*\*|`|a fourth line/);
    // The footer stays below the last line, inside the card.
    const footer = Number(svg.match(/y="(\d+)" font-size="11"[^>]*>Runs /)[1]);
    assert.ok(lines[2].y + 13 < footer && footer < height(svg));
  }
});

test('bench-card draws nothing extra in a week with no lines', () => {
  const [none] = cards({ this_week: [] });
  const [one] = cards({ this_week: ['one line'] });
  assert.deepEqual(weekLines(none), []);
  assert.equal(height(none), 268);
  assert.ok(height(one) > height(none));
});

test("the README's card loads from bench/weekly, and says nothing that changes weekly", () => {
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  const urls = [...readme.matchAll(/(?:srcset|src|href)="([^"]*(?:bench-card-|latest\.json)[^"]*)"/g)].map((m) => m[1]);
  const raw = 'https://raw.githubusercontent.com/niksa90/toolmenu/bench/weekly/docs';
  assert.deepEqual(urls, [
    'https://github.com/niksa90/toolmenu/blob/bench/weekly/bench/results/weekly/latest.json',
    `${raw}/bench-card-dark.svg`,
    `${raw}/bench-card-light.svg`,
    `${raw}/bench-card-light.svg`,
  ]);
  const alt = readme.match(/bench-card-light\.svg"[^>]*? alt="([^"]*)"/)[1];
  assert.doesNotMatch(alt, /\d/);
});
