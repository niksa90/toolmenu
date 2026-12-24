/*
 * Whether a schema's bounds let through what the old ones did: the number range,
 * lengths and counts, multipleOf, uniqueItems and pattern. Only what can be decided
 * from the two schemas is said; one pattern against another can't be.
 */
import type { JsonSchema } from './types.js';

export interface BoundChange {
  /** It turns away values the old schema took. */
  tighter: boolean;
  /** "maximum 100 → 50". */
  what: string;
  /** What stops working: "a number over 50". */
  lost: string;
}

/** [lower, upper, what is counted, the type it applies to] */
const COUNTS: [string, string, (n: number) => string, string][] = [
  ['minLength', 'maxLength', (n) => `${n} character${n === 1 ? '' : 's'}`, 'string'],
  ['minItems', 'maxItems', (n) => `${n} item${n === 1 ? '' : 's'}`, 'array'],
  ['minProperties', 'maxProperties', (n) => `${n} propert${n === 1 ? 'y' : 'ies'}`, 'object'],
];
const RANGE = ['minimum', 'exclusiveMinimum', 'maximum', 'exclusiveMaximum'];
export const BOUND_KEYS = [...COUNTS.flatMap(([a, b]) => [a, b]), ...RANGE, 'multipleOf', 'uniqueItems', 'pattern'];

const show = (v: unknown) => (v === undefined ? '(unset)' : JSON.stringify(v));
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** A schema whose bound keywords all hold what the keyword takes (draft-04's `exclusiveMinimum: true` doesn't). */
function readable(s: JsonSchema, key: string): boolean {
  const v = s[key];
  if (v === undefined) return true;
  if (key === 'uniqueItems') return typeof v === 'boolean';
  if (key === 'pattern') return typeof v === 'string';
  return num(v) !== undefined && (key !== 'multipleOf' || (v as number) > 0);
}

/** Does the schema take values of this type ("number" is an integer's too)? No type takes any. */
function takes(s: JsonSchema, type: string): boolean {
  if (s.type === undefined) return true;
  const types = Array.isArray(s.type) ? s.type : [s.type];
  return types.includes(type) || (type === 'number' && types.includes('integer'));
}

const typeOfKey = (key: string) => COUNTS.find(([a, b]) => a === key || b === key)?.[3] ?? (key === 'pattern' ? 'string' : key === 'uniqueItems' ? 'array' : 'number');

/** The bound keywords boundsChange can judge between these two schemas. */
export function bounds(before: JsonSchema, after: JsonSchema): Set<string> {
  const out = new Set<string>();
  const both = (key: string) => readable(before, key) && readable(after, key);
  const range = RANGE.every(both);
  for (const key of BOUND_KEYS) {
    if (!both(key) || (RANGE.includes(key) && !range)) continue;
    const type = typeOfKey(key);
    if (!takes(before, type) || !takes(after, type)) continue;
    if (key === 'pattern') {
      // Another pattern may take more or less. One added next to a format the schema had
      // already spells that format out (zod 4 on email, uuid).
      if (before.pattern !== undefined && after.pattern !== undefined && before.pattern !== after.pattern) continue;
      if (typeof before.format === 'string' && before.format === after.format) continue;
    }
    out.add(key);
  }
  // Dropping a format only loosens. One added or swapped can't be judged: many validators don't check them.
  if (typeof before.format === 'string' && after.format === undefined) out.add('format');
  return out;
}

/** The lower (`sign` 1) or upper (-1) end of the range: the bound that decides, and whether it's excluded. For integers, always the last value included. */
function end(s: JsonSchema, sign: 1 | -1, integer: boolean): { at: number; open: boolean } | undefined {
  const [closed, open] = sign === 1 ? [num(s.minimum), num(s.exclusiveMinimum)] : [num(s.maximum), num(s.exclusiveMaximum)];
  let e: { at: number; open: boolean } | undefined = closed === undefined ? undefined : { at: closed, open: false };
  if (open !== undefined && (!e || (open - e.at) * sign >= 0)) e = { at: open, open: true };
  if (!e || !integer) return e;
  const step = sign === 1 ? Math.ceil(e.at) : Math.floor(e.at);
  return { at: e.open && step === e.at ? step + sign : step, open: false };
}

/** Is `a` a multiple of `b`, within what floating point keeps (0.3 is one of 0.1)? */
function multiple(a: number, b: number): boolean {
  const q = a / b;
  return Math.abs(q - Math.round(q)) < 1e-9 * Math.max(1, Math.abs(q));
}

/** Does one known value pass the schema's bounds? A keyword it can't read, or a pattern that isn't a regular expression here, turns nothing away. */
export function valueBounds(value: unknown, s: JsonSchema): boolean {
  const size = typeof value === 'string' ? [...value].length : Array.isArray(value) ? value.length : value && typeof value === 'object' ? Object.keys(value).length : 0;
  const type = typeof value === 'string' ? 'string' : Array.isArray(value) ? 'array' : value && typeof value === 'object' ? 'object' : undefined;
  for (const [lo, hi, , t] of COUNTS) if (t === type && (size < (num(s[lo]) ?? 0) || size > (num(s[hi]) ?? Infinity))) return false;
  if (typeof value === 'number') {
    const [low, high] = [end(s, 1, false), end(s, -1, false)];
    if (low && (value < low.at || (low.open && value === low.at))) return false;
    if (high && (value > high.at || (high.open && value === high.at))) return false;
    if (readable(s, 'multipleOf') && s.multipleOf !== undefined && !multiple(value, s.multipleOf as number)) return false;
  }
  if (typeof value === 'string' && typeof s.pattern === 'string') {
    try {
      return new RegExp(s.pattern, 'u').test(value);
    } catch {
      return true;
    }
  }
  return true;
}

