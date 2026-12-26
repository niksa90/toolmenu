import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { diffMenus } from '../dist/diff.js';
import { menuOf, run, tempDir, tool } from './helpers.mjs';

// What a tool returns, compared from the side of whoever reads it: more is what breaks.
const str = { type: 'string' };
const obj = (properties, required = Object.keys(properties), more = {}) => ({ type: 'object', properties, required, ...more });
const menu = (outputSchema, names = ['t'], more = {}) => menuOf(names.map((n) => ({ ...tool(n, ['a']), ...(outputSchema ? { outputSchema } : {}), ...more })), { name: 'fx', version: '1.0.0' });
const diff = (a, b, names) => diffMenus(menu(a, names), menu(b, names));
const said = (d) => d.findings.map((f) => `${f.rule.slice(5)} ${f.severity}/${f.class}: ${f.message.replace(/`/g, '')}`);
const one = (a, b) => said(diff(obj({ p: a }), obj({ p: b })));

test('a field that was always there and is gone, or may be left out, breaks readers', () => {
  const gone = diff(obj({ id: str, total: { type: 'number' } }), obj({ id: str }));
  assert.deepEqual(said(gone), ['output-changed warn/breaking: t.total is no longer in the result. It was always there, so whatever reads it gets nothing.']);
  assert.equal(gone.suggestedBump, 'major');
  assert.deepEqual(said(diff(obj({ id: str }), obj({ id: str }, []))), ['output-changed warn/breaking: t.id was always there and may now be left out. Whatever reads it without checking gets nothing.']);
});

test('a field that can hold more than it did breaks readers: a type, an option, a listed value', () => {
  assert.deepEqual(one(str, { type: ['string', 'null'] }), ['output-changed warn/breaking: t.p changed type: string → null|string. Results can now hold a null there, which the old schema ruled out.']);
  assert.deepEqual(one({ type: 'integer' }, str), ['output-changed warn/breaking: t.p changed type: integer → string. Results can now hold a string there, which the old schema ruled out.']);
  assert.deepEqual(one({ enum: ['open', 'closed'] }, { enum: ['open', 'closed', 'merged'] }), ['output-changed warn/breaking: t.p: can now also be merged. Code that handles every listed value has none for it.']);
  assert.deepEqual(one({ type: 'string', enum: ['open', 'closed'] }, str), ['output-changed warn/breaking: t.p: no longer limited to open, closed. Code that handles every listed value has none for the others.']);
  assert.match(one({ anyOf: [obj({ a: str }), { type: 'null' }] }, { anyOf: [obj({ a: str }), { type: 'null' }, { type: 'array', items: str }] })[0], /^output-changed warn\/breaking: t\.p: can now also be the array option/);
  assert.match(one({ anyOf: [obj({ a: str }), { type: 'null' }] }, {})[0], /^output-changed warn\/breaking: t\.p can now be any value, not only/);
});

test('new fields and stricter ones are minor, in one line per tool, a closed object included', () => {
  const closed = { additionalProperties: false };
  assert.deepEqual(said(diff(obj({ id: str }, ['id'], closed), obj({ id: str, a: str, b: str }, ['id', 'a'], closed))), ['output-added info/minor: The result of t: new fields: a, b.']);
  const d = diff(obj({ id: str, s: str, n: { type: ['string', 'null'] } }, ['id']), obj({ id: str, s: { enum: ['x'] }, n: str }, ['id', 's']));
  assert.deepEqual(said(d), ['output-added info/minor: The result of t: now always there: s; narrower than before: s, n.']);
  assert.equal(d.suggestedBump, 'minor');
});

test('limits, descriptions, optional fields gone and unlisted ones are notices', () => {
  assert.deepEqual(one({ type: 'string', maxLength: 10 }, { type: 'string', maxLength: 20 }), ['schema-other info/notice: The result of t: limits changed: p.']);
  assert.deepEqual(one({ ...str, description: 'A.' }, { ...str, description: 'B.' }), ['description info/notice: The result of t: the description changed at p.']);
  assert.deepEqual(said(diff(obj({ id: str, x: str }, ['id']), obj({ id: str }))), ['schema-other info/notice: The result of t: optional fields gone: x.']);
  const open = diff(obj({ id: str }, ['id'], { additionalProperties: false }), obj({ id: str }), ['t', 'u']);
  assert.deepEqual(said(open), ["schema-other info/notice: The results of 2 tools (t, u): may now hold fields it doesn't list (additionalProperties: false removed)."]);
  assert.equal(open.suggestedBump, 'patch');
});

test('declared, no longer declared, respelled, reordered, another dialect', () => {
  assert.match(said(diff(undefined, obj({ id: str })))[0], /^schema-other info\/notice: t now declares an outputSchema\./);
  assert.match(said(diff(obj({ id: str }), undefined))[0], /^output-changed warn\/breaking: t no longer declares an outputSchema\./);
  assert.match(said(diff(obj({ id: str }), undefined, ['t', 'u']))[0], /2 tools no longer declare an outputSchema: t, u\./);
  assert.deepEqual(said(diff(obj({ p: obj({ a: str }) }), { ...obj({ p: { $ref: '#/$defs/P' } }), $defs: { P: obj({ a: str }) } })), ['schema-equivalent info/notice: t: the output schema was restructured or respelled but describes the same results.']);
  assert.deepEqual(said(diff(obj({ a: str, b: str }, ['a', 'b']), obj({ b: str, a: str }, ['b', 'a']))), ['schema-equivalent info/notice: t: the output schema was restructured or respelled but describes the same results.']);
  assert.match(said(diff({ $schema: 'http://json-schema.org/draft-07/schema#', ...obj({ id: str }) }, { $schema: 'https://json-schema.org/draft/2020-12/schema', ...obj({ id: str }) }))[0], /^schema-dialect .*"http:\/\/json-schema\.org\/draft-07\/schema#" → "https:/);
});

test("a dialect switched in both of a tool's schemas is said once, in one tool or several", () => {
  const [d7, d20] = ['http://json-schema.org/draft-07/schema#', 'https://json-schema.org/draft/2020-12/schema'];
  const both = ($schema, names) => menuOf(names.map((n) => ({ name: n, description: 'T.', inputSchema: { $schema, ...obj({ a: str }) }, outputSchema: { $schema, ...obj({ id: str }) } })));
  for (const names of [['t'], ['t', 'u']]) assert.deepEqual(diffMenus(both(d7, names), both(d20, names)).findings.map((f) => f.rule), ['diff/schema-dialect'], names.join());
  const only = (outputSchema) => diff({ $schema: d7, ...obj({ id: str }) }, { $schema: d20, ...outputSchema }, ['t', 'u']);
  assert.match(said(only(obj({ id: str })))[0], /^schema-dialect info\/notice: The output schema declares a different JSON Schema dialect .* in 2 tools: t, u\.$/);
  assert.ok(only(obj({})).findings.some((f) => f.rule === 'diff/output-changed'));
});

test('a result that is no object, a malformed schema, and one that refers to itself: said, no crash', () => {
  assert.match(said(diff({ type: 'array', items: str }, { type: 'string' }))[0], /^output-changed warn\/breaking: t changed type: array → string\./);
  for (const odd of [{}, { type: 'object', properties: null }, { type: 'object', required: 'id' }, { type: 5 }]) assert.ok(diff(obj({ id: str }), odd).findings.length, JSON.stringify(odd));
  const node = (v) => ({ ...obj({ root: { $ref: '#/$defs/N' } }), $defs: { N: obj({ v, next: { $ref: '#/$defs/N' } }, ['v']) } });
  assert.match(said(diff(node(str), node({ type: ['string', 'null'] })))[0], /^output-changed .*\.v changed type: string → null\|string/);
});

test('a field that looks renamed: the gone one names the new one', () => {
  assert.match(said(diff(obj({ total_cost: { type: 'number' } }), obj({ totalCost: { type: 'number' } })))[0], /t\.total_cost is no longer in the result\..* totalCost is new beside it, and may be its new name\./);
});

test('the same change in several tools is one finding; the input schema is still judged as an input', () => {
  const d = diff(obj({ id: str, x: str }), obj({ id: str }), ['t', 'u', 'v']);
  assert.deepEqual(said(d), ['output-changed warn/breaking: x is no longer in the result in all 3 tools: t, u, v. It was always there, so whatever reads it gets nothing.']);
  const input = diffMenus(menuOf([tool('t', ['a', 'b'])]), menuOf([tool('t', ['a'])]));
  assert.ok(input.findings.some((f) => f.rule === 'diff/param-removed' || f.rule === 'diff/param-dropped'));
});

test('review accepts it, and its verdict says how many breaking changes it lets by', async () => {
  const dir = tempDir();
  const file = (name, schema) => (writeFileSync(join(dir, name), JSON.stringify(menu(schema))), join(dir, name));
  const files = [file('a.json', obj({ id: str, x: str })), file('b.json', obj({ id: str }))];
  const lenient = await run(['review', ...files]);
  assert.equal(lenient.code, 0, lenient.stdout);
  assert.match(lenient.stdout, /✓ safe to accept: 1 breaking change, none at or above error, and no new finding at or above error\./);
  const strict = await run(['review', '--fail-on', 'warn', ...files]);
  assert.equal(strict.code, 1);
  assert.match(strict.stdout, /don't accept as is: 1 breaking change/);
});

test('a schema too large to expand: definitions added and removed are said, no crash', () => {
  const big = (extra) => {
    const $defs = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`D${i}`, obj(Object.fromEntries(['a', 'b', 'c', 'd'].map((k) => [k, i ? { $ref: `#/$defs/D${i - 1}` } : str])))]));
    return { ...obj({ top: { $ref: '#/$defs/D11' } }), $defs: { ...$defs, ...extra } };
  };
  for (const [a, b] of [[big({}), big({ X: str })], [big({ X: str }), big({})]]) assert.match(said(diff(a, b)).join('\n'), /^schema-other .*the output schema changed in a way toolmenu doesn't classify\.$/m);
});

