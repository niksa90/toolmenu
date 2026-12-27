import { requiredNames } from './schema-spelling.js';
import { resolveRefs } from './diff.js';
import { passes } from './accepts.js';
import { hints, witnesses } from './witness.js';
import { stringFor } from './pattern.js';
import { valueBounds } from './schema-bounds.js';
import type { JsonSchema } from './types.js';

/** A value for a schema, or why there's none. */
export type Synthesized = { ok: true; value: unknown } | { ok: false };

// Fixed dates, not "now": the same menu gives the same calls on every run.
const DATE_TIME = '2026-01-01T00:00:00Z';
const DATE = '2026-01-01';
const SEARCH_WORDS = /^(q|query|search|search_?query|text|keywords?|terms?|prompt|question)$/i;

/**
 * Does a value fit the schema's type, enum and const? Only the checks that catch a
 * default the server itself wouldn't accept (Microsoft Learn: `default: null` on a
 * `type: "string"`); patterns and formats are the server's business.
 */
export function fits(value: unknown, schema: JsonSchema | undefined): boolean {
  if (!schema || typeof schema !== 'object') return true;
  if ('const' in schema && JSON.stringify(schema.const) !== JSON.stringify(value)) return false;
  if (Array.isArray(schema.enum) && schema.enum.length && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) return false;
  const branches = (schema.anyOf ?? schema.oneOf) as JsonSchema[] | undefined;
  if (Array.isArray(branches) && branches.length && !branches.some((b) => fits(value, b))) return false;
  if (schema.type === undefined) return true;
  const types = Array.isArray(schema.type) ? schema.type : [schema.type];
  return types.some((t) => {
    switch (t) {
      case 'null':
        return value === null;
      case 'string':
        return typeof value === 'string';
      case 'boolean':
        return typeof value === 'boolean';
      case 'integer':
        return Number.isInteger(value);
      case 'number':
        return typeof value === 'number' && Number.isFinite(value);
      case 'array':
        {
        const { first, rest } = itemSchemas(schema);
        return Array.isArray(value) && value.every((v, i) => fits(v, i < first.length ? first[i] : rest));
      }
      case 'object':
        return !!value && typeof value === 'object' && !Array.isArray(value);
      default:
        return true;
    }
  });
}

/** The first number the schema's limits allow, trying its lower end first: 1 when nothing says otherwise. */
function numberFor(schema: JsonSchema): number | undefined {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  const [min, above, max, below, step] = [n(schema.minimum), n(schema.exclusiveMinimum), n(schema.maximum), n(schema.exclusiveMaximum), n(schema.multipleOf)];
  const whole = schema.type === 'integer' || (Array.isArray(schema.type) && !schema.type.includes('number'));
  const low = Math.max(min ?? -Infinity, above ?? -Infinity);
  const high = Math.min(max ?? Infinity, below ?? Infinity);
  const guesses = [min, above === undefined ? undefined : above + 1, Number.isFinite(low) ? undefined : 1, 0];
  if (whole) guesses.push(Math.ceil(low));
  if (step) guesses.push(Math.ceil(low / step) * step, (Math.floor(low / step) + 1) * step);
  // Nothing near the low end fits.
  guesses.push(max, below === undefined ? undefined : below - 1, step ? Math.floor(high / step) * step : undefined, (low + high) / 2);
  return guesses.find((g): g is number => g !== undefined && Number.isFinite(g) && (!whole || Number.isInteger(g)) && valueBounds(g, schema));
}

/** The schemas of an array's first items (prefixItems, or draft-07's list under items), and of the rest. */
function itemSchemas(schema: JsonSchema): { first: JsonSchema[]; rest: JsonSchema | undefined } {
  const prefix = Array.isArray(schema.prefixItems) ? (schema.prefixItems as JsonSchema[]) : Array.isArray(schema.items) ? (schema.items as unknown as JsonSchema[]) : [];
  return { first: prefix, rest: Array.isArray(schema.items) ? (schema.additionalItems as JsonSchema | undefined) : schema.items };
}

