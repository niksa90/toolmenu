/*
 * Whether a schema's bounds let through what the old ones did: the number range,
 * lengths and counts, multipleOf, uniqueItems and pattern. Only what can be decided
 * from the two schemas is said; one pattern against another can't be.
 */
import { anyOfLength, letsAllThrough, matches, patternLengths, type Lengths } from './regexp.js';
import { limitsNothing, requiredNames, takesNone } from './schema-spelling.js';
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
export function readable(s: JsonSchema, key: string): boolean {
  const v = s[key];
  if (v === undefined) return true;
  if (key === 'uniqueItems') return typeof v === 'boolean';
  if (key === 'pattern') return typeof v === 'string';
  return num(v) !== undefined && (key !== 'multipleOf' || (v as number) > 0);
}

/** Does the schema take values of this type ("number" is an integer's too)? No type takes any. */
function takes(s: JsonSchema, type: string): boolean {
  if (s.type === undefined) {
    const options = s.anyOf ?? s.oneOf;
    return !Array.isArray(options) || options.some((o) => !o || typeof o !== 'object' || takes(o as JsonSchema, type));
  }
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
    if (!both(key) || (RANGE.includes(key) && (!range || repeatsRange(before, after)))) continue;
    const type = typeOfKey(key);
    if (!takes(before, type) || !takes(after, type)) continue;
    if (key === 'pattern') {
      // Another pattern may take more or less. One added to a format the schema had, or in
      // its place, spells that format out (zod 4 on email, uuid), unless a value of the format doesn't match it.
      const [a, b] = [before, after].map((s) => typeof s.pattern === 'string' && letsAllThrough(s.pattern));
      if (before.pattern !== undefined && after.pattern !== undefined && before.pattern !== after.pattern && a !== 'all' && b !== 'all' && ![before, after].every((s) => anyOfLength(String(s.pattern)))) continue;
      // Tighter for sure only where an empty string got through and now doesn't.
      // A length, whatever says it: compared as one.
      const asLength = [before, after].every((s) => s.pattern === undefined || anyOfLength(String(s.pattern)));
      if (!asLength && b === 'nearly' && before.pattern === undefined && (limit(before, 'minLength') > 0 || matches(String(after.pattern), ''))) continue;
      if (before.pattern === undefined && typeof before.format === 'string' && !(Object.hasOwn(FORMAT_VALUES, before.format) && matches(String(after.pattern), FORMAT_VALUES[before.format]) === false)) continue;
    }
    if (key === 'multipleOf' && num(before[key]) !== undefined && num(after[key]) !== undefined && multipleUnsure(num(before[key])!, num(after[key])!)) continue;
    if ((key === 'minLength' || key === 'maxLength') && before[key] !== after[key]) {
      // Tighter than the pattern was already? Only said when the pattern's own lengths can be read.
      if (typeof before.pattern === 'string' && !patternLengths(before.pattern) && limit(after, key) !== limit(before, key) && (key === 'maxLength' ? limit(after, key) < limit(before, key) : limit(after, key) > limit(before, key))) continue;
      const [a, b] = [before, after].map((s) => limit(s, key));
      if ((key === 'minLength' ? b > a : b < a) && repeatsFormat(before, after)) continue;
    }
    out.add(key);
  }
  // Dropping a format only loosens. One added or swapped can't be judged: many validators don't check them.
  if (typeof before.format === 'string' && after.format === undefined) out.add('format');
  return out;
}

/** Bound keywords of a type one of the two doesn't take: a call sends no value they'd read on both sides. */
export function idle(before: JsonSchema, after: JsonSchema): string[] {
  return [...BOUND_KEYS, 'format'].filter((k) => [before, after].some((s) => (k === 'format' ? !takes(s, 'string') && !takes(s, 'number') : !takes(s, typeOfKey(k)))));
}

interface End {
  at: number;
  open: boolean;
}