test('beside an allOf of rules, and an id no value can be made up for, a break is still one', () => {
  const rows = (status, id) => obj({ items: { type: 'array', items: { ...obj({ id, kind: str, status }), allOf: [{ if: { properties: { kind: { const: 'a' } } }, then: { required: ['x'] } }, { if: { properties: { kind: { const: 'b' } } }, then: { required: ['y'] } }] } } });
  for (const id of [str, { type: 'string', pattern: '^(?=.*[0-9])(?=.*[a-f])[0-9a-f]{8}-(?!0000)[0-9a-f]{4}$' }]) {
    const d = diff(rows(str, id), rows({ type: ['string', 'null'] }, id));
    assert.match(said(d)[0], /^output-changed .*items\[\]\.status changed type: string → null\|string/, JSON.stringify(id));
    assert.equal(d.suggestedBump, 'major');
  }
  assert.match(one(obj({ allOf: str }), obj({ allOf: { type: ['string', 'null'] } }))[0], /^output-changed /);
});

test('the same field lost from two different objects is two changes', () => {
  const d = diff(obj({ user: obj({ id: str, name: str }), repo: obj({ url: str, name: str }) }), obj({ user: obj({ id: str }), repo: obj({ url: str }) }));
  assert.deepEqual(said(d).map((m) => /t\.\w+\.name/.exec(m)[0]), ['t.user.name', 't.repo.name']);
  assert.equal(d.classes.breaking.changes, 2);
});