/** The fewest characters that get through: at least one when the pattern refuses an empty string, whatever minLength says. */
function leastLength(s: JsonSchema): number {
  const min = num(s.minLength) ?? 0;
  return min === 0 && typeof s.pattern === 'string' && !valueBounds('', { pattern: s.pattern }) ? 1 : min;
}

/** Every bound that changed what gets through, for values of these types. */
export function boundsChange(before: JsonSchema, after: JsonSchema, types: string[]): BoundChange[] {
  const out: BoundChange[] = [];
  const can = bounds(before, after);
  for (const [lo, hi, count, type] of COUNTS) {
    if (!types.includes(type)) continue;
    if (can.has(lo)) {
      const least = (s: JsonSchema) => (lo === 'minLength' ? leastLength(s) : (num(s[lo]) ?? 0));
      const [a, b] = [least(before), least(after)];
      if (a !== b && (num(before[lo]) ?? 0) !== (num(after[lo]) ?? 0)) out.push({ tighter: b > a, what: `${lo} ${show(before[lo])} → ${show(after[lo])}`, lost: `fewer than ${count(b)}` });
    }
    if (can.has(hi)) {
      const [a, b] = [num(before[hi]) ?? Infinity, num(after[hi]) ?? Infinity];
      if (a !== b) out.push({ tighter: b < a, what: `${hi} ${show(before[hi])} → ${show(after[hi])}`, lost: `more than ${count(b)}` });
    }
  }
  if (types.includes('number')) {
    // Whole numbers on the old side are all the old calls sent.
    const integer = before.type === 'integer';
    for (const sign of can.has('minimum') ? ([1, -1] as const) : []) {
      const [a, b] = [end(before, sign, integer), end(after, sign, integer)];
      if (a?.at === b?.at && a?.open === b?.open) continue;
      const tighter = !a ? true : !b ? false : a.at === b.at ? b.open : (b.at - a.at) * sign > 0;
      const keys = sign === 1 ? ['minimum', 'exclusiveMinimum'] : ['maximum', 'exclusiveMaximum'];
      const what = keys.filter((k) => before[k] !== after[k]).map((k) => `${k} ${show(before[k])} → ${show(after[k])}`).join(', ');
      out.push({ tighter, what, lost: b ? b.open ? `a number of ${b.at} or ${sign === 1 ? 'less' : 'more'}` : `a number ${sign === 1 ? 'under' : 'over'} ${b.at}` : '' });
    }
    if (can.has('multipleOf')) {
      const [a, b] = [num(before.multipleOf), num(after.multipleOf)];
      const same = a === b || (integer && [a, b].every((x) => x === undefined || x === 1));
      if (!same) {
        const ok = b === undefined || (a !== undefined && multiple(a, b)) || (integer && multiple(1, b));
        out.push({ tighter: !ok, what: `multipleOf ${show(before.multipleOf)} → ${show(after.multipleOf)}`, lost: `a number that isn't a multiple of ${b}` });
      }
    }
  }
  if (types.includes('array') && can.has('uniqueItems') && (before.uniqueItems === true) !== (after.uniqueItems === true)) {
    out.push({ tighter: after.uniqueItems === true, what: `uniqueItems ${show(before.uniqueItems)} → ${show(after.uniqueItems)}`, lost: 'the same item twice' });
  }
  if (types.includes('string') && can.has('pattern') && before.pattern !== after.pattern) {
    const p = String(after.pattern ?? before.pattern);
    const short = p.length > 60 ? `${p.slice(0, 57)}…` : p;
    out.push({ tighter: after.pattern !== undefined, what: `${after.pattern === undefined ? 'no longer has' : 'now has'} to match the pattern ${short}`, lost: "a value that doesn't match it" });
  }
  if (can.has('format') && before.format !== undefined) out.push({ tighter: false, what: `format ${show(before.format)} → (unset)`, lost: '' });
  return out;
}

/** Does this environment read the schema's pattern (or has it none)? */
function patternRuns(s: JsonSchema): boolean {
  if (typeof s.pattern !== 'string') return s.pattern === undefined;
  try {
    return !!new RegExp(s.pattern, 'u');
  } catch {
    return false;
  }
}

/**
 * One schema node with its limits written one way, taking the same values: a const as a
 * one-value enum, an integer's ends as the last value included, limits that say nothing
 * (minLength 0, uniqueItems false) left out, and an enum checked against its limits.
 */
export function settledBounds(node: JsonSchema): JsonSchema {
  if (!BOUND_KEYS.every((k) => readable(node, k))) return node;
  const out: JsonSchema = { ...node };
  if ('const' in out && out.enum === undefined) {
    out.enum = [out.const];
    delete out.const;
  }
  if (Array.isArray(out.enum) && !('const' in out) && patternRuns(out)) {
    const kept = out.enum.filter((v) => valueBounds(v, node));
    // An enum nothing in passes takes no value: left as written.
    if (!kept.length) return node;
    out.enum = kept;
    for (const k of BOUND_KEYS) delete out[k];
    return out;
  }
  for (const [lo] of COUNTS) if (out[lo] === 0) delete out[lo];
  if (out.minLength === 1 && leastLength({ pattern: out.pattern }) === 1) delete out.minLength;
  if (out.uniqueItems === false) delete out.uniqueItems;
  if (out.type === 'integer') {
    const [low, high] = [end(node, 1, true), end(node, -1, true)];
    for (const k of RANGE) delete out[k];
    if (low) out.minimum = low.at;
    if (high) out.maximum = high.at;
    if (out.multipleOf === 1) delete out.multipleOf;
  }
  return out;
}
