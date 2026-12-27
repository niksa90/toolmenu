import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffMenus } from '../dist/diff.js';
import { reviewMenus } from '../dist/review.js';
import { menuOf } from './helpers.mjs';
import { trial } from './soundness.mjs';

// diff's promise: "breaking" is a call that passed validation before and now fails. Ajv
// says which calls those are (test/soundness.mjs); no such change may read as safe.
const SEEDS = 1200;

// Said of a parameter that changed when no comparison had anything to say of it.
const lastResort = (f) => /in a way toolmenu doesn't classify/.test(f.message);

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

test('differential, rarer shapes: tuples, oneOf over objects, keywords beside a union, definitions that hold themselves', () => {
  const missed = [];
  let broke = 0;
  for (let seed = 1; seed <= 500; seed++) {
    const t = trial(seed, 40, { wild: true });
    if (t.broken === undefined) continue;
    broke++;
    if (!t.breaking.length && !t.review) missed.push(`seed ${seed}: ${JSON.stringify(t.broken)} passed ${JSON.stringify(t.before)} and fails ${JSON.stringify(t.after)}; diff said ${t.findings.map((f) => f.rule).join(', ')}`);
  }
  assert.ok(broke > 100, `only ${broke} pairs broke a call`);
  assert.deepEqual(missed, []);
});

test('differential: a schema written another way, or made nullable, is never a breaking change', () => {
  for (let seed = 1; seed <= 600; seed++) {
    const t = trial(seed, 15, { wild: true, respell: true, nullable: seed > 300 });
    assert.equal(t.broken, undefined, `seed ${seed}: the generator changed what the schema takes`);
    assert.deepEqual(t.breaking.map((f) => f.message), [], `seed ${seed}: ${JSON.stringify(t.before)} → ${JSON.stringify(t.after)}`);
  }
});

