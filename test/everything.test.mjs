// session/output-schema and --call-everything, on test/fixtures/output-server.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { invent, synthesizeArgs, INVENTED } from '../dist/args.js';
import { autoScenario, scenarioYaml } from '../dist/auto.js';
import { parseScenario, starterScenario } from '../dist/session.js';
import { parse as parseYaml } from 'yaml';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { outputCheck, outputProblem } from '../dist/rules/output.js';
import { FIXTURES, menuOf, run, tempDir } from './helpers.mjs';

const SERVER = ['--', process.execPath, join(FIXTURES, 'output-server.mjs')];

test('invent: the schema\'s own value first, then a made-up one of the right type', () => {
  assert.equal(invent({ type: 'string', enum: ['a', 'b'] }), 'a');
  assert.equal(invent({ type: 'string', pattern: '^rec_[0-9]+$' }), 'rec_0');
  assert.equal(invent({ type: 'string', pattern: '^cus_', minLength: 10 }), 'cus_xxxxxx');
  assert.equal(invent({ type: 'integer' }), 1);
  // A oneOf refuses what two options take; an anyOf beside the fields asks for one of them.
  assert.equal(invent({ oneOf: [{ type: 'string', pattern: '^[0-9a-f]{24}$' }, { type: 'string' }] }), 'toolmenu-test');
  assert.equal(invent({ oneOf: [{ type: 'string', maxLength: 10 }, { type: 'string' }] }), 'toolmenu-test');
  assert.deepEqual(invent({ type: 'object', properties: { a: { type: 'string' }, b: { type: 'string' } }, anyOf: [{ required: ['a'] }, { required: ['b'] }] }), { a: 'toolmenu-test' });
  assert.deepEqual(invent({ type: 'array', items: { type: 'string' } }), [INVENTED]);
  assert.deepEqual(invent({ type: 'object', properties: { id: { type: 'string' }, n: { type: 'number' } }, required: ['id'] }), { id: INVENTED });
  assert.deepEqual(synthesizeArgs({ type: 'object', properties: { record_id: { type: 'string' } }, required: ['record_id'] }), { ok: false, missing: ['record_id'] });
  assert.deepEqual(synthesizeArgs({ type: 'object', properties: { record_id: { type: 'string' } }, required: ['record_id'] }, {}, { invent: true }).args, { record_id: INVENTED });
});

test('autoScenario with everything: every tool, writes included, and the scenario allows writes', () => {
  const tools = [
    { name: 'read_x', description: 'Read.', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } },
    { name: 'delete_x', description: 'Delete.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] }, annotations: { destructiveHint: true } },
    { name: 'unmarked', description: 'Something.', inputSchema: { type: 'object' } },
  ];
  const plain = autoScenario(menuOf(tools));
  assert.deepEqual(plain.called, ['read_x']);
  const all = autoScenario(menuOf(tools), { everything: true });
  assert.deepEqual([...all.called].sort(), ['delete_x', 'read_x', 'unmarked']);
  assert.deepEqual(all.skipped, []);
  assert.equal(all.scenario.allowWrites, true);
});

test('outputProblem: no structuredContent, or one that breaks the schema; a conforming one is fine', () => {
  const schema = { type: 'object', properties: { n: { type: 'number' } }, required: ['n'] };
  assert.equal(outputProblem(schema, { structuredContent: { n: 1 } }), undefined);
  assert.match(outputProblem(schema, { structuredContent: { n: 'one' } }), /\/n must be number/);
  assert.match(outputProblem(schema, {}), /no structuredContent/);
});

test('session/output-schema on a real session; --call-everything reaches the write and the tool needing an ID', async () => {
  const plain = await run(['session', '--auto', '--format', 'json', '--processes', '1', ...SERVER]);
  const r = JSON.parse(plain.stdout);
  const f = r.findings.find((x) => x.rule === 'session/output-schema');
  assert.ok(f, plain.stdout);
  assert.deepEqual(f.detail.map((d) => d.split(' ')[0]), ['bad_shape', 'no_structured']);
  assert.ok(!r.auto.called.includes('delete_all'));

  const log = join(tempDir(), 'calls.log');
  const all = await run(['session', '--auto', '--call-everything', '--format', 'json', '--processes', '1', '--env', `CALL_LOG=${log}`, ...SERVER]);
  const e = JSON.parse(all.stdout);
  assert.deepEqual([...e.auto.called].sort(), ['bad_shape', 'delete_all', 'get_record', 'good_shape', 'no_structured']);
  const calls = readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(calls.find((c) => c.name === 'get_record').arguments, { record_id: 'rec_0' });
  // Its "Record not found" is the right answer to a made-up ID: info, not a warning.
  const refused = e.findings.find((x) => x.rule === 'session/tool-error');
  assert.equal(refused.severity, 'info');
  assert.match(refused.message, /answered the made-up values with a tool error the model can read/);
});