/** The lower (`sign` 1) or upper (-1) end of the range: the bound that decides, and whether it's excluded. For integers, always the last value included. */
function end(s: JsonSchema, sign: 1 | -1, integer: boolean, steps = false): { at: number; open: boolean } | undefined {
  const [closed, open] = sign === 1 ? [num(s.minimum), num(s.exclusiveMinimum)] : [num(s.maximum), num(s.exclusiveMaximum)];
  let e: { at: number; open: boolean } | undefined = closed === undefined ? undefined : { at: closed, open: false };
  if (open !== undefined && (!e || (open - e.at) * sign >= 0)) e = { at: open, open: true };
  // The last value included, where there are steps: whole numbers, or a multipleOf.
  const own = steps ? num(s.multipleOf) : undefined;
  const by = integer ? (wholeStep(own) ?? 1) : own !== undefined && own > 0 ? own : undefined;
  // A float's largest value is how some generators write no limit.
  if (e && Math.abs(e.at) >= FLOAT_MAX && Math.sign(e.at) === -sign) return undefined;
  // zod 4 writes these on every integer: they exclude nothing a call can send.
  if (e && integer && Math.abs(e.at) >= Number.MAX_SAFE_INTEGER && Math.sign(e.at) === -sign) return undefined;
  if (!e || !by) return e;
  if (Number.isInteger(by)) {
    const step = (sign === 1 ? Math.ceil(e.at / by) : Math.floor(e.at / by)) * by;
    return { at: e.open && step === e.at ? step + sign * by : step, open: false };
  }
  // In steps of 0.01, counted: 0.07 is the seventh, whatever the float says.
  const count = e.at / by;
  if (Math.abs(count) > 1e9) return e;
  const near = Math.abs(count - Math.round(count)) < 1e-6;
  const n = near ? Math.round(count) + (e.open ? sign : 0) : sign === 1 ? Math.ceil(count) : Math.floor(count);
  return { at: Number((n * by).toPrecision(12)), open: false };
}

/** Is `a` a multiple of `b`, within what floating point keeps (0.3 is one of 0.1)? */
function multiple(a: number, b: number): boolean {
  if (Number.isSafeInteger(a) && Number.isSafeInteger(b)) return a % b === 0;
  const q = a / b;
  return Math.abs(q - Math.round(q)) < Math.max(1e-9, Math.abs(q) * 4 * Number.EPSILON);
}

/** 0.3 is a multiple of 0.1 to a person and to some validators, and not to Ajv, which divides: can't be told. */
export function multipleUnsure(a: number, b: number): boolean {
  return multiple(a, b) && !Number.isInteger(a / b);
}

/** The step whole numbers take under a multipleOf: 1.5 lets 3, 6, 9 through. Undefined when any whole number passes, or it isn't a short decimal. */
function wholeStep(step: number | undefined): number | undefined {
  if (step === undefined) return undefined;
  const scale = [1, 10, 100, 1e3, 1e4, 1e5, 1e6].find((x) => Number.isInteger(Number((step * x).toPrecision(12))));
  if (!scale) return step;
  const top = Number((step * scale).toPrecision(12));
  const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
  const out = top / gcd(top, scale);
  return out === 1 ? undefined : out;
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
    return matches(s.pattern, value) ?? true;
  }
  return true;
}

/** How long a string of these formats is. A validator may not check formats, so a length that repeats one is for a person to judge. */
const FORMAT_LENGTHS: Record<string, Lengths> = { uuid: { min: 36, max: 36 }, date: { min: 10, max: 10 }, 'date-time': { min: 20, max: Infinity }, ipv4: { min: 7, max: 15 }, ipv6: { min: 2, max: 45 }, email: { min: 3, max: Infinity }, 'idn-email': { min: 3, max: Infinity }, uri: { min: 2, max: Infinity }, url: { min: 2, max: Infinity }, iri: { min: 2, max: Infinity }, hostname: { min: 1, max: 253 }, time: { min: 8, max: Infinity }, duration: { min: 3, max: Infinity } };

/** A value every reading of the format takes. */
const FORMAT_VALUES: Record<string, string> = { uuid: '7f1d2c3a-5b6e-4f70-8a9b-0c1d2e3f4a5b', date: '2025-01-15', 'date-time': '2025-01-15T09:30:00Z', email: 'user@example.com', uri: 'https://example.com', url: 'https://example.com', hostname: 'example.com', ipv4: '192.0.2.1' };

