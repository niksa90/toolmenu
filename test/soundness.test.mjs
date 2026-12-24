import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffMenus } from '../dist/diff.js';
import { reviewMenus } from '../dist/review.js';
import { menuOf } from './helpers.mjs';
import { trial } from './soundness.mjs';

// diff's promise: "breaking" is a call that passed validation before and now fails. Ajv
// says which calls those are (test/soundness.mjs); no such change may read as safe.
const SEEDS = 1200;

test('differential: a random schema change that turns a working call away is breaking, or a "review it"', () => {
  const missed = [];
  let broke = 0;
  let review = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const t = trial(seed, 40);
    if (t.broken === undefined) continue;
    broke++;
    if (t.breaking.length) continue;
    if (t.review) review++;
    else missed.push(`seed ${seed}: ${JSON.stringify(t.broken)} passed ${JSON.stringify(t.before)} and fails ${JSON.stringify(t.after)}; diff said ${t.findings.map((f) => f.rule).join(', ') || 'nothing'}`);
  }
  assert.ok(broke > SEEDS / 5, `only ${broke} of ${SEEDS} pairs broke a call: the generator went quiet`);
  assert.deepEqual(missed, []);
  // What's left for a person is the exception: two in a hundred at most.
  assert.ok(review <= broke / 50, `${review} of ${broke} breaking pairs were left as "review it"`);
});

const p = (schema) => menuOf([{ name: 't', description: 'T.', inputSchema: { type: 'object', properties: { p: schema } } }]);
const diff = (a, b) => diffMenus(p(a), p(b));
const said = (d) => d.findings.map((f) => `${f.severity} ${f.message.replace(/`/g, '')}`);
const str = (o = {}) => ({ type: 'string', ...o });
const int = (o = {}) => ({ type: 'integer', ...o });
const list = (o = {}) => ({ type: 'array', items: str(), ...o });

test('diff/constraint-tightened: a limit that turns away values the old one took is breaking, with what stops working', () => {
  for (const [a, b, message] of [
    [int({ maximum: 100 }), int({ maximum: 50 }), 'maximum 100 → 50. Calls that send a number over 50 fail validation.'],
    [int(), int({ minimum: 1 }), 'minimum (unset) → 1. Calls that send a number under 1 fail validation.'],
    [{ type: 'number', minimum: 0 }, { type: 'number', exclusiveMinimum: 0 }, 'minimum 0 → (unset), exclusiveMinimum (unset) → 0. Calls that send a number of 0 or less fail validation.'],
    [int(), int({ multipleOf: 5 }), "multipleOf (unset) → 5. Calls that send a number that isn't a multiple of 5 fail validation."],
    [str(), str({ minLength: 1 }), 'minLength (unset) → 1. Calls that send fewer than 1 character fail validation.'],
    [str({ maxLength: 200 }), str({ maxLength: 80 }), 'maxLength 200 → 80. Calls that send more than 80 characters fail validation.'],
    [str(), str({ pattern: '^[A-Z]+-\\d+$' }), "now has to match the pattern ^[A-Z]+-\\d+$. Calls that send a value that doesn't match it fail validation."],
    [list(), list({ minItems: 1, maxItems: 10 }), 'minItems (unset) → 1, maxItems (unset) → 10. Calls that send fewer than 1 item, or more than 10 items fail validation.'],
    [list(), list({ uniqueItems: true }), 'uniqueItems (unset) → true. Calls that send the same item twice fail validation.'],
    [{ type: 'object' }, { type: 'object', minProperties: 1 }, 'minProperties (unset) → 1. Calls that send fewer than 1 property fail validation.'],
    // The old values are known: only the ones the limit turns away are named.
    [str({ enum: ['ab', 'abcd'] }), str({ maxLength: 3 }), 'its limits no longer let through abcd. Calls that send it fail validation.'],
  ]) {
    const d = diff(a, b);
    const f = d.findings.find((x) => x.rule === 'diff/constraint-tightened');
    assert.equal(f?.message.replace(/`/g, ''), `t.p: ${message}`, JSON.stringify([a, b]));
    assert.equal(f.severity, 'error');
    assert.equal(f.class, 'breaking');
    assert.match(f.fix, /^Keep accepting .* for one release, or ship it in a major release\.$/);
    assert.equal(d.suggestedBump, 'major');
    assert.equal(reviewMenus(p(a), p(b)).accept, false, 'review stops on it');
  }
});

