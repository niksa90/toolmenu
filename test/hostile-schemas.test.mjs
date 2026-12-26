// What a server can put in a schema: values of the wrong kind, numbers past any list, and
// patterns that backtrack. diff says what it can, never throws, and doesn't take all day.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoScenario } from '../dist/auto.js';
import { starterScenario } from '../dist/session.js';
import { diffMenus } from '../dist/diff.js';

const menu = (x) => ({ toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools: [{ name: 't', description: 'T.', tokens: 1, inputSchema: { type: 'object', properties: { x } } }] });
const diff = (a, b) => diffMenus(menu(a), menu(b));
const rules = (a, b) => diff(a, b).findings.map((f) => f.rule);
const said = (a, b) => diff(a, b).findings.map((f) => `${f.class} ${f.rule}`);

const KEYWORDS = ['type', 'enum', 'const', 'properties', 'required', 'additionalProperties', 'patternProperties', 'propertyNames', 'items', 'prefixItems', 'additionalItems', 'anyOf', 'oneOf', 'allOf', 'not', 'if', 'then', '$ref', '$defs', 'pattern', 'format', 'minLength', 'maxLength', 'minItems', 'maxItems', 'minProperties', 'maxProperties', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'uniqueItems', 'description', 'default', 'deprecated'];
const JUNK = [null, true, false, 0, -1, 0.5, 5e9, 1e300, '', 'x', '(', [], [null], [1], ['a'], [[]], {}, { a: null }, { a: 1 }, { '(': {} }, { type: 'string' }];
const BASES = [{ type: 'string' }, { type: 'array', items: { type: 'string' } }, { type: 'object', properties: { a: { type: 'string' } } }, { type: 'array', prefixItems: [{ type: 'string' }] }, { anyOf: [{ type: 'string' }, { type: 'array' }] }];
// Unions inside unions, a definition's rules, a list of values, a map.
const OTHERS = [
  { anyOf: [{ oneOf: [{ type: 'string' }, { type: 'integer' }] }, { type: 'null' }] },
  { oneOf: [{ type: 'object', properties: { a: { const: 'x' } }, required: ['a'] }, { type: 'object', properties: { a: { const: 'y' } }, required: ['a'] }] },
  { allOf: [{ type: 'object', properties: { a: { type: 'string' } } }, { if: { required: ['a'] }, then: { required: ['b'] } }] },
  { type: 'object', additionalProperties: { enum: ['x', 1] }, patternProperties: { '^a': { type: 'integer' } } },
];

test('a keyword that holds the wrong thing never throws, on either side or both', () => {
  for (const base of BASES) {
    for (const k of KEYWORDS) {
      for (const v of JUNK) {
        const odd = { ...base, [k]: v };
        for (const [a, b] of [[base, odd], [odd, base], [odd, { ...odd, title: 'New' }], ...OTHERS.flatMap((o) => [[o, odd], [odd, o], [{ anyOf: [odd, { type: 'null' }] }, o]])]) {
          assert.doesNotThrow(() => diff(a, b), `${JSON.stringify(a)} → ${JSON.stringify(b)}`);
        }
      }
    }
  }
});

test('a pattern that backtracks through optionals or alternatives is cut off, and a minItems of a billion builds no list', () => {
  const n = 40;
  const start = performance.now();
  for (const atom of ['[a-z]?', '(a|a)', '(?:a|b|ab)']) {
    diff({ type: 'string', enum: ['a'.repeat(n + 1), '1'] }, { type: 'string', pattern: `^${atom.repeat(n)}\\d$` });
  }
  const list = { type: 'array', items: { type: 'string' }, minItems: 5e9 };
  assert.deepEqual(rules(list, { ...list, description: 'New.' }), ['diff/description']);
  assert.ok(performance.now() - start < 20_000);
});

test('patternProperties: read by the names each pattern matches', () => {
  const str = { type: 'string' };
  const record = { type: 'object', patternProperties: { '^(.*)$': str } };
  const map = { type: 'object', propertyNames: str, additionalProperties: str };
  for (const [a, b] of [[record, map], [map, record], [{ ...record, additionalProperties: false }, map]]) {
    assert.deepEqual(said(a, b).filter((s) => !s.includes('schema-equivalent')), [], JSON.stringify([a, b]));
  }
  assert.deepEqual(said(record, { ...map, additionalProperties: { type: 'integer' } }), ['breaking diff/param-type']);
  // Which names the changed part speaks of depends on the pattern.
  const headers = { type: 'object', patternProperties: { '^x-': str } };
  assert.deepEqual(rules(headers, { ...headers, additionalProperties: str }), ['diff/schema-other']);
  // A name the pattern already ruled.
  assert.deepEqual(said(headers, { ...headers, properties: { 'x-id': { type: 'integer' } } }).filter((s) => s.startsWith('breaking')), ['breaking diff/param-type']);
  assert.deepEqual(said(headers, { ...headers, properties: { 'x-id': str } }).filter((s) => s.startsWith('breaking')), []);
});