/** What an integer format holds, and a validator may or may not check. */
const FORMAT_RANGES: Record<string, [number, number]> = {
  ...Object.fromEntries([8, 16, 32, 64].flatMap((bits) => [
    [`int${bits}`, [-(2 ** (bits - 1)), 2 ** (bits - 1) - 1]],
    [`uint${bits}`, [0, 2 ** bits - 1]],
  ])),
  uint: [0, Infinity],
};

/** A number the format has no room for (256 as a uint8): some validators check, some don't. */
export function pastFormat(value: number, format: unknown): boolean {
  const range = typeof format === 'string' && Object.hasOwn(FORMAT_RANGES, format) ? FORMAT_RANGES[format] : undefined;
  return !!range && (value < range[0] || value > range[1]);
}

/** Does a changed range only repeat, on each end that got tighter, what the number format the schema had says? */
function repeatsRange(before: JsonSchema, after: JsonSchema): boolean {
  const range = typeof before.format === 'string' && Object.hasOwn(FORMAT_RANGES, before.format) ? FORMAT_RANGES[before.format] : undefined;
  if (!range) return false;
  const ends = ([1, -1] as const).map((sign, i) => {
    const [a, b] = [end(before, sign, true), end(after, sign, true)];
    const tighter = !!b && (!a || (b.at - a.at) * sign > 0);
    return { tighter, within: !b || (b.at - range[i]) * sign <= 0 };
  });
  return ends.some((e) => e.tighter) && ends.every((e) => !e.tighter || e.within);
}

/** Does a changed length only repeat what the format the schema had says? */
function repeatsFormat(before: JsonSchema, after: JsonSchema): boolean {
  const of = typeof before.format === 'string' && Object.hasOwn(FORMAT_LENGTHS, before.format) ? FORMAT_LENGTHS[before.format] : undefined;
  return !!of && (num(after.minLength) ?? 0) <= of.min && (num(after.maxLength) ?? Infinity) >= of.max;
}

/** The largest value of a 32-bit float, and a size no call reaches (an int32's largest): limits only in name. */
const FLOAT_MAX = 3.4e38;
const SIZE_MAX = 2 ** 31 - 1;
const size = (v: unknown): number => (num(v) === undefined || (v as number) >= SIZE_MAX ? Infinity : (v as number));

/** How many items a list without repeats can hold, when its items are listed values. */
function differentItems(s: JsonSchema): number {
  const items = s.items as JsonSchema | undefined;
  if (s.uniqueItems !== true || !items || typeof items !== 'object' || Array.isArray(items)) return Infinity;
  const types = [items.type].flat();
  const values = items.const !== undefined ? 1 : Array.isArray(items.enum) ? new Set(items.enum.map((v) => JSON.stringify(v))).size : types.every((t) => t === 'boolean' || t === 'null') ? types.reduce((n, t) => n + (t === 'null' ? 1 : 2), 0) : Infinity;
  return values + (Array.isArray(s.prefixItems) ? s.prefixItems.length : 0);
}

/** The lower or upper limit that decides, whatever keyword says it: a pattern has a length, required fields are properties. */
export function limit(s: JsonSchema, key: string): number {
  if (key === 'minLength' || key === 'maxLength') {
    const own = typeof s.pattern === 'string' ? patternLengths(s.pattern) : undefined;
    // An unreadable pattern can still refuse an empty string.
    const min = own?.min ?? (typeof s.pattern === 'string' && matches(s.pattern, '') === false ? 1 : 0);
    return key === 'minLength' ? Math.max(num(s.minLength) ?? 0, min) : Math.min(size(s.maxLength), own?.max ?? Infinity);
  }
  if (key === 'minProperties') return Math.max(num(s.minProperties) ?? 0, new Set(requiredNames(s)).size);
  // Nothing past a closed tuple's places, or a closed object's fields.
  if (key === 'maxItems') return Math.min(size(s.maxItems), differentItems(s), takesNone(s.items) ? (Array.isArray(s.prefixItems) ? s.prefixItems.length : 0) : Infinity);
  if (key === 'maxProperties') return Math.min(size(s.maxProperties), takesNone(s.additionalProperties) && !s.patternProperties ? Object.keys(s.properties ?? {}).length : Infinity);
  return num(s[key]) ?? (key.startsWith('min') ? 0 : Infinity);
}