test('differential, results: one the new output schema allows and the old one ruled out is never silent, and a respelled schema never breaks readers', () => {
  const missed = [];
  const quiet = [];
  let broke = 0;
  let reshaped = 0;
  for (let seed = 1; seed <= 900; seed++) {
    const t = trial(seed, 40, { results: true, wild: seed > 600 });
    if (t.broken === undefined) continue;
    broke++;
    if (t.reshaped !== undefined) {
      reshaped++;
      if (!t.breaking.length) quiet.push(`seed ${seed}: ${JSON.stringify(t.reshaped)}: ${JSON.stringify(t.before)} → ${JSON.stringify(t.after)}; diff said ${t.findings.map((f) => f.message).join(' ')}`);
    }
    // New fields in an object that listed them all are diff/output-added; everything else has a word for it too.
    if (!t.findings.some((f) => /^diff\/(output-changed|output-added|schema-other)$/.test(f.rule))) missed.push(`seed ${seed}: ${JSON.stringify(t.broken)}: ${JSON.stringify(t.before)} → ${JSON.stringify(t.after)}`);
  }
  assert.ok(broke > 150, `only ${broke} pairs let a new result through`);
  assert.deepEqual(missed, []);
  // Not a limit: a break, and said to be one.
  assert.ok(reshaped > 100, `only ${reshaped} changed what a result looks like`);
  // One in a hundred at most is left as "review it": a map whose pattern no name was made up for.
  assert.ok(quiet.length <= reshaped / 100, quiet.join('\n'));
  for (let seed = 1; seed <= 300; seed++) {
    const t = trial(seed, 5, { results: true, respell: true });
    assert.deepEqual(t.breaking.map((f) => f.message), [], `seed ${seed}: ${JSON.stringify(t.before)} → ${JSON.stringify(t.after)}`);
  }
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
  // One pattern for another, a new format: can't be decided from the schemas.
  for (const [a, b] of [[str({ pattern: '^ab{4}$' }), str({ pattern: '^ab{4,5}$' })], [str(), str({ format: 'email' })], [str({ format: 'email' }), str({ format: 'email', pattern: '@' })]]) {
    assert.deepEqual(diff(a, b).findings.map((f) => f.rule), ['diff/schema-other'], JSON.stringify([a, b]));
  }
  // draft-04's boolean opens the limit beside it.
  assert.deepEqual(diff(int({ minimum: 0 }), int({ minimum: 0, exclusiveMinimum: true })).findings.map((f) => f.rule), ['diff/constraint-tightened']);
  // Unless a value shows it.
  assert.ok(said(diff(str({ pattern: '^a' }), str({ pattern: '^b' }))).includes('error t.p: no longer lets through a. Calls that send it fail validation.'));
  // The same multiples of 4, and the same value, still taken once by the oneOf.
  assert.ok(!diff(int({ minimum: -2, multipleOf: 4 }), int({ minimum: -1, multipleOf: 4 })).findings.some((f) => f.class === 'breaking'));
  assert.ok(!diff({ anyOf: [{ enum: ['x', 1] }, str()] }, { anyOf: [{ oneOf: [{ const: 'x' }, { enum: ['x', 'y'] }, { const: 1 }] }, str()] }).findings.some((f) => f.class === 'breaking'));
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
  // Two limits on one keyword are the tighter one; two patterns stay two.
  const two = { allOf: [str({ maxLength: 5 }), str({ maxLength: 9 })] };
  assert.deepEqual(diff(two, str({ maxLength: 9 })).findings.map((f) => f.message), ['`t.p`: maxLength 5 → 9.']);
  assert.ok(diff({ allOf: [str({ pattern: '^a' }), str({ pattern: 'b$' })] }, str({ pattern: 'b$' })).findings.some((f) => f.rule === 'diff/schema-other'));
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

test('respelled, moved or narrowed: each change is read for what it does to a call, with nothing else changed or with a new parameter beside it', () => {
  const e = { extra: { type: 'string' } };
  const m = (schema, more = {}, defs) => menuOf([{ name: 't', description: 'T.', inputSchema: { type: 'object', properties: { p: schema, ...more }, ...(defs ? { $defs: defs } : {}) } }]);
  // BREAK: turns a call away. review: can't be told. soft: said, and safe. same: no change to say.
  const sh = (label, want, a, b, o = {}) => {
    const f = diffMenus(m(a, {}, o.d), m(b, o.y, o.d2 ?? o.d)).findings.filter((x) => x.rule !== 'diff/schema-equivalent' && !/extra/.test(x.message));
    const got = f.some((x) => x.class === 'breaking') ? 'BREAK' : f.some((x) => x.rule === 'diff/schema-other') ? 'review' : f.length ? 'soft' : 'same';
    assert.ok(want.split('|').includes(got), `${label}: ${got}, not ${want}: ${f.map((x) => x.message).join(' / ')}`);
  };
  const N=(next)=>({N:{type:'object',properties:{v:{type:'string'},next}}});
  const R={$ref:'#/$defs/N'};
  sh('rec null dropped','BREAK',R,R,{d:N({anyOf:[R,{type:'null'}]}),d2:N(R)});
  sh('rec→string','BREAK',R,R,{d:N(R),d2:N({type:'string'})});
  sh('rec null added','soft',R,R,{d:N(R),d2:N({anyOf:[R,{type:'null'}]})});
  const num=[1,2,3];
  sh('enum','same|soft',{type:'number',enum:num},{enum:num});
  sh('back','same|soft',{enum:num},{type:'number',enum:num});
  sh('zod','same|soft',{type:'number',enum:num},{anyOf:num.map(c=>({type:'number',const:c}))});
  sh('const','same|soft',{type:'number',const:1},{const:1});
  sh('num→int excl','BREAK',{type:'number',enum:[1,2.5]},{type:'integer',enum:[1,2.5]});
  const inner=(...o)=>({anyOf:[{type:'object',properties:{a:{oneOf:o}},required:['a']},{type:'null'}]});
  sh('overlap nested','BREAK|review',inner({const:'x'},{type:'integer'}),inner({const:'x'},{type:'integer'},{type:'string'}));
  const s5={type:'string',maxLength:5},st={type:'string'},it={type:'integer'};
  sh('oneOf fresh','BREAK|review',{oneOf:[st,it]},{oneOf:[st,s5,it]},{y:e});
  sh('anyOf cover','review|soft|same',{anyOf:[st,{type:'string',maxLength:10,format:'x'}]},{anyOf:[st,{...s5,format:'x'}]},{y:e});
  sh('uneval','review|BREAK',{type:'object',properties:{a:st,b:st},unevaluatedProperties:false},{type:'object',properties:{b:st},allOf:[{properties:{a:st},unevaluatedProperties:false}]});
  sh('(?i)','review',{type:'string',enum:['a','b']},{type:'string',enum:['a','b'],pattern:'(?i)^[xy]$'},{y:e});
  sh('objconst','BREAK|review',{const:{a:1}},{type:'object',properties:{a:st}});
  sh('null union','BREAK|review',{anyOf:[{const:{a:1}},{type:'null'}]},{anyOf:[{type:'object',properties:{a:st}},{type:'null'}]});
  sh('fits','soft',{const:{a:'q'}},{type:'object',properties:{a:st}});
  const ni={type:['integer','null']};
  sh('nullint','same',{...ni,exclusiveMinimum:0},{...ni,minimum:1});
  sh('mult','same|soft',ni,{...ni,multipleOf:1});
  const ob=(p,r)=>({type:'object',properties:p,required:r});
  sh('allOf','BREAK',ob({a:st,b:{type:'string'}},['a']),{allOf:[ob({a:st,b:{type:'string',minLength:1}},['a']),{type:'object',properties:{b:{type:'string',maxLength:9}}}]});
  sh('back','soft',{allOf:[ob({a:st,b:{type:'string',minLength:1}},['a']),{type:'object',properties:{b:{type:'string',maxLength:9}}}]},ob({a:st,b:{type:'string'}},['a']));
  sh('min','review|soft|same',{allOf:[{type:'integer',minimum:1},{minimum:5}]},{type:'integer',minimum:5});
  sh('map field','BREAK|review',{type:'object',additionalProperties:it},{type:'object',additionalProperties:it,properties:{b:{type:'integer',minimum:5}}});
  sh('map field ok','soft|same',{type:'object',additionalProperties:it},{type:'object',additionalProperties:it,properties:{b:{type:'integer'}}});
  const T=(a,b)=>({type:'array',prefixItems:[{type:'number',description:a},{type:'number',description:b}],items:false,minItems:2});
  sh('tuple text','soft|review',T('Lon','Lat'),T('Lat','Lon'));
  sh('tuple text+','soft|review',T('Lon','Lat'),T('Lat','Lon'),{y:e});
  const M=(t,x)=>({allOf:[{type:'string',enum:['a','b'],description:t,...x}],description:'Mode'});
  sh('allOf text','soft|review',M('a is fast'),M('a deletes'));
  sh('allOf default','soft|review',{...M('x',{default:'a'}),default:'b'},{...M('x',{default:'b'}),default:'b'});
  const hx={type:'string',pattern:'^[0-9a-f]{24}$'};
  sh('hex','review|same|soft',hx,{...hx,minLength:24,maxLength:24});
  sh('uuid','review|same|soft',{type:'string',format:'uuid'},{type:'string',format:'uuid',minLength:36,maxLength:36});
  sh('uniq','same|soft|review',{type:'array',items:st,maxItems:1},{type:'array',items:st,maxItems:1,uniqueItems:true});
  sh('minprops','same|soft|review',ob({a:st},['a']),{...ob({a:st},['a']),minProperties:1});
  sh('described','soft|same',{type:'object',required:['a']},ob({a:{description:'The a.'}},['a']));
  sh('back','soft|same',ob({a:{description:'The a.'}},['a']),{type:'object',required:['a']});
  sh('typed','BREAK',{type:'object',required:['a']},ob({a:st},['a']));
  const ne={type:['string','null'],enum:['a','b']};
  sh('no null','soft|same',ne,{anyOf:[{enum:['a','b']},{type:'integer',minimum:1},{type:'boolean'}]});
  sh('gains null','soft',ne,{anyOf:[{enum:['a','b']},{type:'null'}]},{y:e});
});

test('rules, tuples, recursion and overlapping options: read for what they do to a call, and in reasonable time', () => {
  const e = { extra: { type: 'string' } };
  const m = (schema, more = {}, defs) => menuOf([{ name: 't', description: 'T.', inputSchema: { type: 'object', properties: { p: schema, ...more }, ...(defs ? { $defs: defs } : {}) } }]);
  // BREAK: turns a call away. review: can't be told. soft: said, and safe. same: no change to say.
  const sh = (label, want, a, b, o = {}) => {
    const f = diffMenus(m(a, {}, o.d), m(b, o.y, o.d2 ?? o.d)).findings.filter((x) => x.rule !== 'diff/schema-equivalent' && !/extra/.test(x.message));
    const got = f.some((x) => x.class === 'breaking') ? 'BREAK' : f.some((x) => x.rule === 'diff/schema-other') ? 'review' : f.length ? 'soft' : 'same';
    assert.ok(want.split('|').includes(got), `${label}: ${got}, not ${want}: ${f.map((x) => x.message).join(' / ')}`);
  };
  const st = { type: 'string' };
  const it = { type: 'integer' };
  const started = performance.now();
  const ob=(p,r=[],x={})=>({type:'object',properties:p,required:r,...x});
  const IF=(v)=>({if:{properties:{k:{const:v}}},then:{required:['z']}});
  sh('allOf rule + required','BREAK',ob({x:st,k:st},[],{allOf:[IF(1),IF(2)]}),ob({x:st,k:st},['x'],{allOf:[IF(1),IF(3)]}));
  sh('allOf rule + enum','BREAK',ob({k:{enum:['a','b']}},[],{allOf:[IF(1),IF(2)]}),ob({k:{enum:['a']}},[],{allOf:[IF(1),IF(3)]}));
  sh('allOf rule only','review',ob({k:st},[],{allOf:[IF(1),IF(2)]}),ob({k:st},[],{allOf:[IF(1),IF(3)]}));
  sh('enum type refuses','BREAK',{type:'string',enum:['1','2']},{type:'integer',enum:['1','2']},{y:e});
  sh('enum type refuses items','BREAK',{type:'array',items:{type:'string',enum:['1','2']}},{type:'array',items:{type:'integer',enum:['1','2']}},{y:e});
  const Nd=(...o)=>({Node:{anyOf:[ob({child:{$ref:'#/$defs/Node'}}),...o]}});
  sh('recursive hidden','BREAK|review',{anyOf:[{$ref:'#/$defs/Node'},st]},{anyOf:[{$ref:'#/$defs/Node'},st]},{y:e,d:Nd(st,it),d2:Nd(it)});
  sh('oneOf partial','review|BREAK',{oneOf:[{type:'integer',maximum:10},{type:'number',exclusiveMinimum:10}]},{oneOf:[{type:'integer',maximum:100},{type:'number',exclusiveMinimum:10}]});
  sh('oneOf disjoint','soft',{oneOf:[{type:'integer',maximum:10},{type:'number',exclusiveMinimum:20}]},{oneOf:[{type:'integer',maximum:15},{type:'number',exclusiveMinimum:20}]});
  sh('oneOf types','soft',{oneOf:[{type:'integer',maximum:10},st]},{oneOf:[{type:'integer',maximum:15},st]});
  const A=(n)=>({allOf:[{anyOf:[st,it]},{oneOf:[{type:'string',maxLength:n},it]}]});
  sh('allOf anyOf oneOf','review|BREAK',A(9),A(5),{y:e});
  const B=(...v)=>({allOf:[{enum:v},{anyOf:[{type:'string',minLength:1},it]}]});
  sh('allOf enum anyOf','review|BREAK',B('a','b'),B('a'),{y:e});
  for(const p of ['.*','','^.*$','^[\\s\\S]*$'])sh('pattern '+p,'same|soft|review',st,{...st,pattern:p});
  sh('pattern .+','same|soft|review',{...st,minLength:1},{...st,minLength:1,pattern:'.+'});
  sh('pattern real','BREAK',st,{...st,pattern:'.+'});
  const tp=(...p)=>({type:'array',prefixItems:p,items:false});
  sh('tuple max','same|soft',tp(st,it),{...tp(st,it),maxItems:2});
  sh('closed max','same|soft',ob({a:st,b:st},[],{additionalProperties:false}),ob({a:st,b:st},[],{additionalProperties:false,maxProperties:2}));
  sh('tuple loosened','soft',tp(st,st),tp(st,{type:['string','null']}));
  sh('tuple both','soft',tp(st,it),tp({type:['string','integer']},{type:['string','integer']}));
  sh('tuple narrowed','BREAK',tp(st,{type:['string','null']}),tp(st,st));
  sh('tuple shorter','BREAK',tp(st,it),tp(st));
  sh('tuple longer','soft',tp(st),tp(st,it));
  sh('tuple closed','BREAK',{type:'array',prefixItems:[st,it]},tp(st,it));
  sh('tuple from list','BREAK',{type:'array',items:st},tp(st,it));
  sh('tuple d7','same',tp(st,it),{type:'array',items:[st,it],additionalItems:false});
  const q={type:'object',required:true,additionalProperties:st};
  sh('required true','soft',{...q,description:'a'},{...q,description:'b'});
  sh('cover open field','BREAK|review',{anyOf:[ob({mode:{enum:['fast','slow']}},['mode']),ob({mode:st,limit:it},['mode'])]},{anyOf:[ob({mode:{enum:['fast']}},['mode']),ob({mode:st,limit:it},['mode'])]},{y:e});
  const defs=(n,s,k)=>Object.fromEntries(Array.from({length:n},(_,i)=>['N'+i+s,ob(Object.fromEntries(k.map((d)=>['f'+d,{$ref:'#/$defs/N'+((i+d)%n)+s}])))]));
  sh('rename','same|soft',{$ref:'#/$defs/N0'},{$ref:'#/$defs/N0Input'},{d:defs(8,'',[1,2]),d2:defs(8,'Input',[1,2])});
  sh('rename','same|soft',{$ref:'#/$defs/N0'},{$ref:'#/$defs/N0Input'},{d:defs(4,'',[0,1,2,3]),d2:defs(4,'Input',[0,1,2,3])});
  sh('redos','review|BREAK',{type:'string',enum:Array.from({length:20},(_,i)=>'a'.repeat(40)+'!'+i)},{type:'string',enum:Array.from({length:20},(_,i)=>'a'.repeat(40)+'!'+i),pattern:'^(a+)+$'});
  const U=(n,L)=>({anyOf:Array.from({length:n},(_,i)=>ob({['f'+i]:{type:'string',maxLength:L}},['f'+i]))});const many=(k,n,L)=>ob(Object.fromEntries(Array.from({length:k},(_,i)=>['u'+i,U(n,L+i)])));
  sh('many','BREAK',many(100,40,500),many(100,40,300));
  // Definitions that refer to each other, a pattern that runs away on every value, a hundred unions: seconds each, or minutes, when nothing is remembered.
  assert.ok(performance.now() - started < 30_000);
});

test('a union with keywords beside it, labels, values its own limits refuse, whole-number steps', () => {
  const e = { extra: { type: 'string' } };
  const m = (schema, more = {}, defs) => menuOf([{ name: 't', description: 'T.', inputSchema: { type: 'object', properties: { p: schema, ...more }, ...(defs ? { $defs: defs } : {}) } }]);
  // BREAK: turns a call away. review: can't be told. soft: said, and safe. same: no change to say.
  const sh = (label, want, a, b, o = {}) => {
    const f = diffMenus(m(a, {}, o.d), m(b, o.y, o.d2 ?? o.d)).findings.filter((x) => x.rule !== 'diff/schema-equivalent' && !/extra/.test(x.message));
    const got = f.some((x) => x.class === 'breaking') ? 'BREAK' : f.some((x) => x.rule === 'diff/schema-other') ? 'review' : f.length ? 'soft' : 'same';
    assert.ok(want.split('|').includes(got), `${label}: ${got}, not ${want}: ${f.map((x) => x.message).join(' / ')}`);
  };
  const st={type:'string'},it={type:'integer'},nul={type:'null'};
  const ob=(p,r=[],x={})=>({type:'object',properties:p,required:r,...x});
  sh('sibling type','BREAK',{type:'string',enum:['web','api']},{type:'object',properties:{id:st,name:st},anyOf:[{required:['id']},{required:['name']}]});
  sh('sibling limit','BREAK',st,{type:'string',maxLength:5,anyOf:[{minLength:0},{const:'x'}]});
  sh('sibling required','soft|review',ob({id:st,name:st},['id']),{...ob({id:st,name:st}),anyOf:[{required:['id']},{required:['name']}]});
  sh('twins','BREAK',{oneOf:[{type:'string',format:'date'},{type:'string',format:'date-time'}]},{oneOf:[st,st]});
  sh('twins numbers','BREAK',{oneOf:[{type:'integer',maximum:3},{type:'integer',minimum:4}]},{oneOf:[it,it]});
  const S=(n)=>({type:'string',minLength:n});
  sh('replaced overlap','BREAK|review',{oneOf:[S(3),S(2),{type:'number',minimum:1}]},{oneOf:[{type:'number',maximum:5},S(2),{type:'number',minimum:1}]});
  sh('large multiple','BREAK',{type:'integer',enum:[4294967297,4294967298]},{type:'integer',multipleOf:2});
  const L=(x)=>({oneOf:[{const:'fast'},{const:'legacy',...x}]});
  sh('deprecated','soft|review',L({}),L({deprecated:true}));
  sh('undeprecated','soft|review',L({deprecated:true}),L({}));
  sh('label','soft|review',L({}),L({'x-note':'old'}));
  const dead={type:'integer',enum:[10,50,100],maximum:50};
  sh('dead value','same',dead,dead,{y:e});
  const dn={allOf:[{enum:['a','b','c']},{not:{enum:['c']}}]};
  sh('dead not','same',dn,dn,{y:e});
  const nl={type:['string','null'],maxLength:100};
  sh('nullable gains','soft',nl,{anyOf:[nl,ob({a:st})]});
  const ne={type:['string','null'],enum:['a','b',null]};
  sh('nullable enum gains','soft',ne,{anyOf:[ne,ob({a:st})]});
  const na={type:['array','null'],items:st};
  sh('nullable array gains','soft',na,{anyOf:[na,ob({a:st})]});
  const al={allOf:[{type:'string',maxLength:9},{maxLength:5}]};
  sh('allOf beside union','soft|review',al,{anyOf:[al,nul]});
  sh('allOf beside union back','BREAK',{anyOf:[al,nul]},al);
  const nest={oneOf:[st,{anyOf:[{type:'string',maxLength:5},{type:'string',pattern:'^x'}]}]};
  sh('nested same','same',nest,nest,{y:e});
  sh('null const','same',nul,{const:null});
  sh('null const union','soft',{anyOf:[{const:null},{enum:['a','b']}]},{anyOf:[{const:null},{enum:['a','b'],default:'a'}]});
  sh('booleans','same|soft',{type:'boolean'},{type:'boolean',enum:[true,false]});
  sh('one boolean','BREAK',{type:'boolean'},{type:'boolean',enum:[true]});
  const mu=(m)=>({type:'integer',multipleOf:m});
  sh('step 1.5','same',mu(1.5),mu(3));
  sh('step 2.5','same',mu(2.5),mu(5));
  sh('step .5','same',it,mu(0.5));
  sh('step 3','BREAK',it,mu(1.5));
  sh('unique one','soft',{type:'array',items:st,maxItems:1},{type:'array',items:st,maxItems:5,uniqueItems:true});
  sh('unique','BREAK',{type:'array',items:st,maxItems:2},{type:'array',items:st,maxItems:2,uniqueItems:true});
});

test('recursive definitions and oneOf options: what a definition or an option newly takes, or refuses, is said wherever it is used', () => {
  const e = { extra: { type: 'string' } };
  const m = (schema, more = {}, defs) => menuOf([{ name: 't', description: 'T.', inputSchema: { type: 'object', properties: { p: schema, ...more }, ...(defs ? { $defs: defs } : {}) } }]);
  // BREAK: turns a call away. review: can't be told. soft: said, and safe. same: no change to say.
  const sh = (label, want, a, b, o = {}) => {
    const f = diffMenus(m(a, {}, o.d), m(b, o.y, o.d2 ?? o.d)).findings.filter((x) => x.rule !== 'diff/schema-equivalent' && !/extra/.test(x.message));
    const got = f.some((x) => x.class === 'breaking') ? 'BREAK' : f.some((x) => x.rule === 'diff/schema-other') ? 'review' : f.length ? 'soft' : 'same';
    assert.ok(want.split('|').includes(got), `${label}: ${got}, not ${want}: ${f.map((x) => x.message).join(' / ')}`);
  };
  const st={type:'string'},it={type:'integer'},nul={type:'null'};
  const ob=(p,r=[],x={})=>({type:'object',properties:p,required:r,...x});
  const ref=(n)=>({$ref:'#/$defs/'+n});
  const Ki=(F)=>({Filter:ob({kids:{type:'array',items:F}}),Tree:ob({kids:{type:'array',items:{}}})});
  const an={anyOf:[ref('Filter'),ref('Tree')]};
  sh('dropped pair, any first','BREAK|review',an,an,{y:{only:ref('Filter')},x:{only:ref('Filter')},d:Ki(ref('Filter')),d2:Ki(st)});
  sh('oneOf option drops a field','BREAK|review',{oneOf:[ob({url:st},['url']),ob({path:st,url:it},['path'])]},{oneOf:[ob({url:st},['url']),ob({path:st},['path'])]});
  const cl={additionalProperties:false};
  sh('oneOf closed option gains a field','BREAK|review',{oneOf:[ob({url:st},['url'],cl),ob({path:st,url:it},['path'],cl)]},{oneOf:[ob({url:st,path:st},['url'],cl),ob({path:st,url:st},['path'],cl)]});
  const uo=(r)=>({anyOf:[{oneOf:[ob({url:st},['url']),ob({url:st,path:st},r)]},nul]});
  sh('nullable oneOf','BREAK|review',uo(['url','path']),uo(['url']));
  const G=(r)=>({Leaf:ob({field:st},['field']),Group:ob({children:{type:'array',items:{oneOf:[ref('Leaf'),ref('Group')]}}},r)});
  sh('recursive group overlaps','BREAK|review',ref('Group'),ref('Group'),{d:G(['children']),d2:G([])});
  const NR=(n,x={})=>({[n]:ob({name:st,left:ref(n),right:{...ref(n),...x}})});
  sh('beside a renamed ref','BREAK',ref('Node'),ref('NodeInput'),{y:e,d:NR('Node'),d2:NR('NodeInput',{required:['name']})});
  sh('text beside a renamed ref','soft',ref('Node'),ref('NodeInput'),{y:e,d:NR('Node',{description:'a'}),d2:NR('NodeInput',{description:'b'})});
  const xs={type:'object',properties:{a:st}};for(const r of [true,false])sh('draft-03 required '+r,'same|soft|review',xs,{...xs,required:r});
  sh('one-option oneOf','same',{},{oneOf:[{}]});sh('one-option oneOf with text','soft|same',{},{oneOf:[{description:'Any.'}]});
  sh('one-option all types','same',{},{oneOf:[{type:['array','boolean','null','number','object','string']}]});
  sh('one-option anyOf','same',st,{anyOf:[st]});
  const Lp={A:{anyOf:[ref('A'),{anyOf:[ref('A'),ref('A')]},st]}};
  sh('points to itself','soft|same|review',ref('A'),{...ref('A'),description:'x'},{d:Lp});
});

test('a union with keywords beside it that becomes an option, options its type rules out, and overlaps one level down', () => {
  const str = { type: 'string' };
  const nul = { type: 'null' };
  const x = (schema, $defs) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x: schema }, ...($defs ? { $defs } : {}) } }]);
  const rules = (a, b, d, d2 = d) => diffMenus(x(a, d), x(b, d2)).findings.map((f) => `${f.class} ${f.rule}`);
  const F = { type: 'object', properties: { a: str, b: str }, anyOf: [{ required: ['a'] }, { required: ['b'] }] };
  const field = { allOf: [{ $ref: '#/$defs/F' }], description: 'd' };
  assert.deepEqual(rules(field, { anyOf: [field, nul] }, { F }).filter((f) => !f.includes('description')), ['minor diff/type-widened']);
  const q = (maxLength) => ({ type: 'string', maxLength, anyOf: [{ pattern: '^a' }, { minLength: 2 }] });
  assert.deepEqual(rules(q(3), { anyOf: [q(3), nul] }), ['minor diff/type-widened']);
  assert.deepEqual(rules(q(3), { anyOf: [q(2), nul] }).filter((f) => f.startsWith('breaking')), ['breaking diff/constraint-tightened']);
  // The value its limit refused is let through, whatever else changed.
  const listed = { type: 'string', enum: ['abc', 'abcdefg'] };
  assert.deepEqual(rules({ ...listed, maxLength: 5, description: 'a' }, { ...listed, description: 'b' }).sort(), ['minor diff/constraint-relaxed', 'notice diff/description']);
  // A string's null option takes nothing, and the date is in both options.
  const date = { type: 'string', format: 'date' };
  assert.deepEqual(rules(date, { ...date, oneOf: [{}, { enum: [null, '2020-01-01', 3] }] }), ['notice diff/schema-other']);
  const inner = { oneOf: [{ const: 'x', type: 'string', title: 'X' }, { const: 1, type: 'integer', title: '1' }] };
  const outer = (o) => ({ anyOf: [{ oneOf: [{ type: 'number' }, o] }, nul] });
  assert.ok(rules(outer(inner), outer({ anyOf: [inner] })).every((f) => f.startsWith('notice')));
  const [A, B] = [{ type: 'string', maxLength: 4, pattern: '^[a-z]{2}$' }, { type: 'string', minLength: 2, if: { minLength: 9 }, then: { maxLength: 20 } }];
  const nested = (b) => ({ oneOf: [{ oneOf: [A, b] }, { type: 'integer' }] });
  const said = diffMenus(x(nested({ ...B, pattern: '^[0-9]+$' })), x(nested(B))).findings;
  assert.ok(said.some((f) => f.rule === 'diff/schema-other' && f.message.includes('`string #2` option') && f.message.includes('`string #1` one')), JSON.stringify(said));
  // Dropped once, said once.
  const both = { type: ['object', 'string'], properties: { a: {} } };
  assert.deepEqual(diffMenus(x({ ...both, format: 'x' }), x(both)).findings.map((f) => f.message), ['`t.x`: format "x" → (unset).']);
});