test('both schemas respelled: each said as what it is, each tool named once', () => {
  const inline = obj({ p: obj({ a: str }) });
  const shared = { ...obj({ p: { $ref: '#/$defs/P' } }), $defs: { P: obj({ a: str }) } };
  const both = (s, names) => menuOf(names.map((n) => ({ name: n, description: 'T.', inputSchema: s, outputSchema: s })));
  const two = diffMenus(both(inline, ['t', 'u']), both(shared, ['t', 'u'])).findings.map((f) => f.message);
  assert.equal(two.length, 2);
  assert.match(two[0], /^2 tools were restructured or respelled .*accept the same input.*\. t, u\.$/);
  assert.match(two[1], /^The output schema was restructured or respelled but describes the same results in 2 tools: t, u\.$/);
  assert.equal(diffMenus(both(inline, ['t']), both(shared, ['t'])).findings.length, 2);
});

test('outputSchema: null is none, and other values that are no object do not crash', () => {
  const as = (outputSchema) => menuOf([{ ...tool('t', ['a']), outputSchema }]);
  assert.deepEqual(diffMenus(menuOf([tool('t', ['a'])]), as(null)).findings, []);
  assert.deepEqual(diffMenus(as(null), menuOf([tool('t', ['a'])])).findings, []);
  assert.match(said(diffMenus(as(obj({ id: str })), as(null)))[0], /^output-changed .*no longer declares an outputSchema/);
  for (const odd of [true, false, 'x', 5, []]) for (const pair of [[as(odd), as(obj({ id: str }))], [as(obj({ id: str })), as(odd)]]) assert.ok(diffMenus(...pair).findings.length, JSON.stringify(odd));
});

test('more than eight fields: all of them in detail, and two different lists are two changes', () => {
  const eight = Object.fromEntries('abcdefgh'.split('').map((k) => [k, str]));
  const t = (name, props) => ({ ...tool(name, ['q']), outputSchema: obj(props) });
  const d = diffMenus(menuOf([t('t', { id: str }), t('u', { id: str })]), menuOf([t('t', { id: str, ...eight, cost: str }), t('u', { id: str, ...eight, owner: str })]));
  assert.equal(d.findings.length, 2);
  assert.match(d.findings[0].message, /and 1 more/);
  assert.match(d.findings[0].detail.join(), /cost/);
  assert.match(d.findings[1].detail.join(), /owner/);
});

test('a tool replaced by another with the same parameters is a rename only; a renamed one keeps its results compared', () => {
  const t = (name, props) => ({ ...tool(name, ['id']), outputSchema: obj(props) });
  const swap = (a, b) => diffMenus(menuOf([t('get_invoice', a)]), menuOf([t('get_quote', b)])).findings.filter((f) => f.class === 'breaking').map((f) => f.rule);
  assert.deepEqual(swap({ total: str, due: str }, { price: str, valid: str }), ['diff/tool-renamed']);
  assert.deepEqual(swap({ total: str, due: str }, { total: str }), ['diff/tool-renamed', 'diff/output-changed']);
});

test('a break the comparison can only call a limit is found by trying values', () => {
  const contact = (status, required = ['status']) => obj({ contact: { ...obj({ email: str, phone: str, ...(status ? { status } : {}) }, required), anyOf: [{ required: ['email'] }, { required: ['phone'] }] } });
  for (const [what, next] of [['null', contact({ type: ['string', 'null'] })], ['optional', contact(str, [])], ['gone', contact(undefined, [])]]) {
    const d = diff(contact(str), next);
    assert.ok(d.findings.some((f) => f.rule === 'diff/output-changed'), `${what}: ${said(d).join('\n')}`);
    assert.equal(d.suggestedBump, 'major');
  }
  // Limits alone, and fields a closed object didn't list, stay what they are.
  for (const [x, y] of [[{ type: 'integer', maximum: 5 }, { type: 'integer', maximum: 9 }], [{ ...str, pattern: '^a' }, str], [obj({ a: str }, ['a'], { additionalProperties: false }), obj({ a: str, b: str })]]) assert.ok(!said({ findings: diff(obj({ p: x }), obj({ p: y })).findings }).join().includes('output-changed'));
});

test('a deep field with an allOf of its own: found where it is', () => {
  const name = (type) => ({ type, allOf: [{ pattern: '^a' }, { pattern: 'b$' }] });
  const deep = (type) => obj({ pages: { type: 'array', items: obj({ rows: { type: 'array', items: obj({ user: obj({ name: name(type) }) }) } }) } });
  assert.match(said(diff(deep('string'), deep(['string', 'null'])))[0], /^output-changed .*user\.name changed type: string → null\|string/);
  const wide = (type) => obj({ p: obj({ ...Object.fromEntries(Array.from({ length: 39 }, (_, i) => [`f${i}`, str])), last: name(type) }) });
  assert.match(said(diff(wide('string'), wide(['string', 'null'])))[0], /^output-changed .*p\.last/);
});

test('a renamed tool: a root $ref is followed, a schema dropped or unlike the old one is said', () => {
  const root = (props) => ({ $ref: '#/$defs/R', $defs: { R: obj(props) } });
  const t = (name, outputSchema) => menuOf([{ ...tool(name, ['id']), ...(outputSchema ? { outputSchema } : {}) }]);
  const rename = (a, b) => said(diffMenus(t('get_a', a), t('get_b', b))).filter((m) => !/tool-renamed/.test(m));
  assert.match(rename(root({ x: str, y: str }), root({ x: str }))[0], /^output-changed .*get_b\.y is no longer in the result/);
  assert.match(rename(obj({ x: str }), undefined)[0], /^output-changed .*no longer declares/);
  assert.deepEqual(rename(obj({ x: str }), obj({ y: str })), ["schema-other info/notice: get_b returns few of the fields get_a did, so their results aren't compared."]);
});

test('a dialect switch the input finding leaves out is said of the output', () => {
  const m = ($schema, more) => menuOf([{ name: 't', description: 'T.', inputSchema: { $schema, ...obj({ a: str }), ...more }, outputSchema: { $schema, ...obj({ id: str }) } }]);
  assert.ok(said(diffMenus(m('http://json-schema.org/draft-07/schema#', {}), m('https://json-schema.org/draft/2020-12/schema', { not: { required: ['z'] } }))).some((f) => /^schema-dialect .*the output schema/.test(f)));
});