/** An array as long as the schema asks for (one item when it doesn't say), each item from `make`. Undefined when an item has no value. */
function arrayFor(schema: JsonSchema, make: (item: JsonSchema | undefined, index: number) => Synthesized): unknown[] | undefined {
  const { first, rest } = itemSchemas(schema);
  const least = typeof schema.minItems === 'number' ? schema.minItems : 0;
  // A server asking for a thousand items is asking for a real list.
  if (least > MAX_ITEMS || leastSize(schema) > MAX_VALUES) return undefined;
  const most = typeof schema.maxItems === 'number' ? schema.maxItems : Infinity;
  const out: unknown[] = [];
  for (let i = 0; i < Math.min(Math.max(least, first.length, 1), most); i++) {
    const v = make(first[i] ?? rest, i);
    if (!v.ok) return undefined;
    out.push(v.value);
  }
  if (schema.uniqueItems === true && new Set(out.map((v) => JSON.stringify(v))).size !== out.length) {
    // The values an enum lists are different ones.
    const listed = rest?.enum;
    return first.length === 0 && listed && listed.length >= out.length ? listed.slice(0, out.length) : undefined;
  }
  return out;
}
const MAX_ITEMS = 50;
/** Lists in lists multiply: 50 of 50 of 50 is a call nobody sends. */
const MAX_VALUES = 1000;

/** How many values the smallest value of this schema is made of. */
function leastSize(schema: JsonSchema | undefined): number {
  if (!schema || typeof schema !== 'object') return 1;
  const sum = (list: number[]) => list.reduce((n, x) => n + x, 0);
  const properties = schema.properties ?? {};
  const own = Array.isArray(schema.required) ? sum(schema.required.map((p) => leastSize(Object.hasOwn(properties, p) ? properties[p] : undefined))) : 0;
  const branches = (schema.anyOf ?? schema.oneOf) as JsonSchema[] | undefined;
  const inner = Array.isArray(branches) ? Math.max(0, ...branches.map(leastSize)) : 0;
  const { first, rest } = itemSchemas(schema);
  const least = typeof schema.minItems === 'number' ? schema.minItems : 0;
  const items = first.length || least || schema.items ? sum(first.map(leastSize)) + Math.max(least - first.length, first.length ? 0 : 1) * leastSize(rest) : 0;
  return Math.max(1, own + inner + items);
}

const FORMATTED: Record<string, string> = { 'date-time': DATE_TIME, date: DATE, uri: 'https://example.com', url: 'https://example.com', email: 'user@example.com' };

/**
 * A value the schema itself vouches for: `const`, a `default` or `examples` value
 * that fits the type, `enum`, then by type and format. Never a guess at an ID or
 * anything with a `pattern`, and never an empty list for a list it has to fill: a
 * tool that needs one is skipped, not called with junk.
 */
export function synthesize(schema: JsonSchema | undefined, name = ''): Synthesized {
  if (!schema || typeof schema !== 'object') return { ok: false };
  if ('const' in schema) return { ok: true, value: schema.const };
  if ('default' in schema && fits(schema.default, schema)) return { ok: true, value: schema.default };
  const example = Array.isArray(schema.examples) ? schema.examples.find((e) => fits(e, schema)) : undefined;
  if (example !== undefined) return { ok: true, value: example };
  if (Array.isArray(schema.enum) && schema.enum.length) {
    const i = schema.enum.findIndex((v) => passes(v, schema) !== false);
    return i < 0 ? { ok: false } : { ok: true, value: schema.enum[i] };
  }
  const branches = (schema.anyOf ?? schema.oneOf) as JsonSchema[] | undefined;
  const type = Array.isArray(schema.type) ? schema.type.find((t) => t !== 'null') : schema.type;
  if (!type && Array.isArray(branches)) {
    for (const b of branches) {
      const v = synthesize(b, name);
      // A oneOf refuses a value that two of its options take.
      if (v.ok && passes(v.value, schema) !== false) return v;
    }
    return { ok: false };
  }
  switch (type) {
    case 'boolean':
      return { ok: true, value: false };
    case 'integer':
    case 'number': {
      const value = numberFor(schema);
      return value === undefined ? { ok: false } : { ok: true, value };
    }
    case 'string': {
      if (typeof schema.pattern === 'string') return { ok: false };
      const format = typeof schema.format === 'string' ? schema.format : '';
      const known = Object.hasOwn(FORMATTED, format) ? FORMATTED[format] : undefined;
      // The first that keeps to the schema's lengths.
      const value = (known ? [known, ...(/^ur[il]$/.test(format) ? [`${known}/`.padEnd(Math.min(Number(schema.minLength) || 0, 1_000), 'toolmenu-test')] : [])] : SEARCH_WORDS.test(name) ? ['test', 'testing', 'test search', 'a', 'test'.padEnd(Math.min(Number(schema.minLength) || 0, 1_000), ' test')] : []).find((v) => passes(v, schema) !== false);
      return value === undefined ? { ok: false } : { ok: true, value };
    }
    case 'array': {
      // A required list is there to be filled: `{"urls": []}` is refused by the
      // server (Exa's web_fetch_exa), or does nothing. No item, no call.
      const value = arrayFor(schema, (item) => synthesize(item, name));
      return value ? { ok: true, value } : { ok: false };
    }
    case 'object': {
      const args = fillRequired(schema);
      // One of two fields asked for beside the properties: an empty object isn't it.
      return args.ok && passes(args.args, schema) !== false ? { ok: true, value: args.args } : { ok: false };
    }
    default:
      return { ok: false };
  }
}

