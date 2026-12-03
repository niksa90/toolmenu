// bench/scripts/build-vendors.py: a server given a dummy service (a URL, host or database
// that nothing answers) that then can't connect, or hangs, is the run's, not the server's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, tempDir } from './helpers.mjs';

function image(run, id, findings) {
  const d = join(run, id);
  mkdirSync(d, { recursive: true });
  const menu = { toolmenu: 1, server: { name: id, version: '1', protocolVersion: '2025-11-25' }, tools: [{ name: 'list', inputSchema: { type: 'object' } }], totalTokens: 10 };
  writeFileSync(join(d, 'snapshot.json'), JSON.stringify({ server: menu.server, tools: 1, totalTokens: 10, findings: [] }));
  writeFileSync(join(d, 'menu.json'), JSON.stringify(menu));
  writeFileSync(join(d, 'session.json'), JSON.stringify({ steps: [], findings }));
}

test('build-vendors: failures to reach a dummy service are the run\'s; argument errors, and servers without a service setting, stay', () => {
  const dir = tempDir(), run = join(dir, 'run'), out = join(dir, 'out');
  const refused = { rule: 'session/step-failed', severity: 'error', message: 'Calling esql failed: “error sending request for url (http://localhost:9/_query)”.' };
  const hung = { rule: 'session/server-unresponsive', severity: 'error', message: 'The server stopped answering at step 9.' };
  const args = { rule: 'session/tool-error', severity: 'warn', message: 'get_datasource returned an error: “either uid or name must be provided”.' };
  image(run, 'db', [refused, hung, args]);
  image(run, 'plain', [refused, hung]);
  image(run, 'ghost', [hung]);
  image(run, 'calm', [hung]);
  writeFileSync(join(dir, 'images.tsv'), [
    'db\tmcp/db@sha256:aa\thttps://example.com/db\tDB_HOST=http://localhost:9 DB_PASSWORD=toolmenu\t',
    'plain\tmcp/plain@sha256:bb\thttps://example.com/plain\tAPI_KEY=toolmenu\t',
    'ghost\tmcp/ghost@sha256:cc\thttps://example.com/ghost\tGHOST_KEY=toolmenu ACME_SECURITY_TOKEN=toolmenu MCP_SERVER_NAME=toolmenu\t',
    'calm\tmcp/calm@sha256:dd\thttps://example.com/calm\tCALM_DATABASE_URL=http://localhost:9\t',
  ].join('\n') + '\n');
  writeFileSync(join(run, 'status.txt'), 'ok db\nok plain\nok ghost\nok calm\n');
  const r = spawnSync('python3', ['-I', join(ROOT, 'bench/scripts/build-vendors.py'), out, join(dir, 'images.tsv'), run], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const fs = readFileSync(join(out, 'findings.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const find = (server, rule) => fs.find((f) => f.server.startsWith(server) && f.rule === rule);
  assert.equal(find('mcp/db', 'session/step-failed').kind, 'run');
  assert.equal(find('mcp/db', 'session/step-failed').needs_service, true);
  assert.equal(find('mcp/db', 'session/server-unresponsive').kind, 'run');
  assert.notEqual(find('mcp/db', 'session/tool-error').kind, 'run', 'an argument error is the server\'s');
  assert.notEqual(find('mcp/plain', 'session/step-failed').kind, 'run', 'no service setting: the server\'s');
  assert.notEqual(find('mcp/plain', 'session/server-unresponsive').kind, 'run');
  assert.notEqual(find('mcp/ghost', 'session/server-unresponsive').kind, 'run', 'GHOST, SECURITY_TOKEN and SERVER_NAME are not service settings');
  assert.notEqual(find('mcp/calm', 'session/server-unresponsive').kind, 'run', 'a hang with no failed connection before it stays the server\'s');
});