test('the rename hint goes to the field beside the new one', () => {
  const d = said(diff(obj({ total_cost: str, sub: obj({ total_cost: str }) }), obj({ sub: obj({ totalCost: str }) })));
  const by = (place) => d.find((m) => m.includes(`${place} is no longer`));
  assert.match(by('t.sub.total_cost'), /totalCost is new beside it/);
  assert.doesNotMatch(by('t.total_cost'), /new name/);
});

test('fields described where the old schema only said object are new fields', () => {
  const rows = (items) => obj({ rows: { type: 'array', items } });
  assert.deepEqual(said(diff(rows({ type: 'object' }), rows(obj({ id: str, n: str })))), ['output-added info/minor: The result of t: new fields: rows[].id, rows[].n.']);
});

const uuid = { type: 'string', pattern: '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' };
const breaks = (a, b) => said(diff(a, b)).filter((m) => m.startsWith('output-changed'));

test('an allOf elsewhere with a field of the same name does not hide a break', () => {
  const result = (id) => obj({ result: obj({ owner: { allOf: [{ properties: { id: { type: 'string', pattern: '^usr_' } } }, { properties: { id: { type: 'string', pattern: '^[a-z_0-9]+$' } } }] }, item: obj({ id }) }) });
  assert.match(breaks(result(str), result({ type: ['string', 'null'] }))[0], /t\.result\.item\.id changed type/);
});

test('a break beside a union of required lists, two lists deep or beside a uuid, is found', () => {
  const contact = (status, more = {}) => ({ ...obj({ ...more, email: str, phone: str, status }, [...Object.keys(more), 'status']), anyOf: [{ required: ['email'] }, { required: ['phone'] }] });
  const deep = (c) => obj({ p: { type: 'array', items: obj({ q: { type: 'array', items: obj({ c }) } }) } });
  const nullable = { type: ['string', 'null'] };
  assert.equal(breaks(obj({ contact: contact(str, { id: uuid }) }), obj({ contact: contact(nullable, { id: uuid }) })).length, 1);
  assert.equal(breaks(deep(contact(str)), deep(contact(nullable))).length, 1);
  assert.equal(breaks(deep(contact(str, { id: uuid })), deep(contact(nullable, { id: uuid }))).length, 1);
});

test('a result that is a list or a union is judged by what it holds', () => {
  const list = (props) => ({ type: 'array', items: obj(props) });
  assert.deepEqual(breaks(list({ id: str, x: str }), list({ id: str })), ['output-changed warn/breaking: t[].x is no longer in the result. It was always there, so whatever reads it gets nothing.']);
  assert.deepEqual(said(diff(list({ id: str }), list({ id: str, x: str }))), ['output-added info/minor: The result of t: new fields: [].x.']);
  const either = (ok) => ({ type: 'object', anyOf: [obj({ status: { const: 'ok' }, ...ok }), obj({ status: { const: 'err' }, message: str })] });
  const lost = breaks(either({ data: str }), either({}));
  assert.equal(lost.length, 1);
  assert.match(lost[0], /t\(status="ok"\)\.data is no longer in the result/);
  assert.doesNotMatch(JSON.stringify(diff(either({ data: str }), either({}))), /\\u0001/);
  // Definitions stay where the $refs look for them.
  const shared = (props) => ({ type: 'array', items: { $ref: '#/$defs/R' }, $defs: { R: obj(props) } });
  assert.match(breaks(shared({ id: str, x: str }), shared({ id: str }))[0], /t\[\]\.x is no longer/);
  assert.match(breaks(obj({ id: str }), { type: 'array', items: obj({ id: str }) })[0], /t changed type: object → array/);
});

test('fields with a union of required lists beside them, at the root: both are compared', () => {
  const root = (method, more = {}, option = ['reason']) => ({ ...obj({ method, id: str, reason: str, body: str, ...more }, ['method', 'id']), oneOf: [{ type: 'object', required: ['body'] }, { type: 'object', required: option }] });
  assert.match(breaks(root({ enum: ['a'] }), root({ enum: ['a', 'b'] }))[0], /t\.method can now also be "b"|t\.method.*b/);
  assert.match(breaks(root(str), root({ type: ['string', 'null'] }))[0], /t\.method changed type/);
  assert.deepEqual(breaks(root(str), root(str, { extra: str })), []);
});

test('one part of an allOf is not judged without the others', () => {
  const p = (...parts) => obj({ p: { allOf: parts } });
  const wide = obj({ c: { type: ['string', 'null'] } }, []);
  const listed = (c) => obj({ b: { type: 'boolean' }, c }, ['c']);
  assert.deepEqual(breaks(p(wide, listed({ enum: ['x', 'y'] })), p(wide, listed({ anyOf: [{ oneOf: [{ const: 'x' }, { const: 'y' }] }] }))), []);
});

test('a union at the root beside fields: an option more, less, stricter, or the fields moved into it', () => {
  const ok = (more = {}) => obj({ status: { const: 'ok' }, data: str, ...more });
  const err = obj({ status: { const: 'err' }, message: str });
  const root = (...anyOf) => ({ ...obj({ id: str }), anyOf });
  assert.deepEqual(breaks(root(ok(), err), root(ok())), []);
  assert.equal(diff(root(ok()), root(ok(), err)).suggestedBump, 'major');
  assert.match(said(diff(root(ok(), err), root(ok({ extra: str }), err))).join(), /output-added info\/minor.*new fields: \(status="ok"\)\.extra/);
  const moved = { ...obj({ id: str }), anyOf: [obj({ kind: { const: 'a' }, data: str }), obj({ kind: { const: 'b' }, data: str, x: str })] };
  assert.deepEqual(breaks(obj({ id: str, kind: str, data: str }), moved), []);
  // A field the union says nothing of still counts.
  assert.match(breaks({ ...obj({ id: str, n: str }), anyOf: [ok(), err] }, { ...obj({ id: str }), anyOf: [ok({ extra: str }), err] })[0], /t\.n is no longer/);
});

