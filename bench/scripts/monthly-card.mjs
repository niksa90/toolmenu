// node bench/scripts/monthly-card.mjs <outdir> <YYYY-MM>
// Renders <outdir>/card.html (written by monthly-report.py) to <outdir>/state-of-mcp-<YYYY-MM>.png,
// 1200x630 at 2x, for the report's og:image and for posting.
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out, month] = process.argv.slice(2);
if (!out || !month) { console.error('usage: monthly-card.mjs <outdir> <YYYY-MM>'); process.exit(2); }
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
await page.goto('file://' + path.resolve(out, 'card.html'));
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.resolve(out, `state-of-mcp-${month}.png`) });
await browser.close();
console.log(path.resolve(out, `state-of-mcp-${month}.png`));