test('diff/constraint-relaxed: the same limits the other way are minor', () => {
  for (const [a, b] of [
    [int({ maximum: 50 }), int({ maximum: 100 })],
    [{ type: 'number', exclusiveMinimum: 0 }, { type: 'number', minimum: 0 }],
    [int({ multipleOf: 10 }), int({ multipleOf: 5 })],
    [str({ minLength: 1 }), str()],
    [str({ pattern: '^a' }), str()],
    [list({ uniqueItems: true }), list()],
    [list({ maxItems: 5 }), list({ maxItems: 6 })],
  ]) {
    const d = diff(a, b);
    assert.deepEqual(d.findings.map((f) => `${f.severity} ${f.rule}`), ['info diff/constraint-relaxed'], JSON.stringify([a, b]));
    assert.equal(d.suggestedBump, 'minor');
  }
});

test('limits written another way, or that no value can meet, are no constraint change', () => {
  // The same whole numbers.
  assert.ok(!diff(int({ exclusiveMinimum: 0 }), int({ minimum: 1 })).findings.some((f) => /constraint/.test(f.rule)));
  // Defaults written out.
  assert.ok(!diff(str(), str({ minLength: 0 })).findings.some((f) => /constraint/.test(f.rule)));
  // One pattern for another, a new format, draft-04's boolean: can't be decided from the schemas.
  for (const [a, b] of [[str({ pattern: '^a' }), str({ pattern: '^b' })], [str(), str({ format: 'email' })], [int({ minimum: 0 }), int({ minimum: 0, exclusiveMinimum: true })], [str({ format: 'email' }), str({ format: 'email', pattern: '@' })]]) {
    assert.deepEqual(diff(a, b).findings.map((f) => f.rule), ['diff/schema-other'], JSON.stringify([a, b]));
  }
});

test('one schema in two spellings is no breaking change', () => {
  for (const [a, b] of [
    // pydantic before 2.9 wrapped a $ref that had a description of its own.
    [{ allOf: [str({ enum: ['a', 'b'] })], description: 'X.' }, str({ enum: ['a', 'b'], description: 'X.' })],
    [str({ enum: ['a', 'b'] }), { anyOf: [str({ const: 'a' }), str({ const: 'b' })] }],
    [{ const: 'a' }, str({ enum: ['a'] })],
    [{ enum: ['a', 'b'] }, str({ enum: ['b', 'a'] })],
    [{ anyOf: [str({ maxLength: 5 }), { type: 'null' }] }, { type: ['string', 'null'], maxLength: 5 }],
    [{ allOf: [{ type: 'object', properties: { a: str() }, required: ['a'] }, { type: 'object', properties: { b: str() }, required: ['b'] }] }, { type: 'object', properties: { a: str(), b: str() }, required: ['b', 'a'] }],
  ]) {
    for (const d of [diff(a, b), diff(b, a)]) {
      assert.deepEqual(d.findings.filter((f) => f.class !== 'notice'), [], JSON.stringify([a, b]));
      assert.ok(d.findings.length > 0, 'never silent: the bytes changed');
    }
  }
  // Values given titles: agents read them, so it's a description change, and nothing else.
  const titled = diff(str({ enum: ['a', 'b'] }), str({ oneOf: [{ const: 'a', title: 'Apple' }, { const: 'b', title: 'Pear' }] }));
  assert.deepEqual(titled.findings.map((f) => f.rule), ['diff/description']);
  assert.match(titled.findings[0].detail.join('\n'), /a: Apple b: Pear/);
});

