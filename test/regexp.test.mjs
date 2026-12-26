// A schema's pattern: how long what it lets through is, and a match that can't run away. And whether a schema takes a value.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { passes } from '../dist/accepts.js';
import { letsAllThrough, matches, patternLengths } from '../dist/regexp.js';

test('patternLengths: the fewest and most characters, or undefined when it can\'t be read off', () => {
  const any = Infinity;
  for (const [pattern, min, max] of [
    ['^[0-9a-f]{24}$', 24, 24], ['^\\d{3}-\\d{4}$', 8, 8], ['abc', 3, any], ['^abc', 3, any], ['^a|b$', 1, any], ['^a?$|^bb$', 0, 2],
    ['^(?:a|bcd)+$', 1, any], ['^[\\]a]x$', 2, 2], ['^\\u0041.$', 2, 2], ['^a{2,}?$', 2, any], ['^$', 0, 0], ['^\\p{L}$'], ['^(?=a)b$'], ['^(a)\\1$'], ['a^b'], ['('],
  ]) assert.deepEqual(patternLengths(pattern), min === undefined ? undefined : { min, max }, pattern);
});

test('matches: true, false, and undefined for a pattern JavaScript refuses or one that runs away', () => {
  assert.equal(matches('^a$', 'a'), true);
  assert.equal(matches('^a$', 'b'), false);
  assert.equal(matches('(?i)a', 'a'), undefined);
  assert.equal(matches('^(a+)+$', `${'a'.repeat(60)}!`), undefined);
});

test('passes: the validator\'s answer wherever it gives one', () => {
  const ajv = new Ajv2020({ strict: false, validateFormats: false, ownProperties: true });
  const values = [null, true, 0, 1, 1.5, 7, '', 'a', 'abc', [], [1], ['a', 'a'], [1, 'a'], {}, { a: 1 }, { a: 'x', b: 2 }, { b: null }, { constructor: 1 }];
  const str = { type: 'string' };
  for (const schema of [
    {}, str, { type: ['integer', 'null'] }, { enum: [1, 'a', { a: 1 }] }, { const: [1] }, { minLength: 1, maxLength: 2 }, { pattern: '^a' }, { minimum: 1, exclusiveMaximum: 7 }, { multipleOf: 0.5 },
    { items: str }, { prefixItems: [{ type: 'integer' }], items: false }, { prefixItems: [{ type: 'integer' }], items: str }, { minItems: 1, uniqueItems: true },
    { required: ['a'] }, { required: ['constructor'] }, { properties: { a: str } }, { properties: { a: str }, additionalProperties: { type: 'integer' } }, { properties: { a: true }, additionalProperties: false }, { minProperties: 1, maxProperties: 1 },
    { anyOf: [str, { minimum: 2 }] }, { oneOf: [str, { minLength: 1 }] }, { allOf: [str, { minLength: 1 }] }, { not: str },
    { patternProperties: { '^a': str } }, { patternProperties: { '^a': str, 'a$': { minLength: 1 } }, additionalProperties: { type: 'null' } }, { properties: { a: {} }, patternProperties: { '^c': { type: 'integer' } }, additionalProperties: false },
  ]) {
    const check = ajv.compile(schema);
    for (const v of values) assert.equal(passes(v, schema), check(v), `${JSON.stringify(v)} against ${JSON.stringify(schema)}`);
  }
  // What it can't read, it doesn't guess.
  for (const schema of [{ format: 'uuid' }, { contains: {} }, { $ref: '#/$defs/a' }, { pattern: '(?i)a' }]) assert.equal(passes('a', schema), undefined);
  assert.equal(passes('a', { type: 'integer', format: 'uuid' }), false);
});

test('letsAllThrough: a pattern that turns nothing away, or only a line break', () => {
  for (const p of ['', '^', '$', '.*', '^.*', '.*$', '^[\\s\\S]*$', '^(.*)', 'a*', '^\\s*', '^[\\s\\S]{0,}$']) assert.equal(letsAllThrough(p), 'all', p);
  for (const p of ['^.*$', '.+', '^[\\s\\S]+$']) assert.equal(letsAllThrough(p), 'nearly', p);
  for (const p of ['^$', '^a*$', '^a', '^.{3}$', '^\\w*$']) assert.equal(letsAllThrough(p), undefined, p);
});