/** Whole numbers only: 1.5 isn't among the values, so `minimum: 1` and `exclusiveMinimum: 0` are one limit. */
function whole(s: JsonSchema): boolean {
  const types = Array.isArray(s.type) ? s.type : [s.type];
  return types.includes('integer') && !types.includes('number');
}

/** Every number or text the old limits left, when they're few: whole numbers from 3 to 5, an empty string. */
export function few(s: JsonSchema, type = s.type === 'integer' ? 'number' : s.type === 'string' ? 'string' : ''): unknown[] | undefined {
  if (type === 'string') return limit(s, 'maxLength') === 0 ? [''] : undefined;
  const [low, high] = type === 'number' && whole(s) ? [end(s, 1, true), end(s, -1, true)] : [];
  if (!low || !high || high.at - low.at > 50) return undefined;
  return Array.from({ length: Math.max(0, high.at - low.at + 1) }, (_, i) => low.at + i).filter((n) => valueBounds(n, s));
}

/** Every bound that changed what gets through, for values of these types. */
export function boundsChange(before: JsonSchema, after: JsonSchema, types: string[]): BoundChange[] {
  const lossless = (['number', 'string'] as const).filter((t) => few(before, t)?.every((v) => valueBounds(v, after)));
  return changedBounds(before, after, types).filter((c) => !c.tighter || !lossless.includes((/pattern/.test(c.what) ? 'string' : typeOfKey(c.what.split(' ')[0])) as 'number'));
}

function changedBounds(before: JsonSchema, after: JsonSchema, types: string[]): BoundChange[] {
  const out: BoundChange[] = [];
  const can = bounds(before, after);
  for (const [lo, hi, count, type] of COUNTS) {
    if (!types.includes(type)) continue;
    if (can.has(lo)) {
      const [a, b] = [limit(before, lo), limit(after, lo)];
      const [was, is] = [num(before[lo]) ?? 0, num(after[lo]) ?? 0];
      // Looser only because the pattern went: the pattern's own line says so.
      if (a !== b && was !== is && (b > a || is < was)) out.push({ tighter: b > a, what: `${lo} ${show(before[lo])} → ${show(after[lo])}`, lost: `fewer than ${count(b)}` });
    }
    if (can.has(hi)) {
      const [a, b] = [limit(before, hi), limit(after, hi)];
      const [was, is] = [num(before[hi]) ?? Infinity, num(after[hi]) ?? Infinity];
      if (a !== b && was !== is && (b < a || is > was)) out.push({ tighter: b < a, what: `${hi} ${show(before[hi])} → ${show(after[hi])}`, lost: `more than ${count(b)}` });
    }
  }
  if (types.includes('number')) {
    // Whole numbers on the old side are all the old calls sent.
    const integer = whole(before);
    for (const sign of can.has('minimum') ? ([1, -1] as const) : []) {
      const [a, b] = [end(before, sign, integer, true), end(after, sign, integer, true)];
      if (a?.at === b?.at && a?.open === b?.open) continue;
      if (a && !b && whole(after) && Math.abs(a.at) >= Number.MAX_SAFE_INTEGER) continue;
      const tighter = !a ? true : !b ? false : a.at === b.at ? b.open : (b.at - a.at) * sign > 0;
      const keys = sign === 1 ? ['minimum', 'exclusiveMinimum'] : ['maximum', 'exclusiveMaximum'];
      // Only multipleOf changed, and has its own line.
      if (keys.every((k) => before[k] === after[k])) continue;
      const what = keys.filter((k) => before[k] !== after[k]).map((k) => `${k} ${show(before[k])} → ${show(after[k])}`).join(', ');
      out.push({ tighter, what, lost: b ? (b.open ? `a number of ${b.at} or ${sign === 1 ? 'less' : 'more'}` : `a number ${sign === 1 ? 'under' : 'over'} ${b.at}`) : '' });
    }
    if (can.has('multipleOf')) {
      const [a, b] = [num(before.multipleOf), num(after.multipleOf)].map((x) => (integer ? wholeStep(x) : x));
      if (a !== b) {
        const ok = b === undefined || (a !== undefined && multiple(a, b));
        out.push({ tighter: !ok, what: `multipleOf ${show(before.multipleOf)} → ${show(after.multipleOf)}`, lost: `a number that isn't a multiple of ${num(after.multipleOf)}` });
      }
    }
  }
  if (types.includes('array') && can.has('uniqueItems') && (before.uniqueItems === true) !== (after.uniqueItems === true) && limit(after.uniqueItems === true ? before : after, 'maxItems') > 1) {
    out.push({ tighter: after.uniqueItems === true, what: `uniqueItems ${show(before.uniqueItems)} → ${show(after.uniqueItems)}`, lost: 'the same item twice' });
  }
  if (types.includes('string') && can.has('pattern')) {
    const [was, is] = [before, after].map((s) => (typeof s.pattern === 'string' && letsAllThrough(s.pattern) !== 'all' ? s.pattern : undefined));
    if (was === is) return out.concat(formatDropped(before, can, types));
    // `^[\s\S]{1,10}$` is a length, whatever says it: judged as one.
    const sizes = [was, is].map((p) => p !== undefined && anyOfLength(p));
    if ((was === undefined || sizes[0]) && (is === undefined || sizes[1])) {
      const said = out.filter((c) => !/^(min|max)Length/.test(c.what));
      for (const [key, sign] of [['minLength', 1], ['maxLength', -1]] as const) {
        const [a, b] = [limit(before, key), limit(after, key)];
        const as = (n: number) => (n === (sign === 1 ? 0 : Infinity) ? '(unset)' : String(n));
        if (a !== b) said.push({ tighter: (b - a) * sign > 0, what: `${key} ${as(a)} → ${as(b)}`, lost: `${sign === 1 ? 'fewer' : 'more'} than ${COUNTS.find(([, , , t]) => t === 'string')![2](b)}` });
      }
      return said.concat(formatDropped(before, can, types));
    }
    const p = is ?? was!;
    const short = p.length > 60 ? `${p.slice(0, 57)}…` : p;
    out.push({ tighter: is !== undefined, what: `${is === undefined ? 'no longer has' : 'now has'} to match the pattern ${short}`, lost: "a value that doesn't match it" });
  }
  return out.concat(formatDropped(before, can, types));
}

