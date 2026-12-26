/*
 * Concrete values a schema takes, built from what it and its next version say: their
 * listed values, and values on and beside each limit. A value the old schema takes and the
 * new one refuses is proof of a breaking change, whatever the comparison made of the rest.
 */
import { passes, type Open } from './accepts.js';
import { stringFor } from './pattern.js';
import { DATA_KEYWORDS, requiredNames } from './schema-spelling.js';
import type { JsonSchema } from './types.js';

const MAX_SCALARS = 120;
const MAX_VALUES = 60;
const MAX_TEXT = 300;
/** Past MAX_TEXT, this many lengths near a limit: 5,000 characters is one that descriptions and bodies have. */
const LONG_TEXTS = 12;
const MAX_LONG = 100_000;
const MAX_ITEMS = 20;
/** The fields of an object that get values: every required one, or it has none at all. */
const MAX_FIELDS = 30;
const MAX_REQUIRED = 200;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Values to try, from every limit and listed value in these schemas. */
export function hints(...schemas: unknown[]): unknown[] {
  const listed = new Map<string, unknown>();
  const sizes = new Set([0, 1, 2]);
  const numbers = new Set([0, 1, -1, 2, 0.5]);
  const steps = new Set<number>();
  const add = (v: unknown) => {
    if (listed.size < MAX_SCALARS) listed.set(JSON.stringify(v), v);
  };
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!isObject(node)) return;
    for (const [k, v] of Object.entries(node)) {
      if (k === 'enum' && Array.isArray(v)) v.forEach(add);
      else if (k === 'const') add(v);
      else if (typeof v === 'number' && /^(min|max)(Length|Items|Properties)$/.test(k)) for (const d of [-1, 0, 1]) sizes.add(v + d);
      else if (typeof v === 'number' && /^(minimum|maximum|exclusiveMinimum|exclusiveMaximum|multipleOf)$/.test(k)) {
        for (const d of [-1, -0.5, 0, 0.5, 1]) numbers.add(v + d);
        if (k === 'multipleOf' && v > 0) steps.add(v);
      }
      else if (!DATA_KEYWORDS.has(k)) walk(v);
    }
  };
  schemas.forEach(walk);
  // On each step beside a limit, and one far down.
  for (const by of [...steps].slice(0, 4)) for (const n of [...numbers].slice(0, 40)) for (const x of [Math.floor(n / by) * by, Math.ceil(n / by) * by, -by, -20 * by]) numbers.add(Number(x.toPrecision(12)) + 0);
  const whole = [...sizes].filter((n) => Number.isInteger(n) && n >= 0);
  const long = whole.filter((n) => n > MAX_TEXT && n <= MAX_LONG).sort((a, b) => a - b);
  const texts = [...whole.filter((n) => n <= MAX_TEXT), ...long.slice(0, LONG_TEXTS)].map((n) => 'a'.repeat(n));
  const all = [null, true, false, ...listed.values(), ...[...numbers].filter((n) => Math.abs(n) <= Number.MAX_SAFE_INTEGER), ...texts, '1', 'x y', '2025-01-01'];
  return [...new Map(all.map((v) => [JSON.stringify(v), v])).values()].slice(0, MAX_SCALARS * 2);
}

/** The field names these schemas speak of. */
export function fieldNames(...schemas: unknown[]): string[] {
  const names = new Set<string>();
  const walk = (node: unknown) => {
    if (names.size > 60) return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (!isObject(node)) return;
    for (const [k, v] of Object.entries(node)) {
      if (k === 'properties' && isObject(v)) Object.keys(v).forEach((n) => names.add(n));
      if (!DATA_KEYWORDS.has(k)) walk(v);
    }
  };
  schemas.forEach(walk);
  return [...names];
}

/** How many values may still be tried, shared by the questions about one tool. */
export interface Budget {
  left: number;
}
export const budget = (): Budget => ({ left: 100_000 });

/** One search for values: what to try, what a $ref points to, and what was found for a schema at a depth. */
interface Search {
  pool: unknown[];
  open: Open | undefined;
  budget: Budget;
  found: Map<unknown, unknown[]>[];
  /** Names an open object may carry without describing them. */
  names: string[];
}

/** Values the schema certainly takes, of each kind it has room for. */
export function witnesses(schema: unknown, pool: unknown[], open?: Open, spend = budget(), names: string[] = []): unknown[] {
  return search(schema, { pool, open, budget: spend, found: [], names }, 0);
}

/** A recursive definition is met again in every field and option: looked into once per depth. */
function search(schema: unknown, q: Search, depth: number): unknown[] {
  const seen = (q.found[depth] ??= new Map());
  // By name for a bare $ref, which each place writes for itself.
  const key = isObject(schema) && typeof schema.$ref === 'string' && Object.keys(schema).length === 1 ? schema.$ref : schema;
  const known = seen.get(key);
  if (known) return known;
  const out = look(schema, q, depth);
  seen.set(key, out);
  return out;
}