test('a recursive union of twelve operators is compared in seconds', () => {
  const E = (minimum) => ({ E: { anyOf: [{ type: 'number', minimum }, ...Array.from({ length: 12 }, (_, i) => ({ type: 'object', properties: { op: { const: `o${i}` }, left: { $ref: '#/$defs/E' }, right: { $ref: '#/$defs/E' } }, required: ['op', 'left', 'right'] }))] } });
  const m = (d) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x: { $ref: '#/$defs/E' } }, $defs: d } }]);
  const start = performance.now();
  assert.deepEqual(diffMenus(m(E(1)), m(E(0))).findings.map((f) => f.rule), ['diff/constraint-relaxed']);
  assert.ok(performance.now() - start < 20_000);
});

test('a oneOf of types that overlap refuses what both take, in a map as much as in a parameter', () => {
  const [str, int, num, nul] = ['string', 'integer', 'number', 'null'].map((type) => ({ type }));
  const x = (schema) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x: schema } } }]);
  const map = (additionalProperties) => ({ type: 'object', additionalProperties });
  for (const [a, b] of [[{ anyOf: [int, num] }, { oneOf: [int, num] }], [str, { oneOf: [str, str] }], [num, { oneOf: [int, num] }]]) {
    for (const [was, is] of [[a, b], [map(a), map(b)]]) {
      const { findings } = diffMenus(x(was), x(is));
      assert.deepEqual(findings.map((f) => `${f.class} ${f.rule}`), ['breaking diff/constraint-tightened'], JSON.stringify([was, is, findings]));
      assert.ok(diffMenus(x(is), x(was)).findings.every((f) => f.class !== 'breaking'));
    }
  }
  assert.deepEqual(diffMenus(x({ anyOf: [str, nul] }), x({ oneOf: [str, nul] })).findings.filter((f) => f.rule !== 'diff/schema-equivalent'), []);
});

