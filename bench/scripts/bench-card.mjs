// The weekly bench as a scoreboard for the README: three numbers from latest.json, each
// with its last 8 runs from history.json as a sparkline. One SVG per colour scheme, pure
// SVG with system fonts, so GitHub and npm draw it as is.
// Usage: node bench/scripts/bench-card.mjs [weeks dir] [out dir]
//   (defaults: bench/results/weekly and docs; writes bench-card-light.svg and bench-card-dark.svg)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [weeks = 'bench/results/weekly', out = 'docs'] = process.argv.slice(2);
const latest = JSON.parse(readFileSync(join(weeks, 'latest.json'), 'utf8'));
const history = JSON.parse(readFileSync(join(weeks, 'history.json'), 'utf8'));

const themes = {
  dark: { bg: '#0d1117', panel: '#161b22', line: '#30363d', text: '#f0f6fc', muted: '#9da7b3', faint: '#6e7681', accent: '#8b7bf0', mark: '#5EEAB5' },
  light: { bg: '#ffffff', panel: '#f6f8fa', line: '#d0d7de', text: '#1f2328', muted: '#59636e', faint: '#818b98', accent: '#6E56CF', mark: '#1a7f5a' },
};
const sans = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const mono = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (n) => (n === null || n === undefined ? '–' : n.toLocaleString('en-US'));
const short = (week) => new Date(`${week}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const tiles = [
  { key: 'client_fails', lines: [`of ${fmt(latest.checked.hosted)} hosted servers`, 'fail in an MCP client'] },
  { key: 'menus_changed', lines: ['hosted menus changed since', 'last week (beyond dates and IDs)'] },
  { key: 'breaking_releases', lines: [`of ${fmt(latest.vendor_new_releases)} new vendor releases`, 'broke callers'] },
];

// The last 8 runs on one line; a week with no figure leaves a gap rather than a zero.
function sparkline(key, t, w, h) {
  const values = history.map((r) => r[key]);
  const known = values.filter((v) => v !== null && v !== undefined);
  const lo = Math.min(...known), hi = Math.max(...known);
  const x = (i) => (values.length === 1 ? w / 2 : (i * w) / (values.length - 1));
  const y = (v) => (hi === lo ? h / 2 : h - ((v - lo) / (hi - lo)) * h);
  const runs = [];
  values.forEach((v, i) => {
    if (v === null || v === undefined) return runs.push(null);
    if (!runs.length || runs[runs.length - 1] === null) runs.push([]);
    runs[runs.length - 1].push([x(i), y(v)]);
  });
  const paths = runs.filter(Boolean).map((pts) => pts.length > 1
    ? `<polyline points="${pts.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ')}" fill="none" stroke="${t.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<circle cx="${pts[0][0].toFixed(1)}" cy="${pts[0][1].toFixed(1)}" r="2" fill="${t.accent}"/>`);
  const dots = values.map((v, i) => (v === null || v === undefined ? `<circle cx="${x(i).toFixed(1)}" cy="${h}" r="1.5" fill="${t.line}"/>` : '')).join('');
  const last = values.length - 1;
  const end = values[last] === null || values[last] === undefined ? '' : `<circle cx="${x(last).toFixed(1)}" cy="${y(values[last]).toFixed(1)}" r="3.5" fill="${t.mark}"/>`;
  const span = known.length ? `${known.length === values.length ? '' : `${known.length} of `}${values.length} runs · low ${fmt(lo)}, high ${fmt(hi)}` : 'no runs with a figure yet';
  return { svg: `<rect x="-4" y="-6" width="${w + 8}" height="${h + 12}" fill="none"/>${dots}${paths.join('')}${end}`, span };
}

function card(theme) {
  const t = themes[theme];
  const W = 900, H = 268, tileW = 272, gap = 18, top = 64;
  const first = history[0].week, lastWeek = latest.week;
  const parts = tiles.map((tile, i) => {
    const sp = sparkline(tile.key, t, tileW - 36, 34);
    return `<g transform="translate(${24 + i * (tileW + gap)},${top})">
    <rect width="${tileW}" height="168" rx="10" fill="${t.panel}" stroke="${t.line}"/>
    <text x="18" y="52" font-size="40" font-weight="700" fill="${t.text}">${esc(fmt(latest[tile.key]))}</text>
    <text x="18" y="76" font-size="13" fill="${t.muted}">${esc(tile.lines[0])}</text>
    <text x="18" y="94" font-size="13" fill="${t.muted}">${esc(tile.lines[1])}</text>
    <g transform="translate(18,112)">${sp.svg}</g>
    <text x="18" y="160" font-size="11" fill="${t.faint}">${esc(sp.span)}</text>
  </g>`;
  });
  const label = `toolmenu's weekly bench, run of ${lastWeek}: ${fmt(latest.client_fails)} of ${fmt(latest.checked.hosted)} hosted servers fail in an MCP client, ${fmt(latest.menus_changed)} hosted menus changed since last week, ${fmt(latest.breaking_releases)} of ${fmt(latest.vendor_new_releases)} new vendor releases broke callers; ${fmt(latest.checked_total)} servers checked`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
  <rect width="${W}" height="${H}" rx="12" fill="${t.bg}"${theme === 'light' ? ` stroke="${t.line}"` : ''}/>
  <g font-family="${sans}">
  <text x="24" y="38" font-size="15" font-weight="600" fill="${t.text}">The weekly bench<tspan fill="${t.muted}" font-weight="400">, run of ${esc(lastWeek)}: ${esc(fmt(latest.checked_total))} servers checked</tspan></text>
  ${parts.join('\n  ')}
  <text x="24" y="${H - 16}" font-size="11" fill="${t.faint}">Runs ${esc(short(first))} to ${esc(short(lastWeek))} · hosted: the same ${esc(fmt(latest.checked.hosted))} servers every week · <tspan font-family="${mono}">bench/results/weekly/latest.json</tspan></text>
  </g>
</svg>
`;
}

for (const theme of Object.keys(themes)) writeFileSync(join(out, `bench-card-${theme}.svg`), card(theme));