/** Made-up values are marked as toolmenu's, so they're easy to find in a server's logs. */
export const INVENTED = 'toolmenu-test';

/**
 * A value of the right type where the schema itself vouches for none, for
 * `session --auto --call-everything`: the schema's own value first (synthesize),
 * then a made-up one ("toolmenu-test", 1, a one-item list, an object of invented
 * required fields). A string follows the schema's format, pattern and lengths, so the
 * call gets past validation to the tool; one it can't build is the made-up string anyway:
 * the tool's answer to a value it refuses is part of what's checked.
 */
export function invent(schema: JsonSchema | undefined, name = '', depth = 0): unknown {
  const own = synthesize(schema, name);
  if (own.ok) return own.value;
  const first = inventFirst(schema, name, depth);
  const union = (schema?.anyOf ?? schema?.oneOf) as unknown;
  const branches = Array.isArray(union) ? union : [];
  if (!schema || depth > 8 || passes(first, schema) !== false) return first;
  // The schema turns it away: another option's value, with what the node says beside it, or any it takes.
  const { anyOf: _a, oneOf: _o, ...beside } = schema;
  const others = branches.filter((b) => b && typeof b === 'object' && b.type !== 'null').map((b: JsonSchema) =>
    invent({ ...beside, ...b, ...(schema.properties || b.properties ? { properties: { ...schema.properties, ...b.properties } } : {}), required: [...new Set([...requiredNames(schema), ...requiredNames(b)])] }, name, depth + 1),
  );
  const tried = [...others, INVENTED, 1].map((v) => [v, passes(v, schema)] as const);
  // Then one nothing says no to: a format can't be told.
  return tried.find(([, yes]) => yes === true)?.[0] ?? witnesses(schema, [INVENTED, ...hints(schema)])[0] ?? tried.find(([, yes]) => yes === undefined)?.[0] ?? first;
}

function inventFirst(schema: JsonSchema | undefined, name: string, depth: number): unknown {
  if (!schema || typeof schema !== 'object' || depth > 8) return INVENTED;
  const branches = (schema.anyOf ?? schema.oneOf) as JsonSchema[] | undefined;
  const type = Array.isArray(schema.type) ? schema.type.find((t) => t !== 'null') : schema.type;
  if (!type && Array.isArray(branches) && branches.length) return invent(branches.find((b) => b && typeof b === 'object' && b.type !== 'null') ?? branches[0], name, depth + 1);
  switch (type) {
    case 'boolean':
      return false;
    case 'integer':
    case 'number':
      return numberFor(schema) ?? 1;
    case 'array': {
      // Told apart where they have to be: "toolmenu-test", "toolmenu-test-2".
      const used = new Set<string>();
      const distinct = (v: unknown, item: JsonSchema | undefined, i: number) => {
        const value = schema.uniqueItems === true && used.has(JSON.stringify(v)) ? (another(v, item ?? {}, i).find((x) => !used.has(JSON.stringify(x)) && passes(x, item ?? {}) !== false) ?? v) : v;
        used.add(JSON.stringify(value));
        return value;
      };
      return arrayFor(schema, (item, i) => ({ ok: true, value: distinct(invent(item, name, depth + 1), item, i) })) ?? [invent(itemSchemas(schema).rest, name, depth + 1)];
    }
    case 'object': {
      const out: Record<string, unknown> = {};
      for (const p of requiredNames(schema)) out[p] = invent(schema.properties?.[p], p, depth + 1);
      return out;
    }
    case 'null':
      return null;
    case 'string':
      return stringFor(schema, INVENTED) ?? INVENTED;
    default:
      return INVENTED;
  }
}