test('definitions written out or renamed, fields moved to a pattern, ranges split over options, twin options', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'},nul={type:'null'};const ref=n=>({$ref:'#/$defs/'+n});
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : 'soft';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const cl={additionalProperties:false};const N=(c)=>({type:'object',properties:{text:st,children:{type:'array',items:c}},...cl});const end=N({type:'object',properties:{text:st},...cl});
  go('1 written out','BREAK review',ref('Node'),N(end),{Node:N(ref('Node'))},{});
  go('1 written out 3','BREAK review',ref('Node'),N(N(end)),{Node:N(ref('Node'))},{});
  const s2=(l)=>({oneOf:[{type:'string',pattern:'^https://'},{type:'string',maxLength:40,anyOf:l.map(p=>({pattern:p}))}]});
  go('2 inside option','BREAK review',s2(['^/','^\\./']),s2(['^/','^\\./','^[a-z]+:']));
  const P=(n)=>({[n]:{anyOf:[{type:'object',properties:{name:st,children:{type:'array',items:{oneOf:[st,ref(n)]}}}},st]}});
  go('3 renamed','soft review',ref('Node'),ref('Node-Input'),P('Node'),P('Node-Input'));
  const o=(n)=>({type:'object',properties:{[n]:st},required:[n]});
  go('4 allOf part union','review',{allOf:[o('a'),o('b')]},{allOf:[o('a'),{anyOf:[o('b'),o('c')]}]});
  go('5 to pattern','soft review',{type:'object',properties:{'x-id':st},...cl},{type:'object',patternProperties:{'^x-':st},...cl});
  go('5 narrower','BREAK',{type:'object',properties:{'x-id':st},...cl},{type:'object',patternProperties:{'^x-':it},...cl});
  go('5 closed by all','soft review',{type:'object',properties:{a:st}},{type:'object',properties:{a:st},patternProperties:{'^.*$':{}},...cl});
  go('6 email min','review',{type:'string',format:'email'},{type:'string',format:'email',minLength:1});
  go('6 email max','BREAK',{type:'string',format:'email'},{type:'string',format:'email',maxLength:100});
  go('7 split','soft',it,{anyOf:[{type:'integer',maximum:5},{type:'integer',minimum:6}]});
  go('7 gap','BREAK',it,{anyOf:[{type:'integer',maximum:5},{type:'integer',minimum:7}]});
  go('7 numbers','BREAK',nu,{anyOf:[{type:'number',maximum:5},{type:'number',minimum:6}]});
  go('7 numbers meet','soft',nu,{anyOf:[{type:'number',maximum:5},{type:'number',exclusiveMinimum:5}]});
  go('7 both open','BREAK',nu,{anyOf:[{type:'number',exclusiveMaximum:5},{type:'number',exclusiveMinimum:5}]});
  go('7 bounded','soft',{type:'integer',minimum:0,maximum:9},{anyOf:[{type:'integer',minimum:0,maximum:4},{type:'integer',minimum:5,maximum:9}]});
  go('7 lengths','soft',st,{anyOf:[{type:'string',maxLength:3},{type:'string',minLength:4}]});
  go('7 oneOf overlap','BREAK review',it,{oneOf:[{type:'integer',maximum:6},{type:'integer',minimum:6}]});
  go('7 starts late','BREAK',it,{anyOf:[{type:'integer',minimum:0,maximum:5},{type:'integer',minimum:6}]});
  const tw=(n)=>({oneOf:[{type:'string',maxLength:n},{type:'string',maxLength:n},it]});
  go('8 twins','soft review',tw(5),tw(10));
  go('8 become twins','BREAK',{oneOf:[{type:'string',maxLength:5},it]},{oneOf:[{type:'string',maxLength:5},{type:'string',maxLength:5},it]});
});

