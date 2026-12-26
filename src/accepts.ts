/*
 * Does a schema take one known value? For values a schema lists (a const, an enum), which
 * diff can look up one by one instead of reasoning about types. True and false are
 * certain; undefined is a keyword this doesn't read, or a pattern it can't run.
 */
import { BOUND_KEYS, multipleUnsure, pastFormat, readable, valueBounds } from './schema-bounds.js';
import { matches } from './regexp.js';
import { limitsNothing } from './schema-spelling.js';
import { FORMATS } from './pattern.js';
import type { JsonSchema } from './types.js';

type Answer = boolean | undefined;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a: unknown, b: unknown): boolean => {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isObject(a) && isObject(b)) return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
  return a === b;
};
const all = (answers: Answer[]): Answer => (answers.includes(false) ? false : answers.includes(undefined) ? undefined : true);
const isType = (v: unknown, t: unknown): boolean =>
  t === 'null' ? v === null : t === 'array' ? Array.isArray(v) : t === 'object' ? isObject(v) : t === 'integer' ? Number.isInteger(v) : typeof v === t && v !== null;

/** Keywords that limit nothing, or that another one's check reads. */
const SILENT = new Set(['default', '$schema', '$id', '$defs', 'definitions', 'additionalItems']);

/** What a $ref points to, where the caller knows. */
export type Open = (ref: string) => JsonSchema | undefined;

/** $refs one question may follow. A value a real tool takes needs a few; definitions that only name each other never end. */
const MAX_FOLLOWED = 1_000;

interface Run {
  open: Open | undefined;
  followed: number;
  /** The definitions being read, with the value each is read for. */
  within: Map<string, unknown[]>;
}

/** Does the schema take this value? What it costs in $refs followed comes off `spend`, where one is given. */
export function passes(value: unknown, schema: unknown, open?: Open, spend?: { left: number }): Answer {
  const run: Run = { open, followed: 0, within: new Map() };
  const answer = read(value, schema, run, 0);
  if (spend) spend.left -= run.followed;
  return answer;
}

function follow(value: unknown, ref: string, run: Run, depth: number): Answer {
  const reading = run.within.get(ref) ?? [];
  // Back at the same definition with the same value: it says nothing new.
  if (reading.includes(value) || run.followed >= MAX_FOLLOWED) return undefined;
  run.followed++;
  const target = run.open?.(ref);
  if (!target) return undefined;
  run.within.set(ref, [...reading, value]);
  const answer = read(value, target, run, depth);
  run.within.set(ref, reading);
  return answer;
}

/** Each option's answer until they settle it, the ones that follow no $ref first. */
function until(options: unknown[], ask: (o: unknown) => Answer, settled: (answers: Answer[]) => boolean): Answer[] {
  const refs = (o: unknown) => isObject(o) && typeof o.$ref === 'string';
  const answers: Answer[] = [];
  for (const o of [...options.filter((x) => !refs(x)), ...options.filter(refs)]) {
    answers.push(ask(o));
    if (settled(answers)) break;
  }
  return answers;
}