function formatDropped(before: JsonSchema, can: Set<string>, types: string[]): BoundChange[] {
  return types.includes('string') && can.has('format') && before.format !== undefined ? [{ tighter: false, what: `format ${show(before.format)} → (unset)`, lost: '' }] : [];
}

/** Do two number ranges, or two string lengths, share nothing? */
export function apart(a: JsonSchema, b: JsonSchema): boolean {
  const over = (x: JsonSchema, y: JsonSchema) => {
    const [low, high] = [end(x, 1, whole(x)), end(y, -1, whole(y))];
    return !!low && !!high && (low.at > high.at || (low.at === high.at && (low.open || high.open)));
  };
  if (['number', 'integer'].some((t) => t === a.type) && ['number', 'integer'].some((t) => t === b.type)) return over(a, b) || over(b, a);
  if (a.type === 'string' && b.type === 'string') return limit(a, 'minLength') > limit(b, 'maxLength') || limit(b, 'minLength') > limit(a, 'maxLength');
  return false;
}

/** Do these options, each only a range of numbers or of string lengths, or a list of values, together take every value of the first's range? */
export function rangesCover(s: JsonSchema, by: JsonSchema[]): boolean {
  const kind = s.type === 'string' ? 'string' : s.type === 'integer' || s.type === 'number' ? 'number' : undefined;
  if (!kind) return false;
  const keys = kind === 'string' ? ['minLength', 'maxLength'] : RANGE;
  const steps = kind === 'string' || s.type === 'integer';
  const range = (x: JsonSchema) => (kind === 'string' ? [{ at: num(x.minLength) ?? 0, open: false }, x.maxLength === undefined ? undefined : { at: num(x.maxLength)!, open: false }] : [end(x, 1, steps), end(x, -1, steps)]) as [End?, End?];
  const only = by.filter((b) => (b.type === s.type || (kind === 'number' && b.type === 'number')) && Object.keys(b).every((k) => k === 'type' || limitsNothing(k) || (keys.includes(k) ? readable(b, k) : BOUND_KEYS.includes(k) && typeOfKey(k) !== kind)));
  // A listed number is a range of one, and so is '', the one string of its length.
  const points = by.flatMap((b): [End, End][] => {
    if (!Object.keys(b).every((k) => k === 'type' || k === 'enum' || k === 'const' || limitsNothing(k))) return [];
    const listed = b.const !== undefined ? [b.const] : Array.isArray(b.enum) ? b.enum : [];
    return listed.flatMap((v): [End, End][] => {
      if (b.type !== undefined && !ofType(v, [b.type].flat() as string[])) return [];
      const at = v === '' && kind === 'string' ? 0 : typeof v === 'number' && kind === 'number' && (!steps || Number.isInteger(v)) ? v : undefined;
      return at === undefined ? [] : [[{ at, open: false }, { at, open: false }]];
    });
  });
  if (!only.length || only.length + points.length < 2 || !keys.every((k) => readable(s, k))) return false;
  const [from, to] = range(s);
  // Taken so far, from the low end up: everything to here.
  let reach: End | undefined = from && { at: steps ? from.at - 1 : from.at, open: steps ? false : !from.open };
  let started = !!from;
  for (let grew = true; grew; ) {
    if (started && to && reach && (reach.at > to.at || (reach.at === to.at && (!reach.open || to.open)))) return true;
    grew = false;
    for (const [low, high] of [...only.map(range), ...points]) {
      const meets = !low || (started && !!reach && (low.at < reach.at || (low.at === reach.at && !(low.open && reach.open)) || (steps && low.at <= reach.at + 1)));
      if (!meets) continue;
      if (!high) return true;
      if (!started || high.at > reach!.at || (high.at === reach!.at && reach!.open && !high.open)) {
        reach = high;
        started = grew = true;
      }
    }
  }
  return false;
}