test('keywords beside a $ref, limits only in name, patterns nobody can run, and a oneOf that becomes an anyOf', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const N={N:{...st,maxLength:5}};
  go('1 respelled','silent soft',{...ref('N'),maxLength:10},{allOf:[ref('N')],maxLength:10},N);
  go('1 tighter beside','BREAK',ref('N'),{...ref('N'),maxLength:3},N);
  go('1 looser beside','silent soft',ref('N'),{...ref('N'),maxLength:8},N);
  const B=(r)=>({B:{type:'object',properties:{a:st,b:st},...(r?{required:r}:{})}});
  go('1 target requires more','BREAK',{...ref('B'),required:['b']},{...ref('B'),required:['b']},B(),B(['a']));
  go('1 closed target','silent soft',{...ref('C'),properties:{z:st}},{allOf:[ref('C')],properties:{z:st}},{C:{type:'object',properties:{a:st},...cl}});
  const R=(r)=>({type:'object',properties:{next:{...ref('R'),required:r}}});
  go('1 recursive','silent',ref('R'),ref('R'),{R:R(['next'])});
  for(const p of ['^[a-z]*','a*','^\\s*','^[\\s\\S]{0,}$','(a|b)?'])go('2 '+p,'silent soft',st,{...st,pattern:p});for(const p of ['^[a-z]*$','^[a-z]+','^a?$','^(?!x)'])go('2 real '+p,'BREAK review',st,{...st,pattern:p});
  go('2 lengths','silent soft',{...st,minLength:1,maxLength:10},{...st,pattern:'^[\\s\\S]{1,10}$'});
  go('2 lengths back','silent soft',{...st,pattern:'^[\\s\\S]{1,10}$'},{...st,minLength:1,maxLength:10});
  go('2 lengths tighter','BREAK',{...st,minLength:1,maxLength:20},{...st,pattern:'^[\\s\\S]{1,10}$'});
  go('2 lengths new','BREAK',st,{...st,pattern:'^[\\s\\S]{1,10}$'});
  go('2 lengths looser','soft',{...st,pattern:'^[\\s\\S]{1,10}$'},{...st,minLength:1,maxLength:20});
  go('3 float','silent soft',{...nu,minimum:0},{...nu,minimum:0,maximum:Number.MAX_VALUE});for(const m of [2147483647,Number.MAX_SAFE_INTEGER]){go('3 len','silent soft',st,{...st,maxLength:m});
  go('3 items','silent soft',{type:'array',items:st},{type:'array',items:st,maxItems:m})}go('3 real','BREAK',it,{...it,maximum:2147483647});
  const tu={type:'array',prefixItems:[st,it]};
  go('4 tuple opened','soft review',{...tu,items:false},{...tu,maxItems:5});
  go('4 tuple closed','BREAK',{...tu,maxItems:5},{...tu,items:false});
  go('4 plain','BREAK',{...tu,maxItems:5},{...tu,maxItems:4});
  const X={type:'object',properties:{'x-id':st},...cl};
  go('6 unread','review',X,{type:'object',patternProperties:{'(?i)^x-':st},...cl});const H={type:'object',patternProperties:{'(?i)^x-':st}};
  go('6 unread new','review',H,{...H,properties:{'x-id':it}});
  go('6 removed','BREAK',X,{type:'object',patternProperties:{'^y-':st},...cl});
  const O=(k)=>({[k]:[{...st,maxLength:5},{...st,pattern:'^a'}]});const map=(v)=>({type:'object',additionalProperties:v});
  go('7 map','review',map(O('oneOf')),map(O('anyOf')));
  go('7 tuple','review',{...tu,prefixItems:[O('oneOf')]},{...tu,prefixItems:[O('anyOf')]});
  go('7 disjoint','silent',map({oneOf:[st,it]}),map({anyOf:[st,it]}));
});

test('a pattern on names, keywords of a type the value may not have, and lengths written as a pattern', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const om=(p)=>({type:'object',patternProperties:{[p]:st},...cl});
  const M={type:'object',additionalProperties:st};
  for(const p of ['^(?!\\$)','^(?!__)','^[^$]*$'])go('1 '+p,'BREAK review',M,om(p));
  for(const p of ['.*','^(.*)$'])go('1 all '+p,'silent',M,om(p));
  const N={type:'null'};
  const two=(t,m)=>({oneOf:[{type:t},{type:['string',t],...(m?{maxLength:m}:{})}]});
  for(const t of ['null','integer','boolean'])go('2 '+t,'soft review',two(t,2),two(t));
  go('2 newly doubled','BREAK review',{oneOf:[N,{...st,maxLength:2}]},{oneOf:[N,{type:['string','null'],maxLength:2}]});
  go('2 idle','soft',N,{type:['null','string'],maxLength:2});
  go('2 not idle','BREAK review',{type:['null','string']},{type:['null','string','integer'],maxLength:2});
  go('2 not idle format','BREAK review',st,{type:['string','null'],format:'email'});
  const L=(a,b)=>({...st,pattern:`^[\\s\\S]{${a},${b}}$`});
  go('3 looser','soft',{...st,maxLength:5},L(0,10));
  go('3 tighter max','BREAK',{...st,maxLength:5},L(0,4));
  go('3 tighter min','BREAK',{...st,maxLength:5},L(2,10));
  go('3 pattern to pattern','soft',L(1,5),L(0,10));
  go('3 pattern to length','BREAK',L(0,10),{...st,maxLength:5});
});

test('what reads as a break and no value shows is for review, and a real one still breaks', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const N={type:'null'},ob=(p,x={})=>({type:'object',properties:p,...x}),ar=(i)=>({type:'array',items:i});
  const slug=ob({slug:st},{required:['slug']}),map0={type:'object',additionalProperties:{}};
  go('2 allOf','soft review silent',{allOf:[map0,slug]},{anyOf:[{allOf:[{anyOf:[map0,N]},slug]},N]});
  go('2 gone','BREAK',{anyOf:[slug,st]},{anyOf:[ob({id:st},{required:['id']}),st]});
  go('3 filters','review',{type:'object'},ob({limit:it}));
  go('3 any','silent soft',{type:'object'},ob({limit:{}}));
  go('3 had fields','silent soft',ob({a:st}),ob({a:st,b:it}));
  go('4 date','review',{...st,enum:['today','2026-03-05']},{anyOf:[{const:'today'},{...st,format:'date'}]});
  // The one date toolmenu makes up itself, and so knows to be one.
  go('4 known date','soft',{...st,enum:['today','2026-01-01']},{anyOf:[{const:'today'},{...st,format:'date'}]});
  go('4 lost','BREAK',{...st,enum:['today','x']},{anyOf:[{const:'today'},it]});
  const T=(f)=>({anyOf:['lo','mid','hi'].map((c,i)=>({const:c,title:c,...(f&&i===0?{type:'string',format:'date'}:{})}))});
  go('4 titled','review silent soft',T(),T(1));
  const idn=(x={})=>ob({id:st,name:st,...x},{anyOf:[{required:['id']},{required:['name']}]});
  const un=(x)=>({oneOf:[{...st,enum:['auto','none']},st,idn(x)]});
  go('5 optional','review soft',un(),{anyOf:[un({z:it}),N]});
  const five=(l)=>({oneOf:[{type:['array','null'],items:{type:['string','null']}},{type:['string','null']},{type:['string','null']},st,l]});
  go('6 dup','review soft',five(ar(st)),five({anyOf:[ar(st),N]}));
  go('6 real','BREAK',{oneOf:[N,ar(st)]},{oneOf:[N,{anyOf:[ar(st),N]}]});
  const O={oneOf:[ob({id:st},{required:['id']}),ob({name:st},{required:['name']})]};
  go('7','soft',O,{anyOf:[O,N]});
  go('7 real','review',O,{anyOf:O.oneOf});
  go('8 listed','silent soft',{...st,enum:['','asc','desc'],minLength:1},{...st,enum:['asc','desc'],minLength:1});
  go('8 real','BREAK',{...st,enum:['z','asc','desc'],minLength:1},{...st,enum:['asc','desc'],minLength:1});
  const P=(f)=>({P:{oneOf:[0,1,2,3].map(c=>({const:c,title:'t'+c,...(f?{type:'integer',format:'int32'}:{})}))}});
  go('8 pool','silent soft review',{...ref('P'),minimum:2},{...ref('P'),minimum:2},P(),P(1));
  go('9','soft',{anyOf:[st,it]},{type:['string','integer','array'],maxItems:3});
  go('9 real','BREAK',{anyOf:[st,ar(st)]},{type:['string','array'],items:st,maxItems:3});
  go('10 int','silent soft',{...it,minimum:3,maximum:3},{...it,minimum:1,maximum:5,multipleOf:3});
  go('10 real','BREAK',{...it,minimum:3,maximum:4},{...it,minimum:1,maximum:5,multipleOf:3});
  go('10 str','silent soft',{...st,maxLength:0},{...st,pattern:'^$'});
  go('10 str real','BREAK',{...st,maxLength:1},{...st,pattern:'^$'});
});