function look(schema: unknown, q: Search, depth: number): unknown[] {
  if (q.budget.left <= 0) return [];
  const { pool, open } = q;
  const as = (v: unknown) => (isObject(v) ? v : {}) as JsonSchema & Record<string, unknown>;
  const opened = (n: JsonSchema & Record<string, unknown>) => (typeof n.$ref === 'string' ? { ...as(open?.(n.$ref)), ...n } : n);
  const s = opened(as(schema));
  const tried: unknown[] = [...pool];
  // A text made for its pattern, or format (a uuid): a required one no other value fits would leave its object without any.
  if (typeof s.pattern === 'string' || typeof s.format === 'string') {
    const made = stringFor(s, 'a');
    if (made !== undefined) tried.push(made);
  }
  if (depth < 4) {
    // The node, and each option of its unions and part of its allOf, say what fields and items there are.
    // One $ref named twice says it once.
    const options = [s.anyOf, s.oneOf, s.allOf].flatMap((l) => (Array.isArray(l) ? l.filter(isObject) : []));
    const met = new Set<unknown>();
    const nodes = [s, ...options.filter((n) => typeof n.$ref !== 'string' || Object.keys(n).length > 1 || (!met.has(n.$ref) && met.add(n.$ref))).map((n) => opened(as(n)))];
    for (const n of nodes) {
      if (n !== s && (n.anyOf || n.oneOf || n.allOf)) tried.push(...search(n, q, depth + 1));
      tried.push(...objects(n, s, q, depth), ...arrays(n, q, depth));
    }
  }
  // Building them costs too.
  q.budget.left -= Math.ceil(tried.length / 4);
  const out: unknown[] = [];
  for (const v of tried) {
    if (q.budget.left-- <= 0) break;
    if (passes(v, s, open, q.budget) === true) out.push(v);
    if (out.length >= MAX_VALUES) break;
  }
  return out;
}

/** Objects with the required fields, with all of them, and with each field's other values one at a time. */
function objects(n: JsonSchema, node: JsonSchema, q: Search, depth: number): unknown[] {
  const properties = { ...(isObject(node.properties) ? node.properties : {}), ...(isObject(n.properties) ? n.properties : {}) } as Record<string, unknown>;
  const required = new Set([...requiredNames(node), ...requiredNames(n)]);
  const names = Object.keys(properties);
  // What a name nobody listed may hold: a map's values.
  const extra = isObject(n.additionalProperties) ? search(n.additionalProperties, q, depth + 1).slice(0, 12) : [];
  // And under a name made for a pattern.
  const patterned = Object.entries(isObject(n.patternProperties) ? n.patternProperties : {}).slice(0, 8).flatMap(([pattern, v]) => {
    const key = stringFor({ type: 'string', pattern }, 'x1');
    return key === undefined || Object.hasOwn(properties, key) ? [] : search(v, q, depth + 1).slice(0, 12).map((x) => ({ [key]: x }));
  });
  const unnamed = n.additionalProperties === undefined ? q.names.filter((p) => !Object.hasOwn(properties, p)).flatMap((p) => [0, 'a', null].map((v) => ({ [p]: v }))) : [];
  if (!names.length && !required.size) return [{}, ...unnamed, ...extra.map((v) => ({ key: v })), ...patterned];
  const values = new Map([...new Set([...required, ...names])].slice(0, Math.max(MAX_FIELDS, Math.min(required.size, MAX_REQUIRED))).map((p) => [p, search(Object.hasOwn(properties, p) ? properties[p] : {}, q, depth + 1)]));
  const of = (list: Iterable<string>) => Object.fromEntries([...list].flatMap((p) => (values.get(p)?.length ? [[p, values.get(p)![0]]] : [])));
  const [least, most] = [of(required), of(values.keys())];
  return [least, most, ...[...unnamed, ...patterned].map((v) => ({ ...least, ...v })), ...[...values].flatMap(([p, vs]) => vs.slice(0, 16).map((v) => ({ ...least, [p]: v }))), ...(Object.hasOwn(properties, 'key') ? [] : extra.map((v) => ({ ...least, key: v })))];
}

function arrays(n: JsonSchema, q: Search, depth: number): unknown[] {
  const places = Array.isArray(n.prefixItems) ? (n.prefixItems as unknown[]) : [];
  if (!places.length && n.items === undefined && n.type !== 'array' && !(Array.isArray(n.type) && n.type.includes('array'))) return [];
  const first = places.map((p) => search(p, q, depth + 1));
  const rest = search(isObject(n.items) ? n.items : {}, q, depth + 1);
  const least = typeof n.minItems === 'number' ? n.minItems : 0;
  const most = typeof n.maxItems === 'number' ? n.maxItems : Infinity;
  // A minItems of a billion is a list nobody builds.
  if (Math.max(least, places.length) > MAX_ITEMS) return [];
  const at = (i: number, pick = i) => (first[i] ?? rest)[pick % Math.max(1, (first[i] ?? rest).length)];
  const lengths = [...new Set([0, 1, 2, places.length, least, most, most + 1])].filter((x) => Number.isInteger(x) && x >= 0 && x <= MAX_ITEMS);
  const row = (length: number, pick: (i: number) => unknown) => Array.from({ length }, (_, i) => pick(i));
  return [
    ...lengths.flatMap((l) => [row(l, (i) => at(i)), row(l, (i) => at(i, 0))]),
    ...rest.slice(0, 12).map((v) => row(Math.max(1, least), (i) => (i === 0 && !first.length ? v : at(i)))),
    ...first.flatMap((vs, i) => vs.slice(0, 16).map((v) => row(Math.max(first.length, least), (j) => (j === i ? v : at(j))))),
  ];
}

/** A value the old schema takes and the new one refuses: undefined when none of those tried is one. */
export function lostValue(before: JsonSchema, after: JsonSchema, open: [Open?, Open?] = [], spend = budget(), pool = hints(before, after)): { value: unknown } | undefined {
  for (const value of witnesses(before, pool, open[0], spend)) if (passes(value, after, open[1], spend) === false) return { value };
  return undefined;
}