test('allOf is only folded in when nothing is lost by it', () => {
  // additionalProperties: false reads the properties next to it, not a sibling part's.
  const closed = { allOf: [{ type: 'object', properties: { a: str() } }, { type: 'object', additionalProperties: false }] };
  assert.ok(diff(closed, { type: 'object', properties: { a: str() }, additionalProperties: false }).findings.some((f) => f.rule === 'diff/schema-other'));
  // Two limits on one keyword stay two.
  const two = { allOf: [str({ maxLength: 5 }), str({ maxLength: 9 })] };
  assert.ok(diff(two, str({ maxLength: 9 })).findings.some((f) => f.rule === 'diff/schema-other'));
});

test('objects are compared by their fields when only one side lists any, and maps by their values', () => {
  const o = (x = {}) => ({ type: 'object', ...x });
  assert.deepEqual(said(diff(o(), o({ properties: { a: str() }, required: ['a'] }))), ["error t.p.a is new and required. Existing calls don't send it, so they fail validation."]);
  assert.deepEqual(diff(o({ additionalProperties: str() }), o({ additionalProperties: int() })).findings.map((f) => f.message), ['`t.p.*` changed type: string → integer. Calls that send a string fail validation.']);
  assert.deepEqual(diff(o({ additionalProperties: str() }), o({ additionalProperties: false })).findings.map((f) => f.rule), ['diff/properties-closed']);
  assert.deepEqual(diff(o({ additionalProperties: false }), o({ additionalProperties: str() })).findings.map((f) => f.rule), ['diff/properties-opened']);
  assert.deepEqual(diff(o(), o({ required: ['z'] })).findings.map((f) => `${f.rule} ${f.message}`), ["diff/param-required `t.p.z` is now required, though the schema doesn't describe it. Calls that leave it out fail validation."]);
});

test('a parameter named after something every object has (constructor, toString) is a parameter like any other', () => {
  const s = (props) => menuOf([{ name: 't', description: 'T.', inputSchema: { type: 'object', properties: props, required: Object.keys(props) } }]);
  assert.deepEqual(diffMenus(s({}), s({ constructor: str() })).findings.map((f) => f.message), ["`t.constructor` is new and required. Existing calls don't send it, so they fail validation."]);
  assert.deepEqual(diffMenus(s({ toString: str() }), s({})).findings.map((f) => f.rule), ['diff/param-removed']);
});

test('a union option another one still covers is not lost; a oneOf value two options take is', () => {
  const n = { type: 'number' };
  // integer beside string → number beside string: every integer is a number.
  assert.ok(!diff({ anyOf: [int({ minimum: 0 }), str({ maxLength: 3 })] }, { anyOf: [n, str({ maxLength: 3 })] }).findings.some((f) => f.class === 'breaking'));
  // An open object takes any fields, but it isn't the option that was dropped.
  const o = (k) => ({ type: 'object', properties: { [k]: str() } });
  assert.deepEqual(diff({ anyOf: [o('a'), o('b')] }, { anyOf: [o('b')] }).findings.map((f) => f.rule), ['diff/param-type']);
  const over = diff({ oneOf: [str({ const: 'a' }), int()] }, { oneOf: [str({ const: 'a' }), str(), int()] });
  assert.deepEqual(over.findings.filter((f) => f.class === 'breaking').map((f) => f.message), ['`t.p`: `a` now matches more than one oneOf option. A oneOf takes a value only when exactly one option does, so calls that send it fail validation.']);
});

test('a title or examples changing is text, not an unclassified constraint', () => {
  const d = diff(str({ title: 'P' }), str({ title: 'Query' }));
  assert.deepEqual(d.findings.map((f) => `${f.rule} ${f.message}`), ['diff/description `t.p`: the title changed. It limits nothing a call can send.']);
  assert.deepEqual(d.findings[0].detail, ['- P', '+ Query']);
  const root = (title) => menuOf([{ name: 't', description: 'T.', inputSchema: { type: 'object', title, properties: {} } }]);
  assert.deepEqual(diffMenus(root('tArguments'), root('T args')).findings.map((f) => f.rule), ['diff/description']);
});

