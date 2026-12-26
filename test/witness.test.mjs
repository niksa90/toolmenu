// Values tried against both versions of a schema: every one is taken by the old schema, says Ajv.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { hints, lostValue, witnesses } from '../dist/witness.js';

const ajv = new Ajv2020({ strict: false, validateFormats: false, ownProperties: true });

test('witnesses: values of each kind the schema has room for, all of them valid', () => {
  for (const [schema, least] of [
    [{ type: 'string', minLength: 3, maxLength: 5 }, 3], [{ type: 'integer', minimum: 10, multipleOf: 5 }, 1], [{ enum: ['a', 1, null] }, 3], [{ type: ['boolean', 'null'] }, 3],
    [{ type: 'array', items: { type: 'integer' }, minItems: 2, uniqueItems: true }, 1], [{ type: 'array', prefixItems: [{ type: 'string' }, { type: 'integer' }], items: false }, 3],
    [{ type: 'object', properties: { a: { type: 'string' }, b: { type: 'integer' } }, required: ['a'], additionalProperties: false }, 5],
    [{ type: 'object', properties: { id: { type: 'string' }, n: {} }, anyOf: [{ required: ['id'] }, { required: ['n'] }] }, 3],
    [{ oneOf: [{ type: 'string', maxLength: 2 }, { type: 'string', minLength: 2 }] }, 2], [{ allOf: [{ type: 'string' }, { minLength: 2 }] }, 1],
  ]) {
    const found = witnesses(schema, hints(schema));
    const check = ajv.compile(schema);
    for (const v of found) assert.ok(check(v), `${JSON.stringify(v)} against ${JSON.stringify(schema)}`);
    assert.ok(found.length >= least, `${found.length} for ${JSON.stringify(schema)}`);
  }
});

test('lostValue: a value that passed and now fails, or nothing where none does', () => {
  const lost = (a, b) => lostValue(a, b)?.value;
  assert.equal(lost({ type: 'integer', maximum: 9 }, { type: 'integer', maximum: 8 }), 9);
  assert.equal(lost({ type: 'string' }, { type: 'string', maxLength: 40 })?.length, 41);
  assert.deepEqual(lost({ type: 'object', properties: { a: { type: 'integer' } }, required: ['a'] }, { type: 'object', properties: { a: { type: 'integer', minimum: 0 } }, required: ['a'] }), { a: -1 });
  assert.equal(lost({ type: 'integer' }, { type: 'number' }), undefined);
  // A format is for the validator to say.
  assert.equal(lost({ type: 'string' }, { type: 'string', format: 'uuid' }), undefined);
});