test('limits that give way to a list of values, and ranges beside a limit of another type', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const N={type:'null'};
  go('2 to 3','silent',{...it,minimum:1,maximum:3},{...it,enum:[1,2,3]});
  go('2 of 3','BREAK',{...it,minimum:1,maximum:3},{...it,enum:[1,2]});
  const only=(n,rule,a,b)=>assert.deepEqual([...new Set(diffMenus(menu(a),menu(b)).findings.map(f=>f.rule))],[rule],n);
  only('text','diff/enum-narrowed',{...st,maxLength:5},{...st,enum:['a','b']});
  only('number','diff/enum-narrowed',{...it,minimum:1,maximum:100},{...it,enum:[1,2]});
  only('format','diff/enum-narrowed',{...st,format:'date'},{...st,enum:['2026-01-01']});
  go('3 idle','soft silent review',{...it,maxLength:2},{maxLength:2,anyOf:[{...it,maximum:2},{...it,minimum:3}]});
  go('3 gap','BREAK',{...it,maxLength:2},{maxLength:2,anyOf:[{...it,maximum:2},{...it,minimum:4}]});
});

test('labels and limits beside an option that takes anything, and a field described in two places', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const N={type:'null'},ob=(p,x={})=>({type:'object',properties:p,...x}),bo={type:'boolean'};
  for(const l of [{deprecated:true},{readOnly:true},{'x-a':1}]){go('1 label','silent soft review',{anyOf:[{},N]},{anyOf:[{},N],...l});
  go('1 label in','silent soft review',{anyOf:[{},N]},{anyOf:[l,N]})}
  go('1 real','BREAK',{anyOf:[{},N]},{anyOf:[st,N]});
  const b5={...st,maxLength:5};
  go('2 parts','silent soft',ob({b:st},{allOf:[{properties:{b:{maxLength:5}}}]}),ob({b:b5}));
  go('2 back','silent soft',ob({b:b5}),ob({b:st},{allOf:[{properties:{b:{maxLength:5}}}]}));
  go('2 ref','silent soft',{...ref('T'),properties:{b:{maxLength:5}}},ob({b:b5}),{T:ob({b:st})});
  go('2 tighter','BREAK',ob({b:st},{allOf:[{properties:{b:{maxLength:5}}}]}),ob({b:{...st,maxLength:4}}));
  const pp={patternProperties:{'^x-':st}};
  go('3 dropped','silent soft',ob({a:bo,'x-id':{description:'an id'}},pp),ob({a:bo},pp));
  go('3 both','silent soft',ob({'x-id':{}},pp),ob({'x-id':st},pp));
  go('3 tighter','BREAK',ob({'x-id':{}},pp),ob({'x-id':b5},pp));
  go('3 pattern new','BREAK',ob({'x-id':{}}),ob({'x-id':{}},pp));
  go('3 looser','soft',ob({'x-id':b5},pp),ob({},pp));
  go('4 format','review',{anyOf:[{},bo]},{anyOf:[{},bo],format:'date'});
  go('4 length','BREAK',{anyOf:[{},bo]},{anyOf:[{},bo],maxLength:5});
  go('4 looser','soft',{anyOf:[{},bo],maxLength:5},{anyOf:[{},bo]});
  go('4 options','BREAK',{anyOf:[{},bo]},{anyOf:[st,bo],maxLength:5});
});

test('a format on a number, a oneOf two unions deep, and a default on one of the listed values', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const N={type:'null'},ob=(p,x={})=>({type:'object',properties:p,...x});
  go('1 int32','review',it,{...it,format:'int32'});
  go('1 number','review',{...nu,format:'float'},{...nu,format:'double'});
  const U=(k)=>({[k]:['a','b','c'].map(r=>ob({[r]:st},{required:[r]}))});
  const deep=(u)=>({anyOf:[{anyOf:[u,N]},st]});
  go('2 deep','BREAK review',deep(U('anyOf')),deep(U('oneOf')));
  go('2 place','BREAK review',{type:'array',prefixItems:[deep(U('anyOf'))]},{type:'array',prefixItems:[deep(U('oneOf'))]});
  go('2 same','silent',deep(U('oneOf')),deep(U('oneOf')));
  go('2 third','BREAK review',deep({oneOf:U('oneOf').oneOf.slice(0,2)}),deep(U('oneOf')));
  const L=(x,y={})=>({anyOf:[{...st,const:'a',...x},{...st,const:'b',...y}]});
  const M=(a,b)=>diffMenus(menu(a),menu(b)).findings.map(f=>f.rule);
  assert.deepEqual(M(L({default:'a'}),L({})),['diff/param-default']);
  assert.ok(!M(L({maxLength:5},{maxLength:5}),L({})).includes('diff/enum-widened'));
  assert.ok(M(L({maxLength:5}),{anyOf:[...L({}).anyOf,{const:'c'}]}).some(r=>/widened/.test(r)));
});

test('a parameter that changed is never left out because another one has findings', () => {
  const pair = (x) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: x } }]);
  const d = diffMenus(pair({ a: { type: 'string', minLength: 1, maxLength: 10 }, b: { type: 'string' } }), pair({ a: { type: 'string', pattern: '^[\\s\\S]{1,10}$' }, b: { type: 'integer' } }));
  assert.deepEqual(d.findings.map((f) => f.message.split('.')[1].slice(0, 2) + ' ' + f.class), ['b` breaking', 'a` notice']);
});

test('an object that stops listing its fields, steps a float misses, and a root union of one that gains an option', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const ob=(p,x={})=>({type:'object',properties:p,...x});
  const A=ob({a:st},{required:['a']});
  for(const t of [{type:'object'},{type:['object','null']}])go('2 free','review soft',A,t);
  go('2 map refuses','BREAK',A,{type:'object',additionalProperties:it});
  go('2 closed','BREAK',A,{type:'object',...cl});
  go('2 other fields','BREAK',A,ob({b:st}));
  go('5 strict','review',{...nu,enum:[.1,.3]},{...nu,enum:[.1,.3],multipleOf:.1});
  go('5 whole','silent soft',{...nu,enum:[1,3]},{...nu,enum:[1,3],multipleOf:1});
  go('5 step','review',{...nu,multipleOf:.3},{...nu,multipleOf:.1});
  go('5 off','BREAK',{...nu,enum:[.1,.25]},{...nu,enum:[.1,.25],multipleOf:.1});
  const iff=(then)=>({allOf:[ob({k:{enum:['a','b']},z:st},{required:['k']}),{if:{properties:{k:{const:'a'}}},then}]});
  go('if new','BREAK review',iff({}),iff({required:['z']}));
  const root=(...o)=>({toolmenu:1,server:{},capturedAt:'',totalTokens:1,tools:[{name:'t',description:'T.',tokens:1,inputSchema:{type:'object',oneOf:o}}]});
  const one=ob({action:{const:'get'},id:st},{required:['action','id']}),two=ob({action:{const:'list'},page:it},{required:['action']});
  for(const [x,y] of [[root(one),root(one,two)],[root(one,two),root(one)]])assert.deepEqual([...new Set(diffMenus(x,y).findings.map(f=>f.rule))],['diff/schema-other']);
});

test('a number format\'s own range written out, and a oneOf with an option that takes anything', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const N={type:'null'},M=(a,b)=>diffMenus(menu(a),menu(b)).findings.filter(f=>f.class==='breaking').map(f=>f.message);
  const u8={...it,format:'uint8'},i32={...it,format:'int32'};
  go('1 uint8','review',{...u8,minimum:0},{...u8,minimum:0,maximum:255});
  go('1 int32','review',i32,{...i32,minimum:-(2**31),maximum:2**31-1});
  go('1 tighter','BREAK',{...u8,minimum:0},{...u8,minimum:0,maximum:254});
  go('1 no format','BREAK',it,{...it,maximum:255});
  go('1 looser','soft',{...u8,maximum:100},{...u8,maximum:200});
  go('1 one end','BREAK',u8,{...u8,minimum:5,maximum:255});
  go('2 oneOf','BREAK',{anyOf:[{},N]},{oneOf:[{},N]});
  go('2 back','soft review',{oneOf:[{},N]},{anyOf:[{},N]});
  go('2 gone','BREAK',{anyOf:[{},N]},{oneOf:[st,N]});
  go('2 same','silent',{oneOf:[{},N]},{oneOf:[N,{}]});
  assert.match(M({anyOf:[{},N]},{oneOf:[{},N]})[0],/refuses what the others take \(`null`\)/);
});