function read(value: unknown, schema: unknown, run: Run, depth: number): Answer {
  if (typeof schema === 'boolean') return schema;
  if (!isObject(schema) || depth > 32) return undefined;
  const s = schema as JsonSchema & Record<string, unknown>;
  const go = (v: unknown, sub: unknown) => read(v, sub, run, depth + 1);
  const answers: Answer[] = [];
  for (const [k, x] of Object.entries(s)) {
    if (SILENT.has(k) || limitsNothing(k)) continue;
    if (k === 'type') answers.push((Array.isArray(x) ? x : [x]).some((t) => isType(value, t)));
    else if (k === 'enum') answers.push(Array.isArray(x) ? x.some((v) => same(v, value)) : undefined);
    else if (k === 'const') answers.push(same(x, value));
    else if (k === 'pattern') answers.push(typeof value !== 'string' ? true : typeof x === 'string' ? matches(x, value) : undefined);
    else if (k === 'multipleOf' && typeof value === 'number' && typeof x === 'number' && x > 0 && multipleUnsure(value, x)) answers.push(undefined);
    else if (BOUND_KEYS.includes(k)) answers.push(!readable(s, k) ? undefined : k === 'uniqueItems' ? unique(value, x) : valueBounds(value, { [k]: x }));
    // The one text known to have the format; no other is read.
    else if (k === 'format' && typeof x === 'string' && typeof value === 'string' && Object.hasOwn(FORMATS, x) && FORMATS[x] === value) continue;
    else if (k === 'format') answers.push(typeof value === 'string' || (typeof value === 'number' && pastFormat(value, x)) ? undefined : true);
    else if (k === 'allOf') answers.push(Array.isArray(x) ? all(until(x, (o) => go(value, o), (l) => l.at(-1) === false)) : undefined);
    else if (k === 'anyOf') answers.push(Array.isArray(x) ? any(until(x, (o) => go(value, o), (l) => l.at(-1) === true)) : undefined);
    else if (k === 'oneOf') answers.push(Array.isArray(x) ? exactlyOne(until(x, (o) => go(value, o), (l) => l.at(-1) === true && l.filter((a) => a === true).length > 1)) : undefined);
    else if (k === '$ref') {
      // Steps through definitions count for more: one that only points to itself has no end.
      answers.push(typeof x === 'string' ? follow(value, x, run, depth + 8) : undefined);
    } else if (k === 'not') {
      const a = go(value, x);
      answers.push(a === undefined ? undefined : !a);
    } else if (k === 'if') {
      const a = go(value, x);
      const [then, or] = [s.then, s.else].map((r) => (r === undefined ? true : go(value, r)));
      answers.push(a === undefined ? (then === or ? then : undefined) : a ? then : or);
    } else if (k === 'then' || k === 'else') {
      // Read with the `if`; without one they say nothing.
      continue;
    } else if (k === 'dependentRequired') {
      if (!isObject(value)) continue;
      answers.push(!isObject(x) ? undefined : Object.entries(x).every(([n, needs]) => !Object.hasOwn(value, n) || !Array.isArray(needs) || needs.every((m) => Object.hasOwn(value, m as string))));
    } else if (k === 'required') {
      // Draft-03's `required: true` names nothing.
      if (Array.isArray(x)) answers.push(!isObject(value) || x.every((n) => Object.hasOwn(value, n as string)));
    }
    else if (k === 'properties') {
      if (isObject(value) && isObject(x)) answers.push(all(Object.keys(x).filter((n) => Object.hasOwn(value, n)).map((n) => go(value[n], x[n]))));
    } else if (k === 'additionalProperties') {
      if (!isObject(value)) continue;
      const extra = Object.keys(value).filter((n) => !Object.hasOwn((s.properties ?? {}) as object, n));
      const patterns = isObject(s.patternProperties) ? Object.keys(s.patternProperties) : [];
      answers.push(all(extra.map((n) => {
        const named = any(patterns.map((p) => matches(p, n)));
        return named === true ? true : named === undefined ? (go(value[n], x) === true ? true : undefined) : go(value[n], x);
      })));
    } else if (k === 'patternProperties') {
      if (!isObject(value)) continue;
      if (!isObject(x)) answers.push(undefined);
      else answers.push(all(Object.keys(x).flatMap((p) => Object.keys(value).map((n) => {
        const named = matches(p, n);
        return named === false ? true : named ? go(value[n], x[p]) : undefined;
      }))));
    } else if (k === 'items' || k === 'prefixItems') {
      if (!Array.isArray(value)) continue;
      if (k === 'prefixItems' && !Array.isArray(x)) {
        answers.push(undefined);
        continue;
      }
      const first: unknown[] = Array.isArray(x) ? x : Array.isArray(s.prefixItems) ? s.prefixItems : [];
      if (k === 'prefixItems' || Array.isArray(x)) answers.push(all(first.slice(0, value.length).map((o, i) => go(value[i], o))));
      const rest = Array.isArray(x) ? s.additionalItems : k === 'items' ? x : undefined;
      if (rest !== undefined) answers.push(all(value.slice(first.length).map((v) => go(v, rest))));
    } else answers.push(undefined);
    if (answers.at(-1) === false) return false;
  }
  return all(answers);
}

const any = (answers: Answer[]): Answer => (answers.includes(true) ? true : answers.includes(undefined) ? undefined : false);

function exactlyOne(answers: Answer[]): Answer {
  const yes = answers.filter((a) => a === true).length;
  return yes > 1 ? false : answers.includes(undefined) ? undefined : yes === 1;
}

const unique = (value: unknown, on: unknown): boolean => on !== true || !Array.isArray(value) || !value.some((v, i) => value.slice(0, i).some((w) => same(v, w)));