test('a change in one option that another option already allowed is no break', () => {
  const p = (n, required, union = 'anyOf') => obj({ p: { [union]: [obj({ id: str, ...n }, required), { type: 'object' }] } });
  assert.deepEqual(breaks(p({ n: { type: 'integer' } }, ['id', 'n']), p({ n: { type: ['integer', 'null'] } }, ['id', 'n'])), []);
  assert.deepEqual(breaks(p({ n: { type: 'integer' } }, ['id', 'n'], 'oneOf'), p({ n: { type: 'integer' } }, ['id'], 'oneOf')), []);
});

test('a break beside a required field with a format is found', () => {
  for (const format of ['uuid', 'date-time', 'uri']) {
    const contact = (status) => obj({ contact: { ...obj({ id: { ...str, format }, email: str, phone: str, status }, ['id', 'status']), anyOf: [{ required: ['email'] }, { required: ['phone'] }] } });
    assert.equal(breaks(contact(str), contact({ type: ['string', 'null'] })).length, 1, format);
  }
});

test('a whole result that can now be null or a list, with an $id or a reference to itself', () => {
  for (const type of ['null', 'array']) assert.equal(diff(obj({ a: str }), { ...obj({ a: str }), type: ['object', type] }).suggestedBump, 'major');
  const list = (items) => ({ $id: 'https://x.example/y', type: 'array', items });
  assert.match(breaks(list(obj({ a: str, b: str })), list(obj({ a: str })))[0], /t\[\]\.b is no longer/);
  const tree = (type) => ({ anyOf: [{ type }, { type: 'array', items: { $ref: '#' } }] });
  assert.ok(breaks(tree('string'), tree('integer')).length >= 1);
  assert.deepEqual(said(diff(tree('string'), { ...tree('string'), description: 'A tree.' })).filter((m) => !/description/.test(m)), []);
});

test('a renamed tool whose one field changed type is still compared', () => {
  const t = (name, result) => menuOf([{ ...tool(name, ['id']), outputSchema: obj({ result }) }]);
  for (const [a, b] of [[str, { type: ['string', 'null'] }], [{ type: 'integer' }, { type: 'number' }], [str, { type: 'array', items: str }]]) {
    assert.match(said(diffMenus(t('get_a', a), t('get_b', b))).join('\n'), /output-changed .*get_b\.result changed type/);
  }
});

test('at the root: the values of a pattern, and a field an allOf part describes', () => {
  const map = (type) => ({ type: 'object', patternProperties: { '^x': { type } } });
  assert.equal(breaks(map('string'), map('integer')).length, 1);
  const part = (...of) => ({ ...obj({ y: str }), allOf: of });
  const typed = (id) => ({ properties: { ...(id ? { id } : {}) }, required: id ? ['id'] : [], additionalProperties: str });
  assert.ok(breaks(part(typed(str)), part(typed({ type: ['string', 'null'] }))).length >= 1);
});

test('many limits changed do not use up the search for a break', () => {
  const contact = (status) => ({ ...obj({ email: str, phone: str, status }, ['status']), anyOf: [{ required: ['email'] }, { required: ['phone'] }] });
  const many = (max, status) => obj({ ...Object.fromEntries(Array.from({ length: 90 }, (_, i) => [`f${i}`, { ...str, maxLength: max }])), c: contact(status) });
  assert.equal(breaks(many(10, str), many(20, { type: ['string', 'null'] })).length, 1);
  // Past what is tried, it says so.
  const wide = (status) => obj(Object.fromEntries(Array.from({ length: 230 }, (_, i) => [`c${i}`, contact(status)])));
  assert.ok(said(diff(wide({ type: ['string', 'null'] }), wide(str))).some((m) => /30 top-level fields not checked/.test(m)));
});

test('a new field of a map must hold what the map held', () => {
  const map = (more) => ({ type: 'object', additionalProperties: str, ...more });
  assert.deepEqual(breaks(map({}), map({ properties: { n: { type: 'integer' } }, required: ['n'] })).map((m) => m.slice(0, 70)), ['output-changed warn/breaking: t.n changed type: string → integer. Resu']);
  assert.deepEqual(breaks(map({}), map({ properties: { n: str }, required: ['n'] })), []);
});

test('a field one allOf part stops requiring and another still requires is still there', () => {
  const p = (first) => obj({ p: { allOf: [first, { properties: { id: { type: 'string', pattern: 'b$' } }, required: ['id'] }] } });
  const id = { id: { type: 'string', pattern: '^a' } };
  assert.deepEqual(breaks(p({ properties: id, required: ['id'] }), p({ properties: id })), []);
  assert.deepEqual(breaks(p({ properties: id, required: ['id'], additionalProperties: str }), p({ properties: {}, additionalProperties: str })), []);
});

test('the same change to the whole result of two tools is said of the results', () => {
  const two = (outputSchema) => menuOf(['t', 'u'].map((n) => ({ ...tool(n, ['id']), outputSchema })));
  assert.match(said(diffMenus(two(obj({ a: str })), two({ type: 'array', items: str })))[0], /^output-changed warn\/breaking: The result changed type: object → array in 2 tools/);
});