test('--call-everything is refused over HTTP: a hosted server\'s tools act on real accounts', async () => {
  const r = await run(['session', '--auto', '--call-everything', 'https://example.com/mcp']);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /only runs a local stdio server/);
});

test('--call-everything: a failed call or an untested run is info, not an error (made-up values, no network)', async () => {
  const { session, parseScenario } = await import('../dist/session.js');
  const r = await session(
    { kind: 'stdio', command: process.execPath, args: [join(FIXTURES, 'output-server.mjs')] },
    parseScenario({ allow_writes: true, steps: ['list', { call: 'no_such_tool' }] }),
    { timeoutMs: 30000, processes: 1, auto: { called: [], skipped: [], everything: true } },
  );
  for (const f of r.findings.filter((x) => x.rule === 'session/step-failed' || x.rule === 'session/untested')) assert.equal(f.severity, 'info', f.message);
});

test('outputCheck: a result failing only format checks is marked formatOnly (many validators skip format)', () => {
  const schema = { type: 'object', properties: { url: { type: 'string', format: 'uri' }, n: { type: 'number' } }, required: ['url'] };
  assert.equal(outputCheck(schema, { structuredContent: { url: 'not a uri' } }).formatOnly, true);
  assert.equal(outputCheck(schema, { structuredContent: { url: 'not a uri', n: 'x' } }).formatOnly, false);
});

test('session/output-schema keeps the first hard failure even when a format warning came first', async () => {
  for (const [ids, severity, step] of [
    [[1, 1], 'warn', 1],
    [[1, 2, 2], 'error', 2],
    [[2, 1], 'error', 1],
  ]) {
    const scenario = join(tempDir(), 'records.json');
    const steps = ids.map((id) => ({ call: 'get_record', args: { record_id: `rec_${id}` } }));
    writeFileSync(scenario, JSON.stringify({ steps }));
    const result = await run(['session', '--scenario', scenario, '--format', 'json', '--processes', '1', ...SERVER]);
    const finding = JSON.parse(result.stdout).findings.find((x) => x.rule === 'session/output-schema');
    const scenarioIds = JSON.stringify(ids);
    assert.ok(finding, `${scenarioIds}: no session/output-schema finding`);
    assert.equal(finding.severity, severity, scenarioIds);
    assert.equal(finding.step, step, scenarioIds);
    assert.equal(finding.detail.length, 1, scenarioIds);
    assert.match(finding.detail[0], severity === 'error' ? /no structuredContent/ : /format/, scenarioIds);
  }
});

