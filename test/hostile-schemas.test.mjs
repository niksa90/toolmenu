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