test('a break read off one part of a schema is held to the whole of it', () => {
  // Split into its own cases: every new value was allowed.
  const open = obj({ status: { enum: ['ok', 'err'] }, data: str, error: str }, ['status']);
  const cases = { anyOf: [obj({ status: { const: 'ok' }, data: str }), obj({ status: { const: 'err' }, error: str })] };
  for (const at of [(p) => p, (p) => obj({ p }), (p) => obj({ rows: { type: 'array', items: p } })]) assert.deepEqual(breaks(at(open), at(cases)), []);
  // A union beside the fields still guarantees one.
  const oneOf = [1, 2].map((k) => obj({ k: { const: k }, id: str }));
  const base = (props, required) => ({ ...obj(props, required), oneOf });
  const n = { type: 'integer' };
  for (const next of [base({ n }), base({ id: str, n }, ['n']), base({ id: { type: ['string', 'null'] }, n })]) {
    assert.deepEqual(breaks(base({ id: str, n }), next), []);
    assert.deepEqual(breaks(obj({ p: base({ id: str, n }) }), obj({ p: next })), []);
  }
  assert.equal(breaks(base({ id: str, n }), base({ id: str })).length, 1);
});

test('a break among many required fields, or beside a deep one, is found', () => {
  const p = (status, count) => obj({ p: { ...obj({ ...Object.fromEntries(Array.from({ length: count }, (_, i) => [`f${i}`, str])), deep: obj({ a: obj({ b: obj({ c: obj({ d: str }) }) }) }), email: str, phone: str, status }, [...Array.from({ length: count }, (_, i) => `f${i}`), 'deep', 'status']), anyOf: [{ required: ['email'] }, { required: ['phone'] }] } });
  for (const count of [3, 60]) assert.equal(breaks(p(str, count), p({ type: ['string', 'null'] }, count)).length, 1);
  const map = (type) => obj({ ...Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`f${i}`, str])) }, undefined, { patternProperties: { '^x': { type } } });
  assert.equal(breaks(map('string'), map('integer')).length, 1);
});

test('a renamed tool that stops declaring its result, or returns a union', () => {
  const t = (name, outputSchema) => menuOf([{ ...tool(name, ['id']), outputSchema }]);
  const rename = (a, b) => said(diffMenus(t('get_a', a), t('get_b', b))).filter((m) => !/tool-renamed/.test(m)).join('\n');
  assert.match(rename(obj({ id: str }), {}), /output-changed .*no longer says what the result holds/);
  assert.match(rename(obj({ id: str }), undefined), /output-changed .*no longer declares/);
  assert.match(rename({}, obj({ id: str })), /now says what the result holds/);
  assert.match(rename(obj({ id: str, n: str }), { anyOf: [obj({ id: str, n: str }), obj({ err: str })] }), /output-changed .*err/);
});

test('a field called $id, one change said once, new fields beside a nested union, and outputSchema: false', () => {
  const either = (v) => ({ type: 'object', anyOf: [obj({ $id: str, v }), obj({ w: str })] });
  assert.equal(breaks(either(str), either({ type: ['string', 'null'] })).length, 1);
  const cases = [obj({ status: { const: 'ok' } }), obj({ status: { const: 'err' } })];
  assert.equal(breaks(obj({ id: str, n: str }), { ...obj({ id: str }), anyOf: cases }).filter((m) => /n is no longer/.test(m)).length, 1);
  const p = (more = {}) => obj({ p: { ...obj({ a: str, b: str, ...more }, Object.keys(more)), anyOf: [{ required: ['a'] }, { required: ['b'] }] } });
  assert.deepEqual(said(diff(p(), p({ c: str }))), ['output-added info/minor: The result of t: new fields: p.c.']);
  const t0 = (more) => menuOf([{ ...tool('t', ['id']), ...more }]);
  assert.match(said(diffMenus(t0({}), t0({ outputSchema: false })))[0], /^schema-other .*now declares/);
});

test('a break in a later option of a union, and beside one that is never taken', () => {
  const legacy = (project) => obj({ p: { oneOf: Array.from({ length: 12 }, (_, i) => obj({ kind: { const: `k${i}` }, name: str, ...(i === 9 ? { project } : { other: str }) }, undefined, { additionalProperties: false })) } });
  assert.match(breaks(legacy(str), legacy({ type: ['string', 'null'] }))[0], /t\.p\(kind="k9"\)\.project changed type/);
  const never = (rules) => obj({ p: { anyOf: [{ anyOf: [{ not: {} }, obj({ enabled: { type: 'boolean' }, rules }, undefined, { additionalProperties: false })] }, { type: 'null' }] } });
  assert.equal(breaks(never({ type: 'array', items: str }), never({ type: ['array', 'null'], items: str })).length, 1);
  // The union beside it takes only the methods it lists: a longer list there adds nothing.
  const method = (list) => ({ ...obj({ method: { enum: list }, a: str }, ['method']), oneOf: [{ properties: { method: { enum: ['x'] } }, required: ['a'] }, { properties: { method: { enum: ['y'] }, a: { not: {} } } }] });
  assert.deepEqual(breaks(method(['x', 'y']), method(['x', 'y', 'z'])), []);
});

const nullable = { type: ['string', 'null'] };
const rowsOf = (p) => obj({ rows: { type: 'array', items: p } });

test('a break in one option of a union is judged by that option', () => {
  const blocks = (special) => rowsOf({ oneOf: Array.from({ length: 40 }, (_, i) => obj({ kind: { const: `k${i}` }, ...(i === 35 ? { special } : {}) })) });
  assert.match(breaks(blocks(str), blocks(nullable))[0], /special changed type/);
  // Another option's field of the same name is looser.
  const events = (state) => obj({ page: obj({ events: { type: 'array', items: { anyOf: [obj({ kind: { const: 'issue' }, data: obj({ state, title: str }) }), obj({ kind: { const: 'comment' }, data: { type: 'object' } })] } } }) });
  assert.match(breaks(events({ enum: ['open', 'closed'] }), events({ enum: ['open', 'closed', 'merged'] }))[0], /data\.state: can now also be merged/);
  assert.match(breaks(events(str), events(nullable))[0], /data\.state changed type/);
});