/** Can the schema's pattern be run on these values (or has it none)? */
function patternRuns(s: JsonSchema, on: unknown[]): boolean {
  if (typeof s.pattern !== 'string') return s.pattern === undefined;
  const pattern = s.pattern;
  return on.every((v) => typeof v !== 'string' || matches(pattern, v) !== undefined);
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
  // null has one value, a boolean two: the type and the list say the same.
  const every = out.enum === undefined ? smallType(out.type) : undefined;
  if (every) out.enum = every;
  if (Array.isArray(out.enum) && !('const' in out) && patternRuns(out, out.enum)) {
    const kept = out.enum.filter((v) => ofType(v, node.type) && valueBounds(v, node));
    // An enum nothing in passes takes no value: left as written.
    if (!kept.length) return node;
    out.enum = kept;
    // The values say their types themselves.
    delete out.type;
    for (const k of BOUND_KEYS) delete out[k];
    return out;
  }
  if (whole(out) && typeof out.multipleOf === 'number') {
    out.multipleOf = wholeStep(out.multipleOf);
    if (out.multipleOf === undefined) delete out.multipleOf;
  }
  for (const [lo] of COUNTS) if (out[lo] === 0) delete out[lo];
  if (typeof out.pattern === 'string' && letsAllThrough(out.pattern) === 'all') delete out.pattern;
  // Limits another keyword already sets.
  for (const k of ['minLength', 'maxLength', 'minProperties', 'maxItems', 'maxProperties']) if (out[k] !== undefined && limit({ ...node, [k]: undefined }, k) === limit(node, k)) delete out[k];
  if (out.uniqueItems === false || (out.uniqueItems === true && limit(node, 'maxItems') <= 1)) delete out.uniqueItems;
  if (whole(out)) {
    const [low, high] = [end(node, 1, true), end(node, -1, true)];
    for (const k of RANGE) delete out[k];
    if (low) out.minimum = low.at;
    if (high) out.maximum = high.at;
    if (out.multipleOf === 1) delete out.multipleOf;
  }
  return out;
}

/** Every value of a type that has few: null, a boolean, or both. */
export function smallType(type: unknown): unknown[] | undefined {
  const types = Array.isArray(type) ? type : [type];
  return types.length && types.every((t) => t === 'null' || t === 'boolean') ? types.flatMap((t) => (t === 'null' ? [null] : [true, false])) : undefined;
}

/** Is the value of one of the schema's types (any, when it names none)? */
export function ofType(v: unknown, type: unknown): boolean {
  if (type === undefined) return true;
  const own = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;
  return (Array.isArray(type) ? type : [type]).some((t) => t === own || (t === 'integer' && Number.isInteger(v)));
}