test('a oneOf with its type beside it, and limits between two steps of a multipleOf', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const T=(n,x={type:'string'},y={})=>({...x,oneOf:[{...y,minLength:n},{...y,pattern:'^https://'}]});
  go('1 beside','BREAK review',T(20),T(5));
  go('1 inside','BREAK review',T(20,{},{type:'string'}),T(5,{},{type:'string'}));
  go('1 narrower','BREAK review',T(5),T(20));
  go('1 same','silent',T(5),T(5));
  const m=(by,lo,hi)=>({...nu,multipleOf:by,...(lo===undefined?{}:{minimum:lo}),...(hi===undefined?{}:{maximum:hi})});
  go('2 cents','silent soft',m(.01,.001),m(.01,.01));
  go('2 half','silent soft',m(.5,.2),m(.5,.5));
  go('2 max','silent soft',m(.1,0,.75),m(.1,0,.7));
  go('2 real','BREAK',m(.01,.001),m(.01,.02));
  go('2 max real','BREAK',m(.1,0,.75),m(.1,0,.6));
  go('2 looser','soft',m(.5,1),m(.5,.2));
  go('2 open','silent soft',{...nu,multipleOf:.5,exclusiveMinimum:0},m(.5,.5));
  go('2 integer','silent soft',{...it,multipleOf:1.5,minimum:1},{...it,multipleOf:1.5,minimum:3});
});

test('a discriminator is the union\'s, and a pattern that is no regular expression lets nothing through for sure', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const M=(a,b)=>diffMenus(menu(a),menu(b)).findings.map(f=>f.rule+' '+f.message);
  const U=(k,n,x={})=>({[k]:Array.from({length:n},(_,i)=>({type:'object',properties:{kind:{const:'k'+i},v:st},required:['kind']})),...x});const dis={discriminator:{propertyName:'kind'}};
  for(const k of ['oneOf','anyOf'])for(const [a,b] of [[U(k,12),U(k,12,dis)],[U(k,12,dis),U(k,12)]]){const f=M(a,b);assert.equal(f.length,1,f.join('\n'));assert.match(f[0],/^diff\/schema-other `t\.p?x?` changed in keywords toolmenu doesn't classify: discriminator/)}
  for(const p of ['(.*','.*)','(^.*$','['])go('2 '+p,'BREAK review',st,{...st,pattern:p});go('2 pair','silent soft',st,{...st,pattern:'(.*)'});
});

test('long texts and far steps tried, any object beside an option, and draft-04\'s exclusive limits', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const ob=(p,r=[])=>({type:'object',properties:p,required:r}),an=(...o)=>({anyOf:o});
  const tx=(m)=>ob({text:{...st,maxLength:m}},['text']);
  go('1 long','BREAK',an(tx(1000),ob({text:{...st,maxLength:5000},lang:st},['text','lang'])),an(tx(1000)));
  go('1 covered','silent soft review',an(tx(5000),ob({text:{...st,maxLength:1000},lang:st},['text','lang'])),an(tx(5000)));
  go('1 multiple','BREAK',an({...it,multipleOf:5},{...it,minimum:0},st),an({...it,minimum:0},st));
  const free={type:'object',additionalProperties:true};
  const bl=(m)=>({type:'array',items:an(ob({type:{const:'text'},text:{...st,maxLength:m}},['type']),free)});
  go('2 open beside','silent soft review',bl(2000),bl(1000));
  go('2 not open','BREAK',an(tx(9),st),an(tx(8),st));
  go('2 other type','BREAK',an({...st,maxLength:9},free),an({...st,maxLength:8},free));
  const d4=(x)=>({...nu,minimum:0,...x});
  go('4 false','BREAK',d4({exclusiveMinimum:false,maximum:100}),d4({exclusiveMinimum:false,maximum:50}));
  go('4 true','silent soft',d4({exclusiveMinimum:true}),{...nu,exclusiveMinimum:0});
  go('4 opens','BREAK',d4({}),d4({exclusiveMinimum:true}));
  go('4 none','silent',d4({exclusiveMinimum:false}),d4({}));
});

test('a long value that proves a break is cut in the message', () => {
  const over = (n) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { p: { allOf: [{ type: 'string', maxLength: n }, { if: { minLength: 1 }, then: { minLength: 1 } }] } } } }]);
  for (const f of diffMenus(over(5000), over(4000)).findings) assert.ok(f.message.length < 400, f.message);
});

test('a range split into listed values and the rest, and a field moved in and out of an allOf beside if/then rules', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const an=(...o)=>({anyOf:o}),c=(v)=>({const:v});
  go('1 empty','silent soft review',st,an({...st,minLength:1},{...st,const:''}));
  go('1 zero','silent soft review',{...it,minimum:0},an(c(0),{...it,minimum:1}));
  go('1 number','silent soft review',{...nu,minimum:0},an(c(0),{...nu,exclusiveMinimum:0}));
  go('1 enum','silent soft review',{...it,minimum:0},an({enum:[0,1,2]},{...it,minimum:3}));
  go('1 gap','BREAK',{...it,minimum:0},an(c(0),{...it,minimum:5}));
  go('1 number gap','BREAK',{...nu,minimum:0},an(c(0),{...nu,minimum:1}));
  go('1 not empty','BREAK',st,an({...st,minLength:1},c('a')));
  go('1 other type','BREAK',{...it,minimum:0},an(c('0'),{...it,minimum:1}));
  const r=(k,f)=>({if:{properties:{k:{const:k}},required:['k']},then:{required:[f]}});
  const O=(p,req,...parts)=>({type:'object',properties:{k:st,...p},required:req,allOf:[r('a','x'),r('b','y'),...parts]});
  const m=(x)=>({m:{...it,...x}});
  const P=(x)=>({properties:m(x)});
  const cases=[['limit out','silent review',O(m(),[],P({maximum:5})),O(m({maximum:5}),[])],['limit in','silent review',O(m({maximum:5}),[]),O(m(),[],P({maximum:5}))],['enum out','silent review',O(m(),[],P({enum:[1,2]})),O(m({enum:[1,2]}),[])],['field in','silent review',O(m(),['m']),O({},[],{...P(),required:['m']})],['both already','silent soft review',O(m(),[],P({maximum:5})),O(m({maximum:5}),[],P({maximum:5}))],['real','BREAK',O(m(),[],P({maximum:5})),O(m({maximum:4}),[])],['real in part','BREAK',O(m(),[]),O(m(),[],P({maximum:4}))],['asked in part','BREAK',O(m(),[]),O(m(),[],{required:['m']})]];
  for(const [n,w,a,b] of cases)go('2 '+n,w,a,b);
  const root=(s)=>({toolmenu:1,server:{},capturedAt:'',totalTokens:1,tools:[{name:'t',description:'T.',tokens:1,inputSchema:s}]});
  for(const [n,w,a,b] of cases){const f=diffMenus(root(a),root(b)).findings.filter(x=>x.class==='breaking');assert.equal(f.length>0,w==='BREAK','at the root, '+n+': '+f.map(x=>x.message))}
});

test('what a union of a value and a range leaves out is said of the range', () => {
  const x = (schema) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x: schema } } }]);
  const d = diffMenus(x({ type: 'integer', minimum: 0 }), x({ anyOf: [{ const: 0 }, { type: 'integer', minimum: 5 }] }));
  assert.ok(d.findings.some((f) => f.rule === 'diff/constraint-tightened' && /minimum 0 → 5/.test(f.message)), JSON.stringify(d.findings));
  assert.ok(!d.findings.some((f) => /now limited to/.test(f.message)));
});

test('a oneOf that starts to overlap with a keyword added beside it, and a list of different listed values', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const ar=(x)=>({type:'array',...x});
  const has=ar({contains:it});
  for(const [n,x] of [['none',{}],['minItems',{minItems:0}],['unique',{uniqueItems:false}],['format',{format:'list'}],['limit',{maxItems:9}]])go('1 '+n,'review BREAK',{oneOf:[has,ar({items:st})]},{...x,oneOf:[has,ar({})]});
  go('1 no change','silent soft review',{oneOf:[has,ar({items:st})]},{minItems:0,oneOf:[has,ar({items:st})]});
  const li=(e,x)=>ar({uniqueItems:true,items:e,...x}),ab={...st,enum:['a','b']};
  go('2 enum','silent soft review',li(ab),li(ab,{maxItems:2}));
  go('2 bool','silent soft review',li({type:'boolean'}),li({type:'boolean'},{maxItems:2}));
  go('2 fewer','BREAK',li(ab),li(ab,{maxItems:1}));
  go('2 repeats','BREAK',ar({items:ab}),ar({items:ab,maxItems:2}));
  go('2 tuple','BREAK',li(ab,{prefixItems:[st]}),li(ab,{prefixItems:[st],maxItems:2}));
  go('2 free','BREAK',li(st),li(st,{maxItems:2}));
});