test('limits and closings written another way', () => {
  const safe = { minimum: Number.MIN_SAFE_INTEGER, maximum: Number.MAX_SAFE_INTEGER };
  assert.ok(said({ type: 'integer', ...safe }, { type: 'number', ...safe }).every((s) => !s.startsWith('breaking')));
  assert.deepEqual(rules({ type: 'integer', ...safe }, { type: 'number', ...safe }), ['diff/type-widened']);
  // A pattern or a length dropped beside its format only loosens; one added repeats the format.
  const uuid = { type: 'string', format: 'uuid' };
  assert.deepEqual(rules({ ...uuid, pattern: '^[0-9a-f-]{36}$' }, uuid), ['diff/constraint-relaxed']);
  assert.deepEqual(rules({ ...uuid, minLength: 36, maxLength: 36 }, uuid), ['diff/constraint-relaxed']);
  assert.deepEqual(rules(uuid, { ...uuid, pattern: '^[0-9a-f-]{36}$' }), ['diff/schema-other']);
  assert.deepEqual(rules(uuid, { ...uuid, minLength: 36, maxLength: 36 }), ['diff/schema-other']);
  const shut = (additionalProperties) => ({ type: 'object', properties: { a: { type: 'string' } }, additionalProperties });
  for (const [a, b] of [[{ not: {} }, false], [false, { not: {} }]]) assert.ok(rules(shut(a), shut(b)).every((r) => r === 'diff/schema-equivalent'));
});

test('a pattern slow on every listed value is given up on, not waited for a thousand times', () => {
  const menu = (d) => ({ toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools: [{ name: 't', description: d, tokens: 1, inputSchema: { type: 'object', properties: Object.fromEntries([0, 1, 2, 3].map((j) => [`p${j}`, { type: 'string', description: d, pattern: `^(a+)+b${j}$`, enum: Array.from({ length: 400 }, (_, i) => `${'a'.repeat(21)}!${i}`) }])) } }] });
  const start = performance.now();
  diffMenus(menu('A.'), menu('B.'));
  assert.ok(performance.now() - start < 15_000);
});

test('a session is planned for an unlock whose parameter holds the wrong thing', () => {
  const plans = [(m) => autoScenario(m), (m) => autoScenario(m, { everything: true }), (m) => starterScenario(m)];
  for (const base of BASES) {
    for (const k of KEYWORDS) {
      for (const v of JUNK) {
        const odd = { ...base, [k]: v };
        for (const toolset of [odd, { anyOf: [odd, { type: 'null' }] }, { type: 'array', items: odd }]) {
          for (const inputSchema of [{ type: 'object', properties: { toolset }, required: ['toolset'] }, { type: 'object', properties: { toolset }, [k]: v }]) {
            const menu = { toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools: [{ name: 'enable_toolset', description: 'Enable a toolset.', tokens: 1, inputSchema }] };
            for (const plan of plans) assert.doesNotThrow(() => plan(menu), JSON.stringify(inputSchema));
          }
        }
      }
    }
  }
});

test('definitions that only name each other are compared in seconds, not minutes', () => {
  const ref = (n, x = {}) => ({ $ref: `#/$defs/${n}`, ...x });
  const text = (maxLength) => ({ type: 'string', maxLength });
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  // One that lists itself many times, each a little differently or not at all.
  const itself = (n, x) => (max) => ({ D0: { anyOf: [...range(n).map((i) => ref('D0', x(i))), text(max)] } });
  const eachOther = (n, key) => (max) => Object.fromEntries(range(n).map((i) => [`D${i}`, { [key]: [...range(n).map((j) => ref(`D${j}`)), text(max + i)] }]));
  const fields = (n) => (max) => Object.fromEntries(range(n).map((i) => [`D${i}`, { type: 'object', properties: Object.fromEntries(range(n).map((j) => [`f${j}`, { anyOf: [ref(`D${j}`), text(max)] }])) }]));
  const cases = [];
  for (const n of [3, 5, 7, 12]) cases.push([`itself ${n}`, itself(n, () => ({}))], [`itself, titled ${n}`, itself(n, (i) => ({ title: `T${i}` }))], [`itself, limited ${n}`, itself(n, (i) => ({ minLength: i }))], ...['anyOf', 'oneOf', 'allOf'].map((k) => [`each other ${k} ${n}`, eachOther(n, k)]), [`fields ${n}`, fields(n)]);
  const root = ($defs) => ({ toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools: [{ name: 't', description: 'T.', tokens: 1, inputSchema: { type: 'object', properties: { x: ref('D0') }, $defs } }] });
  for (const [name, defs] of cases) {
    const start = performance.now();
    const d = diffMenus(root(defs(10)), root(defs(9)));
    assert.ok(d.findings.length > 0, `${name}: nothing said`);
    if (process.env.SHOW_TIMES) console.log(name, Math.round(performance.now() - start));
    assert.ok(performance.now() - start < 15_000, `${name}: ${Math.round(performance.now() - start)} ms`);
  }
});
