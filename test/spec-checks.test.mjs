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