test('the same limits written another way are one respelling, not a "review it"', () => {
  for (const [a, b] of [
    [int({ minimum: 1 }), int({ exclusiveMinimum: 0 })],
    [int({ maximum: 9.5 }), int({ maximum: 9 })],
    [{ const: 'a' }, { enum: ['a'] }],
    [str({ enum: ['a', 'b'] }), str({ enum: ['a', 'b'], maxLength: 3 })],
    [str(), str({ minLength: 0 })],
    [list(), list({ uniqueItems: false })],
  ]) for (const [x, y] of [[a, b], [b, a]]) assert.deepEqual(diff(x, y).findings.map((f) => f.rule), ['diff/schema-equivalent'], JSON.stringify([x, y]));
  // A pattern JavaScript can't read hides which values it lets through.
  assert.deepEqual(diff(str({ enum: ['a'] }), str({ enum: ['a'], pattern: '(?i)b' })).findings.map((f) => f.rule), ['diff/schema-other']);
});

test('a union that opens to any value is wider, and the other way round breaks (mongodb-mcp-server create-index)', () => {
  const union = { anyOf: [{ type: 'object', properties: {} }, { type: 'array', items: { type: 'object' } }] };
  for (const any of [{}, { description: 'Any.' }, { anyOf: [...union.anyOf, {}] }]) {
    const wider = diff(union, any);
    assert.deepEqual(wider.findings.filter((f) => f.rule !== 'diff/description').map((f) => f.rule), ['diff/type-widened'], JSON.stringify(any));
    assert.equal(wider.suggestedBump, 'minor');
  }
  assert.ok(said(diff(union, {})).includes('info t.p now accepts any value, not only object{}, array.'), said(diff(union, {})).join());
  const narrower = diff({}, union);
  assert.deepEqual(said(narrower), ['error t.p accepted any value and now only object{}, array. Calls that send anything else fail validation.']);
  assert.equal(narrower.suggestedBump, 'major');
});

test('x-google-enum-descriptions is text about the values, not a constraint (mapstools.googleapis.com)', () => {
  const mode = (texts, values = ['CAR', 'WALK']) => str({ enum: values, 'x-google-enum-descriptions': texts });
  assert.deepEqual(diff(mode(['By car.', 'On foot.']), mode(['By car.', 'Walking.'])).findings.map((f) => f.rule), ['diff/description']);
  // A value added brings its text along: wider, and nothing to review by hand.
  assert.deepEqual(diff(mode(['By car.', 'On foot.']), mode(['By car.', 'On foot.', 'By bike.'], ['CAR', 'WALK', 'BIKE'])).findings.map((f) => f.rule).sort(), ['diff/description', 'diff/enum-widened']);
});

test('a fixed pair of strings is one schema as a tuple and as a list of two (@sentry/mcp-server headers)', () => {
  const two = { type: 'array', minItems: 2, maxItems: 2 };
  const pair = { ...two, items: str() };
  for (const tuple of [
    { ...two, prefixItems: [str(), str()], items: false },
    { type: 'array', minItems: 2, prefixItems: [str(), str()], items: false },
    { ...two, items: [str(), str()], additionalItems: false },
    { ...two, prefixItems: [str(), str()] },
  ]) for (const [x, y] of [[tuple, pair], [pair, tuple]]) assert.deepEqual(diff(x, y).findings.map((f) => f.rule), ['diff/schema-equivalent'], JSON.stringify([x, y]));
  // Different places, or places past the tuple that take anything: not a plain list.
  for (const tuple of [{ ...two, prefixItems: [str(), int()], items: false }, { type: 'array', minItems: 2, prefixItems: [str(), str()] }]) {
    assert.ok(diff(tuple, pair).findings.some((f) => f.rule !== 'diff/schema-equivalent'), JSON.stringify(tuple));
  }
});

