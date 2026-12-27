/*
 * A string a schema's format, pattern and lengths accept, for --call-everything's
 * made-up values. Always the same one for the same schema, and always checked against
 * the pattern before it's used: what this can't read, it gives no value for.
 */
import { valueBounds } from './schema-bounds.js';
import type { JsonSchema } from './types.js';

export const FORMATS: Record<string, string> = {
  uuid: '00000000-0000-4000-8000-000000000000',
  'date-time': '2026-01-01T00:00:00Z',
  date: '2026-01-01',
  time: '00:00:00Z',
  duration: 'PT1H',
  uri: 'https://example.com',
  url: 'https://example.com',
  'uri-reference': 'https://example.com',
  email: 'user@example.com',
  hostname: 'example.com',
  ipv4: '192.0.2.1',
  ipv6: '2001:db8::1',
};

/** Past this many characters a pattern or a length asks for more than a made-up value should be. */
const MAX_LENGTH = 2000;

/** A string the schema accepts, `base` where nothing rules it out. Undefined when none could be built. */
export function stringFor(schema: JsonSchema, base: string): string | undefined {
  const [min, max] = [typeof schema.minLength === 'number' ? schema.minLength : 0, typeof schema.maxLength === 'number' ? schema.maxLength : Infinity];
  if (min > MAX_LENGTH) return undefined;
  const format = typeof schema.format === 'string' && Object.hasOwn(FORMATS, schema.format) ? FORMATS[schema.format] : undefined;
  const sized = (s: string) => {
    const long = s.length < min ? s.padEnd(min, 'x') : s;
    return long.length > max ? long.slice(0, max) : long;
  };
  const candidates = format ? [format] : [base, sized(base)];
  if (typeof schema.pattern === 'string') {
    for (const more of [0, 1, min, 8]) {
      const built = fromPattern(schema.pattern, more);
      // `^cus_` with a minLength of 10 takes more after it.
      if (built !== undefined) candidates.push(built, sized(built));
    }
    // A pattern the builder can't read (a lookahead) may still be one people have values for.
    candidates.push(FORMATS.uuid, FORMATS.date, FORMATS['date-time'], FORMATS.uri);
  }
  return candidates.find((c) => valueBounds(c, schema) && c.length <= MAX_LENGTH);
}

/**
 * A string made by walking the pattern: the first alternative, the first character of a
 * class, each repeat as few times as allowed (at least `more`, where the pattern lets it).
 * Lookarounds and backreferences are skipped over, so the caller checks the result.
 */
function fromPattern(pattern: string, more: number): string | undefined {
  let i = 0;
  const stop = new Error('unreadable');
  const alternatives = (depth: number): string => {
    if (depth > 30) throw stop;
    let first: string | undefined;
    let out = '';
    while (i < pattern.length && pattern[i] !== ')') {
      if (pattern[i] === '|') {
        i++;
        first ??= out;
        out = '';
        continue;
      }
      const atom = one(depth);
      out += atom.repeat(times());
      if (out.length > MAX_LENGTH) throw stop;
    }
    return first ?? out;
  };
  const times = (): number => {
    const rest = pattern.slice(i);
    const m = /^(?:([*+?])|\{(\d+)(,?)(\d*)\})\??/.exec(rest);
    if (!m) return 1;
    i += m[0].length;
    const [lo, hi] = m[1] ? (m[1] === '*' ? [0, Infinity] : m[1] === '+' ? [1, Infinity] : [0, 1]) : [Number(m[2]), m[3] ? (m[4] ? Number(m[4]) : Infinity) : Number(m[2])];
    const n = Math.min(Math.max(lo, more), hi);
    if (n > MAX_LENGTH) throw stop;
    return n;
  };
  const one = (depth: number): string => {
    const c = pattern[i++];
    if (c === '^' || c === '$') return '';
    if (c === '.') return 'x';
    if (c === '(') {
      const look = /^\?(?:=|!|<=|<!)/.exec(pattern.slice(i));
      const head = look ?? /^\?(?::|<[^>]+>)/.exec(pattern.slice(i));
      if (head) i += head[0].length;
      const inside = alternatives(depth + 1);
      if (pattern[i++] !== ')') throw stop;
      return look ? '' : inside;
    }
    if (c === '[') return fromClass();
    if (c === '\\') return escaped(false);
    return c;
  };
  const escaped = (inClass: boolean): string => {
    const c = pattern[i++];
    if (c === undefined) throw stop;
    if (c === 'd') return '1';
    if (c === 'w') return 'x';
    if (c === 's') return ' ';
    if (c === 'D' || c === 'S') return 'x';
    if (c === 'W') return '-';
    if (!inClass && (c === 'b' || c === 'B')) return '';
    if (c === 'n') return '\n';
    if (c === 't') return '\t';
    const code = c === 'u' ? /^[0-9a-fA-F]{4}/.exec(pattern.slice(i)) : c === 'x' ? /^[0-9a-fA-F]{2}/.exec(pattern.slice(i)) : undefined;
    if (code) {
      i += code[0].length;
      return String.fromCharCode(parseInt(code[0], 16));
    }
    // \p{L}, \1, \k<name>: not read.
    if (/[a-zA-Z0-9]/.test(c)) throw stop;
    return c;
  };
  const fromClass = (): string => {
    const negated = pattern[i] === '^';
    if (negated) i++;
    const from = i;
    let first: string | undefined;
    while (i < pattern.length && pattern[i] !== ']') {
      const c = pattern[i] === '\\' ? (i++, escaped(true)) : pattern[i++];
      first ??= c;
    }
    if (pattern[i++] !== ']') throw stop;
    if (!negated) {
      if (first === undefined) throw stop;
      return first;
    }
    const refused = new RegExp(`[${pattern.slice(from, i - 1)}]`, 'u');
    const allowed = ['x', '1', '-', ' ', 'A'].find((c) => !refused.test(c));
    if (allowed === undefined) throw stop;
    return allowed;
  };
  try {
    const out = alternatives(0);
    return i === pattern.length ? out : undefined;
  } catch {
    return undefined;
  }
}