test('limits a not or an allOf part held already, parameters whose names start alike, and counts that are no counts', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const root=(s,d='T.')=>({toolmenu:1,server:{},capturedAt:'',totalTokens:1,tools:[{name:'t',description:d,tokens:1,inputSchema:s}]});
  const F=(a,b)=>diffMenus(root(a),root(b)).findings;
  const O=(properties,x={})=>({type:'object',properties,...x});
  const b1=(m)=>({b:{...it,minimum:m}});
  const closed=(m)=>O(b1(m),{additionalProperties:false});
  go('1 closed part','silent soft review',O({b:it},{allOf:[closed(1)]}),closed(1));
  go('1 looser','silent soft review',O({b:it},{allOf:[closed(-1)]}),closed(-5));
  go('1 same part','silent soft review',O({b:it},{allOf:[closed(1)]}),O(b1(1),{allOf:[closed(1)]}));
  go('1 tighter','BREAK',O({b:it},{allOf:[closed(1)]}),closed(3));
  for(const [a,b] of [[O({b:it},{allOf:[closed(1)]}),closed(1)],[O({b:it},{allOf:[closed(1)]}),O(b1(1),{allOf:[closed(1)]})]])assert.ok(!F(a,b).some(f=>f.class==='breaking'));
  go('2 number','review soft silent',{...it,minimum:0,not:{const:0}},{...it,minimum:1});
  go('2 empty','review soft silent',{...st,not:{const:''}},{...st,minLength:1});
  go('2 items','review soft silent',{type:'array',not:{maxItems:0}},{type:'array',minItems:1});
  go('2 contains','review soft silent',{type:'array',contains:it},{type:'array',minItems:1});
  go('2 real','BREAK',{...it,minimum:0,not:{const:0}},{...it,minimum:3});
  go('2 real text','BREAK',{...st,not:{const:''}},{...st,minLength:3});
  go('2 real max','BREAK',{...it,maximum:100,not:{const:7}},{...it,maximum:50,not:{const:7}});
  const two=(n,p,m)=>O({user:{...st,pattern:p},[n]:{...st,maxLength:m}});
  for(const n of ['user.name','user[x]','username'])assert.deepEqual(F(two(n,'^a',9),two(n,'^b',5)).filter(f=>f.class==='breaking').length,2,n);
  const fi=(m,d)=>O({filter:{...it,minimum:m,multipleOf:5},'filter[x]':{...st,description:d}});
  assert.ok(F(fi(1,'A.'),fi(3,'B.')).some(f=>/`t\.filter`/.test(f.message)));
  for(const k of ['minProperties','maxProperties'])for(const v of ['1',-1.5,null,true]){const f=F(O({a:{...st,description:'A.'}}),O({a:{...st,description:'B.'}},{[k]:v}));
  assert.ok(f.some(x=>x.message.includes(k)),k+' '+v+' '+JSON.stringify(f))}
  for(const x of [{required:'a'},{additionalProperties:5},{additionalProperties:'x'},{required:[1]},{patternProperties:5},{propertyNames:3}])if(!F(O({a:{...st,description:'A.'}}),O({a:{...st,description:'B.'}},x)).some(f=>f.rule!=='diff/description'))assert.fail('silent: '+JSON.stringify(x));
});

test('a limit the patternProperties at the root held already is no break when the field says it too', () => {
  const st = { type: 'string' };
  const root=(s)=>({toolmenu:1,server:{},capturedAt:'',totalTokens:1,tools:[{name:'t',description:'T.',tokens:1,inputSchema:{type:'object',...s}}]});
  const broke=(a,b)=>diffMenus(root(a),root(b)).findings.filter(f=>f.class==='breaking').map(f=>f.message);
  const five={patternProperties:{'^a':{...st,maxLength:5}}};
  const p=(x)=>({properties:{ab:{...st,...x}}});
  assert.deepEqual(broke({...p({}),...five},{...p({maxLength:5}),...five}),[]);
  assert.deepEqual(broke({...p({}),...five},p({maxLength:5})),[]);
  assert.equal(broke({...p({}),...five},{...p({maxLength:3}),...five}).length,1);
  assert.equal(broke(p({}),{...p({maxLength:5}),...five}).length,1);
  const names={propertyNames:{pattern:'^z'}};
  assert.deepEqual(broke({...p({pattern:'^a'}),...names},{...p({pattern:'^b'}),...names}),[]);
});

test('an open object with empty lists, a type no option fits, and a format spelled out as a pattern', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const an=(...o)=>({anyOf:o});
  const A=(n)=>({type:'object',properties:{a:{...st,maxLength:n}},required:['a']});
  for(const [n,free] of [['properties',{type:'object',properties:{}}],['required',{type:'object',required:[]}],['both',{type:'object',properties:{},required:[],additionalProperties:true}]])go('1 '+n,'review soft',an(free,A(9)),an(free,A(5)));
  go('1 closed','BREAK',an({type:'object',properties:{},additionalProperties:false},A(9)),an({type:'object',properties:{},additionalProperties:false},A(5)));
  const odd={...st,pattern:'^(?=x)\\p{L}+$'};
  const O=(p,x={})=>({type:'object',properties:{...p,...x},required:Object.keys(p)});
  const two=(x)=>an(O({a:odd},x),O({b:odd}));
  go('2 nothing left','BREAK',two({c:{...st,maxLength:3}}),{type:'string',...two({c:st})});
  go('2 back','soft review',{type:'string',...two({c:st})},two({c:st}));
  go('2 some left','BREAK',an(st,it),{type:'string',...an(st,it)});
  const iso='^\\d{4}-\\d{2}-\\d{2}$';
  const f=(format,x={})=>({...st,format,...x});
  go('3 date','review soft',f('date'),{...st,pattern:iso});
  go('3 kept','review',f('date'),f('date',{pattern:iso}));
  go('3 other','BREAK',f('date'),{...st,pattern:'^\\d{8}$'});
  go('3 unknown','review soft',f('ulid'),{...st,pattern:'^[0-9A-Z]{26}$'});
  go('3 email','review soft',f('email'),{...st,pattern:'^[^@]+@[^@]+\\.[a-z]+$'});
  go('3 none','BREAK',st,{...st,pattern:iso});
});

test('a oneOf whose one option takes anything, and an untyped option beside a list', () => {
  const st={type:'string'},it={type:'integer'},nu={type:'number'};const ref=n=>({$ref:'#/$defs/'+n});const cl={additionalProperties:false};
  const menu = (x, d, extra) => menuOf([{ name: 't', inputSchema: { type: 'object', properties: { x, ...(extra ? { extra: {} } : {}) }, ...(d ? { $defs: d } : {}) } }]);
  const go = (name, want, a, b, d, d2) => {
    const findings = diffMenus(menu(a, d), menu(b, d2 ?? d, true)).findings.filter((f) => f.rule !== 'diff/param-added' && !lastResort(f));
    const got = findings.some((f) => f.class === 'breaking') ? 'BREAK' : findings.some((f) => f.rule === 'diff/schema-other') ? 'review' : findings.length ? 'soft' : 'silent';
    assert.ok(want.includes(got), `${name}: ${got}, not ${want}: ${findings.map((f) => f.message).join(' | ')}`);
  };
  const an=(...o)=>({anyOf:o});
  const li=(x)=>({type:'array',items:st,...x});
  go('2 one option','soft',st,{oneOf:[true]});
  go('2 one of two','soft',an(st,{...it,minimum:1}),{oneOf:[{description:'anything'}]});
  go('2 two','BREAK',{},{oneOf:[{},st]});
  go('3 untyped beside','silent soft review',an(li({}),{minLength:3}),an(li({minItems:1}),{minLength:3}));
  go('3 same limit','silent soft review',an(li({maxItems:9}),{type:'array',maxItems:9}),an(li({maxItems:5}),{type:'array',maxItems:9}));
  go('3 it limits lists','BREAK',an(li({}),{minItems:3}),an(li({minItems:1}),{minItems:3}));
  go('3 other items','BREAK',an(li({}),{type:'array',items:it}),an(li({minItems:1}),{type:'array',items:it,minItems:1}));
});

test('a whole result gets the verdict it would get as a field', () => {
  // Of ordinary shapes: the wild ones include schemas that take nothing, where any verdict is a guess.
  const menu = (outputSchema) => menuOf([{ name: 't', description: 'Does t.', inputSchema: { type: 'object' }, outputSchema }]);
  const verdict = (a, b) => {
    const d = diffMenus(menu(a), menu(b));
    return `${d.findings.some((f) => f.class === 'breaking')} ${d.suggestedBump}`;
  };
  const counts = { breaking: 0, objects: 0 };
  const apart = [];
  for (let seed = 1; seed <= 700; seed++) {
    const { before, after } = trial(seed, 1, { results: true });
    const [a, b] = [before.properties.p, after.properties.p];
    if (!a || !b || JSON.stringify(a) === JSON.stringify(b)) continue;
    const root = verdict({ ...a, $defs: before.$defs }, { ...b, $defs: after.$defs });
    const field = verdict(...[[a, before], [b, after]].map(([p, { $defs }]) => ({ type: 'object', properties: { p }, required: ['p'], $defs })));
    if (root !== field) apart.push(`seed ${seed}: ${root}, as a field ${field}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
    if (root.startsWith('true')) counts.breaking++;
    if (a.type === 'object' && b.type === 'object') counts.objects++;
  }
  assert.deepEqual(apart, []);
  assert.ok(counts.breaking > 50 && counts.objects > 50, JSON.stringify(counts));
});