test('a break stands where no value can be made to test it', () => {
  const amount = { ...str, format: 'decimal' };
  const pay = (id) => obj({ p: { oneOf: [obj({ kind: { const: 'cash' }, note: str }), obj({ kind: { const: 'card' }, id, amount })] } });
  assert.match(breaks(pay(str), pay(nullable))[0], /\.id changed type/);
  const either = (required) => obj({ p: { ...obj({ id: str, key: amount }, required), anyOf: [{ required: ['id'] }, { required: ['key'] }] } });
  assert.match(breaks(either(['id']), either([]))[0], /p\.id was always there/);
  const lists = (...more) => obj({ rows: { anyOf: [{ type: 'array', items: str }, ...more, { type: 'null' }] } });
  assert.equal(breaks(lists(), lists({ type: 'array', items: obj({ id: str, amount }) })).length, 1);
  assert.equal(breaks(lists(), lists({ type: 'array', items: obj({ a: obj({ b: obj({ c: obj({ d: obj({ e: str }) }) }) }) }) })).length, 1);
});

test('a shared field of a recursive union of many types: in seconds, not minutes', () => {
  const menu = (text) => ({ ...rowsOf({ $ref: '#/$defs/B' }), $defs: { B: { oneOf: Array.from({ length: 40 }, (_, i) => obj({ type: { const: `t${i}` }, text, children: { type: 'array', items: { $ref: '#/$defs/B' } } }, ['type', 'text'])) } } });
  const from = Date.now();
  assert.ok(breaks(menu(str), menu(nullable)).length > 0);
  assert.ok(Date.now() - from < 10_000, `${Date.now() - from} ms`);
});

test('new text at the root does not claim the same results beside a break', () => {
  const d = said(diff({ ...obj({ a: str, b: str }), description: 'X' }, { ...obj({ a: str }), description: 'Y' }));
  assert.ok(d.some((m) => /b is no longer/.test(m)));
  assert.doesNotMatch(d.join('\n'), /same results/);
});

test('a paginated list tool replaced by an unrelated one is not compared', () => {
  const t = (name, props) => menuOf([{ ...tool(name, ['limit']), outputSchema: obj({ items: { type: 'array', items: obj(props) }, next_cursor: str }) }]);
  assert.deepEqual(said(diffMenus(t('list_invoices', { invoice_id: str, due: str }), t('list_quotes', { quote_id: str, price: str }))).filter((m) => m.startsWith('output-changed')), []);
  assert.equal(said(diffMenus(t('list_invoices', { id: str, due: str }), t('list_bills', { id: str }))).filter((m) => m.startsWith('output-changed')).length, 1);
});

test('an object split by kind, or options merged into one: only what is new', () => {
  const list = { type: 'array', items: str };
  const row = (state, kind, more = {}) => obj({ id: str, title: str, url: str, author: { type: ['string', 'null'] }, created_at: str, updated_at: str, labels: list, repo: str, state: { enum: state }, kind, ...more });
  const split = (pr, more) => rowsOf({ anyOf: [row(['open', 'closed'], { const: 'issue' }), row(pr, { const: 'pr' }, more)] });
  const one = rowsOf(row(['open', 'closed'], { enum: ['issue', 'pr'] }));
  assert.ok(breaks(one, split(['open', 'closed', 'merged'])).length > 0);
  assert.deepEqual(breaks(one, split(['open', 'closed'], { fresh: str })), []);
  const p = (...of) => obj({ p: { anyOf: [...of, { type: 'null' }] } });
  const kind = (k, more = {}) => obj({ kind: k, x: str, ...more });
  assert.deepEqual(breaks(p(kind({ const: 'a' }), kind({ const: 'b' })), p(kind({ enum: ['a', 'b'] }, { fresh: str }))), []);
});

test('an option or an item another option already allowed is no break', () => {
  const p = (...anyOf) => obj({ p: { anyOf } });
  const time = { ...str, format: 'date-time' };
  assert.deepEqual(breaks(p(time, { type: 'null' }), p(time, str)), []);
  const ints = (type) => p({ type: 'array', items: { type } }, { type: 'array', minItems: 1 });
  assert.deepEqual(breaks(ints('integer'), ints(['integer', 'null'])), []);
});

test('a list whose rows are named by an $anchor or an $id', () => {
  const rows = (ref, name, props) => ({ type: 'array', items: { $ref: ref }, $defs: { row: { ...name, ...obj(props) } } });
  for (const [ref, name] of [['#row', { $anchor: 'row' }], ['Row', { $id: 'Row' }]]) assert.match(breaks(rows(ref, name, { a: str, b: str }), rows(ref, name, { a: str }))[0], /t\[\]\.b is no longer/);
});

test('an allOf field no value could be made for, and a tuple that lost a place', () => {
  const p = (amount, own) => obj({ p: { allOf: [obj({ amount }), obj({ amount: own, id: str })] } });
  assert.ok(breaks(p({ type: 'number' }, { pattern: '^[0-9]' }), p({ ...str, pattern: '^(?=[0-9])(?!00)[0-9]{3}Z$' }, { pattern: '^[0-9]' })).length > 0);
  const tuple = (...of) => obj({ v: { type: 'array', prefixItems: of, minItems: of.length, maxItems: of.length } });
  assert.equal(breaks(tuple(str, { type: 'integer' }, str), tuple(str, { type: 'integer' })).length, 1);
  assert.deepEqual(breaks(tuple(str), tuple(str, str)), []);
});

test('a field with a dot in its name', () => {
  const rows = (type, required) => rowsOf({ ...obj({ [type]: str, id: str }, required), anyOf: [{ properties: { a: str }, required: [type, 'a'] }, { properties: { b: str }, required: [type, 'b'] }] });
  for (const type of ['odata_type', '@odata.type']) assert.deepEqual(breaks(rows(type, [type, 'id']), rows(type, ['id'])), [], type);
});