test('an option split in two loses nothing: its listed values are looked up one by one (@sentry/mcp-server onboarding)', () => {
  const at = (...stage) => ({ type: 'object', properties: { stage: str({ enum: stage }), note: str() }, required: ['stage'], additionalProperties: false });
  const one = { type: 'object', properties: { id: str() }, required: ['id'], additionalProperties: false };
  const whole = { oneOf: [at('connect', 'plan', 'ship'), one] };
  const split = diff(whole, { oneOf: [at('connect', 'agent'), one, at('plan', 'ship')] });
  assert.deepEqual(split.findings.map((f) => f.rule), ['diff/type-widened'], said(split).join());
  // A value neither part takes is still lost.
  const lost = diff(whole, { oneOf: [at('connect'), one, at('plan')] });
  assert.ok(lost.findings.some((f) => f.class === 'breaking'), said(lost).join());
  // Taken by another option, but not with the same fields.
  const narrower = diff(whole, { oneOf: [at('connect'), one, { ...at('plan', 'ship'), properties: { stage: str({ enum: ['plan', 'ship'] }) } }] });
  assert.ok(narrower.findings.some((f) => f.class === 'breaking'), said(narrower).join());
});

test('all six types are any value, listed or as a union (@apify/actors-mcp-server request body)', () => {
  const six = ['object', 'array', 'string', 'number', 'boolean', 'null'];
  const union = { anyOf: six.map((type) => ({ type })) };
  for (const [a, b] of [[{ type: six }, union], [{}, union], [{ type: six }, { ...union, anyOf: [...union.anyOf, { type: 'integer' }] }], [{}, { oneOf: union.anyOf }]])
    for (const [x, y] of [[a, b], [b, a]]) assert.deepEqual(diff(x, y).findings.filter((f) => f.rule !== 'diff/schema-equivalent'), [], JSON.stringify([x, y]));
  // One type short, or an integer a oneOf refuses twice over: not any value.
  assert.ok(diff({}, { anyOf: union.anyOf.slice(1) }).findings.some((f) => f.class === 'breaking'));
  assert.ok(diff({}, { oneOf: [...union.anyOf, { type: 'integer' }] }).findings.some((f) => f.class !== 'notice' || f.rule === 'diff/schema-other'));
  // An array of the same again: can't be followed to the end, so a person looks.
  const self = { description: 'The JSON body.', anyOf: six.map((type) => (type === 'array' ? { type, items: { $ref: '#/properties/p' } } : { type })) };
  const d = diff({ type: six, description: 'The JSON body.' }, self);
  assert.deepEqual(d.findings.filter((f) => f.class === 'breaking'), [], said(d).join());
  assert.ok(d.findings.some((f) => f.rule === 'diff/schema-other'), said(d).join());
});

test('a pattern that refuses an empty string is a minLength of 1, and a format dropped only loosens (resend-mcp)', () => {
  const email = str({ format: 'email', pattern: '^[^@]+@[^@]+$' });
  const d = diff(email, str({ minLength: 1 }));
  assert.deepEqual(said(d), ['info t.p: no longer has to match the pattern ^[^@]+@[^@]+$, format "email" → (unset).']);
  assert.equal(d.suggestedBump, 'minor');
  assert.deepEqual(diff(email, { ...email, minLength: 1 }).findings.map((f) => f.rule), ['diff/schema-equivalent']);
  // Two characters is more than the pattern asks for.
  assert.deepEqual(diff(str({ pattern: '^a' }), str({ pattern: '^a', minLength: 2 })).findings.map((f) => f.rule), ['diff/constraint-tightened']);
  // Added, or swapped for another: a validator may or may not check it.
  for (const from of [str(), str({ format: 'uri' })]) assert.deepEqual(diff(from, str({ format: 'email' })).findings.map((f) => f.rule), ['diff/schema-other']);
});