test('invent: a value the schema accepts, not one its own validation turns away', () => {
  const ajv = new Ajv2020({ strict: false, validateFormats: false, logger: false });
  for (const schema of [
    { type: 'string', pattern: '^[A-Z]{2,5}-\\d+$' },
    { type: 'string', pattern: '^(?:open|closed)$' },
    { type: 'string', pattern: '^[^/\\s]+/[^/\\s]+$' },
    { type: 'string', pattern: '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' },
    { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    { type: 'string', pattern: '^[a-z]+$', minLength: 8 },
    { type: 'string', minLength: 40 },
    { type: 'string', maxLength: 3 },
    { type: 'integer', minimum: 10, multipleOf: 25 },
    { type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 1 },
    { type: 'integer', maximum: -5 },
    { type: 'array', items: { type: 'string' }, minItems: 3, uniqueItems: true },
    { type: 'array', prefixItems: [{ type: 'string' }, { type: 'integer' }], items: false, minItems: 2 },
    { type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4 },
    { type: 'array', items: { type: 'string' }, maxItems: 0 },
  ]) {
    const value = invent(schema);
    assert.ok(ajv.validate(schema, value), `${JSON.stringify(schema)} got ${JSON.stringify(value)}`);
    assert.deepEqual(invent(schema), value, 'the same value every time');
  }
  // Nothing can satisfy these, or toolmenu can't read them: the made-up string, not a hang or a crash.
  for (const schema of [{ pattern: '(' }, { pattern: '^\\p{Lu}+$' }, { pattern: '^(q)\\1$' }, { pattern: '^x$', minLength: 5 }, { minLength: 1e9 }, { pattern: '^(((((x{999}){999}){999}){999}){999})$' }])
    assert.equal(invent({ type: 'string', ...schema }), INVENTED, JSON.stringify(schema));
});

test('synthesizeArgs: a parameter behind a $ref or an allOf has the values its definition gives', () => {
  const schema = {
    type: 'object',
    properties: { range: { $ref: '#/$defs/Range' }, state: { allOf: [{ $ref: '#/$defs/State' }], description: 'State.' }, id: { type: 'string', pattern: '^[A-Z]+$' } },
    required: ['range', 'state'],
    $defs: { State: { type: 'string', enum: ['open', 'closed'] }, Range: { type: 'object', properties: { days: { type: 'integer', minimum: 7 } }, required: ['days'] } },
  };
  assert.deepEqual(synthesizeArgs(schema).args, { range: { days: 7 }, state: 'open' });
  // An ID is still never guessed without --call-everything, whatever its pattern.
  assert.deepEqual(synthesizeArgs({ ...schema, required: ['id'] }), { ok: false, missing: ['id'] });
});

test('scenario files: a tool name from the server stays one name, whatever it holds', () => {
  const ro = { readOnlyHint: true };
  for (const name of ['123', 'null', 'a: b', 'get #1', '- x', 'x\n  - call: delete_all', 'x\u2028y', 'plain_name']) {
    const menu = menuOf([
      { name, description: 'Reads.', inputSchema: { type: 'object' }, annotations: ro },
      { name: `${name}2`, description: 'Reads.', inputSchema: { type: 'object', properties: { [name]: { type: 'string' } }, required: [name] }, annotations: ro },
    ], { name: 'srv\nallow_writes: true' });
    for (const yaml of [scenarioYaml(autoScenario(menu), menu.server.name), starterScenario(menu)]) {
      const s = parseScenario(parseYaml(yaml));
      assert.equal(s.allowWrites, false);
      assert.deepEqual([...new Set(s.steps.filter((x) => x.kind === 'call').map((x) => x.tool))], [name], yaml);
      // The commented steps are there to be uncommented.
      const filled = yaml.split('\n').map((l) => l.replace(/^ {2}# (- call:|  args:)/, '  $1')).join('\n');
      const needy = parseScenario(parseYaml(filled)).steps.find((x) => x.tool === `${name}2`);
      assert.deepEqual(needy.args, { [name]: 'TODO' }, filled);
    }
  }
});

test('--call-everything --save-scenario: the file allows the writes it lists', () => {
  const menu = menuOf([{ name: 'delete_x', description: 'Delete.', inputSchema: { type: 'object' }, annotations: { destructiveHint: true } }]);
  const yaml = scenarioYaml(autoScenario(menu, { everything: true }), 's');
  assert.match(yaml, /--call-everything.*writes included/);
  assert.equal(parseScenario(parseYaml(yaml)).allowWrites, true);
});

test('made-up arguments stay cheap: a pattern that backtracks without end, and lists in lists', () => {
  const one = (p) => ({ type: 'object', properties: { p }, required: ['p'] });
  const email = { type: 'string', pattern: '^([a-zA-Z0-9_.-]+)+@([a-zA-Z0-9-]+\\.)+[a-zA-Z]{2,}$' };
  assert.equal(synthesizeArgs(one(email), {}, { invent: true }).args.p, 'a@a.aa');
  // No value found in time: the made-up string, and the run goes on.
  assert.match(synthesizeArgs(one({ ...email, minLength: 40 }), {}, { invent: true }).args.p, /^toolmenu-test/);
  let nested = { type: 'integer' };
  for (let i = 0; i < 6; i++) nested = { type: 'array', minItems: 50, items: nested };
  assert.deepEqual(synthesizeArgs(one(nested)), { ok: false, missing: ['p'] });
  assert.ok(JSON.stringify(synthesizeArgs(one(nested), {}, { invent: true })).length < 10_000);
});

test('an unlock whose values stand behind a $ref (pydantic) is called with every one of them', () => {
  for (const [toolset, wrap] of [[{ $ref: '#/$defs/Toolset' }, (v) => v], [{ type: 'array', items: { $ref: '#/$defs/Toolset' } }, (v) => [v]]]) {
    const tool = { name: 'enable_toolset', description: 'Enable a toolset.', annotations: { readOnlyHint: true }, inputSchema: { type: 'object', $defs: { Toolset: { type: 'string', enum: ['issues', 'repos', 'actions'] } }, properties: { toolset }, required: ['toolset'] } };
    const { scenario } = autoScenario(menuOf([tool]));
    assert.deepEqual(scenario.steps.filter((s) => s.kind === 'call').map((s) => s.args.toolset), ['issues', 'repos', 'actions', 'issues'].map(wrap));
  }
});

test('a list that takes each item once gets different items that each fit', () => {
  const ajv = new Ajv2020({ strict: false, formats: { uuid: /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, date: /^\d{4}-\d\d-[0-2]\d$/, email: /^[^@]+@[^@]+$/ } });
  for (const items of [{ type: 'string', format: 'uuid' }, { type: 'string', format: 'date' }, { type: 'string', format: 'email' }, { type: 'string', maxLength: 13 }, { type: 'string', pattern: '^[a-z]{3}$' }, { type: 'integer', maximum: 1 }, { type: 'integer', multipleOf: 5 }, { type: 'object', properties: { a: { type: 'string' } }, required: ['a'] }]) {
    const schema = { type: 'array', uniqueItems: true, minItems: 3, items };
    const value = invent(schema);
    assert.ok(ajv.validate(schema, value), `${JSON.stringify(value)} for ${JSON.stringify(items)}`);
  }
});

test('--value reaches a parameter behind a root $ref', () => {
  const tool = { name: 't', description: 'T.', annotations: { readOnlyHint: true }, inputSchema: { type: 'object', $ref: '#/$defs/A', $defs: { A: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } } } };
  for (const key of ['id', 't.id']) {
    const plan = autoScenario(menuOf([tool]), { values: { [key]: { raw: 'abc', value: 'abc' } } });
    assert.deepEqual(plan.ignored, []);
    assert.deepEqual(plan.scenario.steps.find((s) => s.kind === 'call')?.args, { id: 'abc' });
  }
});

test('keywords beside a $ref add to what it asks for, and slow patterns cost a run, not every tool', () => {
  const menu = (tools) => ({ toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools });
  const args = (inputSchema) => autoScenario(menu([{ name: 't', description: 'T.', tokens: 1, inputSchema }]), { everything: true }).scenario.steps.filter((s) => s.kind === 'call').map((s) => s.args);
  const B = { type: 'object', properties: { a: { enum: ['x'] }, b: { enum: ['y'] } }, required: ['a'] };
  assert.deepEqual(args({ type: 'object', properties: { p: { $ref: '#/$defs/B', required: ['b'] } }, required: ['p'], $defs: { B } })[0], { p: { a: 'x', b: 'y' } });
  const names = Array.from({ length: 30 }, (_, j) => `p${j}`);
  const slow = (i) => ({ name: `t${i}`, description: 'T.', tokens: 1, inputSchema: { type: 'object', properties: Object.fromEntries(names.map((p, j) => [p, { type: 'string', minLength: 40, pattern: `^([a-z-]|.|x)+${i}_${j}\\d$` }])), required: names } });
  const start = performance.now();
  autoScenario(menu([0, 1, 2, 3].map(slow)), { everything: true });
  assert.ok(performance.now() - start < 15_000);
});

test('a number is the first the limits allow from the low end, not the largest', () => {
  const value = (n) => autoScenario({ toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools: [{ name: 't', description: 'T.', tokens: 1, inputSchema: { type: 'object', properties: { n }, required: ['n'] } }] }, { everything: true }).scenario.steps.find((s) => s.kind === 'call').args.n;
  assert.equal(value({ type: 'integer', minimum: 1, maximum: 86400, multipleOf: 60 }), 60);
  assert.equal(value({ type: 'integer', exclusiveMinimum: 0.5, maximum: 100 }), 1);
  assert.equal(value({ type: 'integer', maximum: -5, multipleOf: 10 }), -10);
  assert.equal(value({ type: 'number', exclusiveMinimum: 0, maximum: 0.5 }), 0.5);
});

test("a draft-07 tuple's default is judged place by place", () => {
  const args = (cell) => autoScenario({ toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools: [{ name: 't', description: 'T.', tokens: 1, annotations: { readOnlyHint: true }, inputSchema: { type: 'object', properties: { cell }, required: ['cell'] } }] }, {}).scenario.steps.find((s) => s.kind === 'call')?.args.cell;
  const tuple = { type: 'array', items: [{ type: 'string', pattern: '^[A-Z]+$' }, { type: 'integer' }], additionalItems: { type: 'boolean' } };
  assert.deepEqual(args({ ...tuple, default: ['A', 1] }), ['A', 1]);
  assert.deepEqual(args({ type: 'array', items: [{ type: 'number' }, { type: 'number' }], additionalItems: { type: 'boolean' }, default: [3, 4] }), [3, 4]);
});

test('--auto sends no object that breaks the schema\'s own if/then', () => {
  const c = { allOf: [{ type: 'object', properties: { k: { enum: ['a', 'b'] }, z: { type: 'string' } }, required: ['k'] }, { if: { properties: { k: { const: 'a' } } }, then: { required: ['z'] } }] };
  const plan = autoScenario({ toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools: [{ name: 't', description: 'T.', tokens: 1, annotations: { readOnlyHint: true }, inputSchema: { type: 'object', properties: { c }, required: ['c'] } }] }, {});
  assert.deepEqual(plan.skipped.map((s) => s.reason), ['needs values']);
});

test('one of two fields asked for is filled when a format says what they hold', () => {
  const field = { type: 'string', format: 'uri' };
  for (const key of ['anyOf', 'oneOf']) {
    const x = { type: 'object', properties: { url: field, site: field }, [key]: [{ required: ['url'] }, { required: ['site'] }] };
    const plan = autoScenario({ toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools: [{ name: 't', description: 'T.', tokens: 1, inputSchema: { type: 'object', properties: { x }, required: ['x'] } }] }, { everything: true });
    assert.deepEqual(plan.scenario.steps.find((s) => s.kind === 'call').args.x, { url: 'https://example.com' });
  }
});

test('an object its own schema turns away is filled further, union or not', () => {
  const sent = (x) => autoScenario({ toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools: [{ name: 't', description: 'T.', tokens: 1, inputSchema: { type: 'object', properties: { x }, required: ['x'] } }] }, { everything: true }).scenario.steps.find((s) => s.kind === 'call').args.x;
  const str = { type: 'string' };
  assert.equal(Object.keys(sent({ type: 'object', additionalProperties: str, minProperties: 1 })).length, 1);
  assert.deepEqual(Object.keys(sent({ type: 'object', properties: { a: str, b: str }, required: ['a'], dependentRequired: { a: ['b'] } })), ['a', 'b']);
  const ruled = sent({ type: 'object', properties: { k: { enum: ['a', 'b'] }, v: str }, required: ['k'], allOf: [{ if: { properties: { k: { const: 'a' } } }, then: { required: ['v'] } }] });
  assert.ok(ruled.k === 'b' || typeof ruled.v === 'string', JSON.stringify(ruled));
});

test('an optional unlock parameter runs every value it lists, null aside', () => {
  const sets = { type: 'string', enum: ['alpha', 'beta', 'gamma'] };
  const ref = { $ref: '#/$defs/Toolset' };
  const none = { type: 'null' };
  for (const [toolset, list] of [
    [{ anyOf: [ref, none], default: null }, false],
    [{ anyOf: [none, sets] }, false],
    [{ oneOf: [ref, { const: null }] }, false],
    [{ type: ['string', 'null'], enum: ['alpha', 'beta', 'gamma', null] }, false],
    [{ anyOf: [{ type: 'array', items: ref }, none] }, true],
  ]) {
    const tool = { name: 'enable_toolset', description: 'Enable a toolset.', tokens: 1, annotations: { readOnlyHint: true }, inputSchema: { type: 'object', $defs: { Toolset: sets }, properties: { toolset } } };
    const plan = autoScenario({ toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools: [tool] });
    const sent = plan.scenario.steps.filter((s) => s.tool === 'enable_toolset').map((s) => s.args.toolset);
    assert.deepEqual(sent, ['alpha', 'beta', 'gamma', 'alpha'].map((v) => (list ? [v] : v)), JSON.stringify(toolset));
  }
});

test('a value the schema gives is checked against its own limits before it is sent', () => {
  const ajv = new Ajv2020({ strict: false, validateFormats: false, logger: false });
  const str = { type: 'string' };
  const cases = [['query', { ...str, minLength: 5 }], ['query', { ...str, minLength: 25 }], ['search', { ...str, maxLength: 3 }], ['q', { ...str, enum: [null, 'a'] }], ['q', { ...str, maxLength: 2, enum: ['long', 'b'] }], ['link', { ...str, format: 'uri', minLength: 30 }]];
  for (const [p, schema] of cases) {
    const menu = { toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools: [{ name: 'find', description: 'Find.', tokens: 1, annotations: { readOnlyHint: true }, inputSchema: { type: 'object', properties: { [p]: schema }, required: [p] } }] };
    for (const everything of [false, true]) {
      const calls = autoScenario(menu, { everything }).scenario.steps.filter((s) => s.kind === 'call');
      if (everything) assert.ok(calls.length > 0);
      for (const c of calls) assert.ok(ajv.validate(schema, c.args[p]), `${JSON.stringify(schema)} got ${JSON.stringify(c.args[p])}`);
    }
  }
  assert.equal(synthesizeArgs({ type: 'object', properties: { query: str }, required: ['query'] }).args.query, 'test');
});