test('an example result says when fields are left out of it', () => {
  const root = (name, more = {}) => ({ ...obj({ id: str, name }), anyOf: [obj({ kind: { const: 'a' }, owner: obj({ name }), ...more }), obj({ kind: { const: 'b' } })] });
  for (const m of breaks(root(str), root(nullable, { extra: str })).filter((x) => /t: can now be/.test(x))) assert.match(m, /left out/);
});

test('{} is still a declared schema, that says nothing', () => {
  assert.match(said(diff(obj({ id: str }), {}))[0], /^output-changed .*no longer says what the result holds/);
  assert.match(said(diff({}, obj({ id: str })))[0], /^schema-other .*now says what the result holds/);
  // Clients ask for structured content once there is one, whatever it says.
  assert.match(said(diff(undefined, {}))[0], /^schema-other .*now declares an outputSchema/);
  assert.match(said(diff({ title: 'T' }, undefined))[0], /^output-changed .*no longer declares/);
});

test('a new field of a closed type that refers to itself is no break', () => {
  const root = (more) => ({ ...obj({ root: { anyOf: [{ $ref: '#/$defs/T' }, { type: 'null' }] } }), $defs: { T: obj({ name: str, next: { anyOf: [{ $ref: '#/$defs/T' }, { type: 'null' }] }, ...more }, ['name', 'next'], { additionalProperties: false }) } });
  assert.deepEqual(breaks(root({}), root({ size: { type: 'integer' } })), []);
});

test('a place of a fixed-length list, a map that became an object, and a dotted field beside a union', () => {
  const n = { type: 'number' };
  const at = (min, max) => obj({ at: { type: 'array', prefixItems: [n, n], minItems: min, maxItems: max } });
  assert.equal(breaks(at(2, 2), obj({ at: { type: 'array', items: n } })).length, 1);
  assert.equal(breaks(at(2, 2), at(1, 2)).length, 1);
  const map = { type: 'object', additionalProperties: n };
  for (const wrap of [(x) => x, (x) => obj({ stats: x })]) {
    const d = diff(wrap(map), wrap(obj({ min: n, max: n })));
    assert.equal(d.suggestedBump, 'minor');
    assert.match(said(d).join('\n'), /new fields: .*min[\s\S]*may now hold fields it doesn't list, of any type/);
  }
  assert.ok(breaks(map, obj({ min: str })).length > 0);
  assert.equal(breaks(obj({ a: str }, ['a'], { additionalProperties: str }), obj({ a: str }, ['a'], { additionalProperties: true })).length, 1);
  const root = (props, y) => ({ ...obj(props), anyOf: [obj({ x: str }), obj({ y })] });
  assert.ok(breaks(root({ 'x.k': str, id: str }, str), root({ id: str }, n)).some((m) => /t\.x\.k is no longer/.test(m)));
});

test('nested nullable objects in little time, and thousands of levels without a crash', () => {
  const nest = (type, depth) => ({ anyOf: [obj(Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((k) => [k, depth ? nest(type, depth - 1) : { type }]))), { type: 'null' }] });
  const from = Date.now();
  assert.ok(breaks(obj({ p: nest('string', 2) }), obj({ p: nest(['string', 'null'], 2) })).length > 0);
  assert.ok(Date.now() - from < 8_000, `${Date.now() - from} ms`);
  const deep = (more) => {
    let s = str;
    for (let i = 0; i < 1_500; i++) s = obj({ a: s });
    return obj({ s, ...more });
  };
  assert.ok(said(diff(deep({ x: str }), deep({}))).length > 0);
});

test('a type and the list of all its values are the same, either way round', () => {
  for (const [x, y] of [[{ type: 'null' }, { type: 'null', const: null }], [{ type: 'boolean' }, { type: 'boolean', enum: [true, false] }]]) {
    for (const [p, q] of [[x, y], [y, x]]) assert.deepEqual(diff(obj({ p }), obj({ p: q })).findings.filter((f) => f.class !== 'notice').map((f) => f.message), []);
  }
});

test('the values of a map by pattern: a type that changed and a field that is gone', () => {
  const map = (v) => obj({ p: { type: 'object', patternProperties: { '^x[0-9]+$': v } } });
  assert.equal(breaks(map(obj({ a: str, b: str })), map(obj({ a: str }))).length, 1);
  assert.equal(breaks(map(str), map({ type: 'integer' })).length, 1);
});

test('a list tool replaced by an unrelated one: what the wrapper holds decides', () => {
  const t = (name, props) => menuOf([{ ...tool(name, ['limit']), outputSchema: obj({ result: { type: 'array', items: obj(props) } }) }]);
  const breaking = (a, b) => diffMenus(t('list_invoices', a), t('list_quotes', b)).findings.filter((f) => f.class === 'breaking').map((f) => f.rule);
  assert.deepEqual(breaking({ invoice_id: str, amount: str }, { quote_id: str, price: str }), ['diff/tool-renamed']);
  assert.deepEqual(breaking({ id: str, amount: str }, { id: str }), ['diff/tool-renamed', 'diff/output-changed']);
});

test('through the CLI: exit 0 by default, 1 with --fail-on warn, and a small bump is called out', async () => {
  const dir = tempDir();
  const file = (name, schema) => (writeFileSync(join(dir, name), JSON.stringify(menu(schema))), join(dir, name));
  const [a, b] = [file('a.json', obj({ id: str, x: str })), file('b.json', obj({ id: str }))];
  const plain = await run(['diff', a, b]);
  assert.equal(plain.code, 0, plain.stdout + plain.stderr);
  assert.match(plain.stdout, /t\.x`? is no longer in the result/);
  assert.match(plain.stdout, /Next: Keep returning it for one release, or ship it in a major release\./);
  assert.equal((await run(['diff', '--fail-on', 'warn', a, b])).code, 1);
  assert.match((await run(['diff', '--release', '1.0.0..1.1.0', a, b])).stdout, /version-bump[\s\S]*2\.0\.0/);
});
