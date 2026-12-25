/*
 * Concrete values a schema takes, built from what it and its next version say: their
 * listed values, and values on and beside each limit. A value the old schema takes and the
 * new one refuses is proof of a breaking change, whatever the comparison made of the rest.
 */
import { passes, type Open } from './accepts.js';
import { DATA_KEYWORDS, requiredNames } from './schema-spelling.js';
import type { JsonSchema } from './types.js';

const MAX_SCALARS = 120;
const MAX_VALUES = 60;
const MAX_TEXT = 300;
const MAX_ITEMS = 20;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Values to try, from every limit and listed value in these schemas. */
export function hints(...schemas: unknown[]): unknown[] {
  const listed = new Map<string, unknown>();
  const sizes = new Set([0, 1, 2]);
  const numbers = new Set([0, 1, -1, 2, 0.5]);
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
      else if (typeof v === 'number' && /^(minimum|maximum|exclusiveMinimum|exclusiveMaximum|multipleOf)$/.test(k)) for (const d of [-1, -0.5, 0, 0.5, 1]) numbers.add(v + d);
      else if (!DATA_KEYWORDS.has(k)) walk(v);
    }
  };
  schemas.forEach(walk);
  const texts = [...sizes].filter((n) => Number.isInteger(n) && n >= 0 && n <= MAX_TEXT).map((n) => 'a'.repeat(n));
  const all = [null, true, false, ...listed.values(), ...[...numbers].filter((n) => Math.abs(n) <= Number.MAX_SAFE_INTEGER), ...texts, '1', 'x y', '2025-01-01'];
  return [...new Map(all.map((v) => [JSON.stringify(v), v])).values()].slice(0, MAX_SCALARS * 2);
}

/** Values the schema certainly takes, of each kind it has room for. */
export function witnesses(schema: unknown, pool: unknown[], open?: Open, depth = 0): unknown[] {
  const as = (v: unknown) => (isObject(v) ? v : {}) as JsonSchema & Record<string, unknown>;
  const opened = (n: JsonSchema & Record<string, unknown>) => (typeof n.$ref === 'string' ? { ...as(open?.(n.$ref)), ...n } : n);
  const s = opened(as(schema));
  const tried: unknown[] = [...pool];
  if (depth < 4) {
    // The node, and each option of its unions and part of its allOf, say what fields and items there are.
    const nodes = [s, ...[s.anyOf, s.oneOf, s.allOf].flatMap((l) => (Array.isArray(l) ? l.filter(isObject).map((n) => opened(as(n))) : []))];
    for (const n of nodes) {
      if (n !== s && (n.anyOf || n.oneOf || n.allOf)) tried.push(...witnesses(n, pool, open, depth + 1));
      tried.push(...objects(n, s, pool, open, depth), ...arrays(n, pool, open, depth));
    }
  }
  const out: unknown[] = [];
  for (const v of tried) {
    if (passes(v, s, open) === true) out.push(v);
    if (out.length >= MAX_VALUES) break;
  }
  return out;
}

/** Objects with the required fields, with all of them, and with each field's other values one at a time. */
function objects(n: JsonSchema, node: JsonSchema, pool: unknown[], open: Open | undefined, depth: number): unknown[] {
  const properties = { ...(isObject(node.properties) ? node.properties : {}), ...(isObject(n.properties) ? n.properties : {}) } as Record<string, unknown>;
  const required = new Set([...requiredNames(node), ...requiredNames(n)]);
  const names = Object.keys(properties);
  if (!names.length && !required.size) return [{}];
  const values = new Map([...new Set([...names, ...required])].slice(0, 30).map((p) => [p, witnesses(Object.hasOwn(properties, p) ? properties[p] : {}, pool, open, depth + 1)]));
  const of = (list: Iterable<string>) => Object.fromEntries([...list].flatMap((p) => (values.get(p)?.length ? [[p, values.get(p)![0]]] : [])));
  const [least, most] = [of(required), of(values.keys())];
  return [least, most, ...[...values].flatMap(([p, vs]) => vs.slice(0, 12).map((v) => ({ ...least, [p]: v })))];
}

function arrays(n: JsonSchema, pool: unknown[], open: Open | undefined, depth: number): unknown[] {
  const places = Array.isArray(n.prefixItems) ? (n.prefixItems as unknown[]) : [];
  if (!places.length && n.items === undefined && n.type !== 'array' && !(Array.isArray(n.type) && n.type.includes('array'))) return [];
  const first = places.map((p) => witnesses(p, pool, open, depth + 1));
  const rest = witnesses(isObject(n.items) ? n.items : {}, pool, open, depth + 1);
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
    ...first.flatMap((vs, i) => vs.slice(0, 12).map((v) => row(Math.max(first.length, least), (j) => (j === i ? v : at(j))))),
  ];
}

/** A value the old schema takes and the new one refuses: undefined when none of those tried is one. */
export function lostValue(before: JsonSchema, after: JsonSchema, open: [Open?, Open?] = [], pool = hints(before, after)): { value: unknown } | undefined {
  for (const value of witnesses(before, pool, open[0])) if (passes(value, after, open[1]) === false) return { value };
  return undefined;
}