/** Other values like `v`, for a list that takes each one once: in the item's format, or a little further along. */
function another(v: unknown, item: JsonSchema, i: number): unknown[] {
  if (typeof v === 'number') {
    const step = typeof item.multipleOf === 'number' ? item.multipleOf : 1;
    return [v + i * step, v - i * step];
  }
  if (typeof v !== 'string') return witnesses(item, hints(item));
  if (typeof item.format === 'string') {
    if (item.format === 'uuid') return [`${v.slice(0, -2)}${(16 + i).toString(16)}`];
    if (item.format === 'date' || item.format === 'date-time') return [v.replace(/^(\d{4}-\d\d)-\d\d/, `$1-${String(2 + (i % 27)).padStart(2, '0')}`)];
    if (item.format === 'email') return [v.replace('@', `${i + 1}@`)];
    if (item.format === 'uri' || item.format === 'url') return [`${v.replace(/\/$/, '')}/${i + 1}`];
  }
  const tail = String(i + 1);
  // One more, or the last characters changed: in letters where a digit doesn't fit.
  return [`${v}-${tail}`, ...[tail, String.fromCharCode(97 + (i % 26))].flatMap((t) => [v.slice(0, -t.length) + t, t + v.slice(t.length)]), ...witnesses(item, hints(item))];
}

/**
 * A value the user gave (--value), made to fit the parameter: `5` is the number 5
 * for an integer and the string "5" for a string; JSON that doesn't fit the type
 * falls back to the text as typed.
 */
export function fitValue(given: { raw?: string; value: unknown }, schema: JsonSchema | undefined): unknown {
  if (fits(given.value, schema)) return given.value;
  if (given.raw !== undefined && fits(given.raw, schema)) return given.raw;
  // A single value for a list: --value urls=https://… means ["https://…"].
  if (schema?.type === 'array' && fits([given.value], schema)) return [given.value];
  return given.value;
}

/** Where a tool's argument came from: the user (--value) or the schema. */
export type ArgSource = 'value' | 'schema' | 'invented';

/**
 * Arguments for a tool's required parameters, or the ones it can't fill. `given`:
 * values the user supplied for this tool, by parameter name; they come first, and
 * one for an optional parameter is passed too.
 */
export function synthesizeArgs(
  schema: JsonSchema | undefined,
  given: Record<string, { raw?: string; value: unknown }> = {},
  options: { invent?: boolean } = {},
): Filled {
  // With $refs followed and allOf folded in: a parameter that is only a $ref to an enum
  // has values to give all the same (awslabs' date_range, Notion's IDs).
  return fillRequired(resolveRefs(schema), given, options);
}

type Filled = { ok: true; args: Record<string, unknown>; sources: Record<string, ArgSource> } | { ok: false; missing: string[] };

function fillRequired(schema: JsonSchema | undefined, given: Record<string, { raw?: string; value: unknown }> = {}, options: { invent?: boolean } = {}): Filled {
  const args: Record<string, unknown> = {};
  const sources: Record<string, ArgSource> = {};
  const missing: string[] = [];
  const required = requiredNames(schema);
  for (const param of required) {
    if (Object.hasOwn(given, param)) {
      args[param] = fitValue(given[param], schema?.properties?.[param]);
      sources[param] = 'value';
      continue;
    }
    const v = synthesize(schema?.properties?.[param], param);
    if (v.ok) {
      args[param] = v.value;
      sources[param] = 'schema';
    } else if (options.invent) {
      args[param] = invent(schema?.properties?.[param], param);
      sources[param] = 'invented';
    } else missing.push(param);
  }
  if (missing.length) return { ok: false, missing };
  for (const [param, g] of Object.entries(given)) {
    if (Object.hasOwn(args, param) || !schema?.properties || !Object.hasOwn(schema.properties, param)) continue;
    args[param] = fitValue(g, schema.properties[param]);
    sources[param] = 'value';
  }
  return { ok: true, args, sources };
}
