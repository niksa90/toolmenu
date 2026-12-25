/*
 * A schema's pattern, run and read safely. Patterns come from the server: an ordinary
 * email one (`^([a-z.-]+)+@…`) backtracks for hours on the wrong 36 characters, and a
 * match can't be interrupted from outside.
 */
import { createContext, Script } from 'node:vm';

/** Far past any pattern that isn't running away, so the answer doesn't depend on the machine. */
const MATCH_MS = 250;

const context = createContext(Object.assign(Object.create(null) as object, { pattern: '', text: '' }));
const script = new Script('new RegExp(pattern, "u").test(text)');

/** Patterns that ran away, asked once: an enum of a thousand values would wait a thousand times. */
const runaway = new Set<string>();
const MAX_RUNAWAY = 20;

/** What a pattern took so far, in the matches slow enough to count (an ordinary one takes microseconds): 40 ms a time over a thousand listed values is a wait too. */
const spent = new Map<string, number>();
const SLOW_MS = 2;
const SPENT_MS = 1_000;

/** What each pattern lets through, once per pattern. */
const through = new Map<string, 'all' | 'nearly' | undefined>();

/** Forget them, so a run's answers don't depend on the one before it. */
export function freshPatterns(): void {
  runaway.clear();
  spent.clear();
  through.clear();
}

/**
 * Can this pattern not run away on this text? No repeated group, and at most two places where
 * a match can go more than one way (a repeat, an optional, an alternative): the most it can
 * cost is the text's length cubed. Most are; the rest run on the clock.
 */
const quick = (pattern: string, text: string) => text.length <= 200 && !/\)[*+?{]/.test(pattern) && (pattern.match(/[*+{?|]/g)?.length ?? 0) <= 2;

/**
 * The match, cut off after this much of the process's own time. The timeout is by the clock:
 * when it cuts one off that got only part of that (other programs were running), it goes again with longer.
 */
function run(limit: number): [boolean, number] {
  for (let wait = limit, tries = 0; ; wait *= 2, tries++) {
    const from = process.cpuUsage();
    const took = () => {
      const used = process.cpuUsage(from);
      return (used.user + used.system) / 1000;
    };
    try {
      return [script.runInContext(context, { timeout: wait }) as boolean, took()];
    } catch (e) {
      if ((e as { code?: string }).code !== 'ERR_SCRIPT_EXECUTION_TIMEOUT' || took() >= limit * 0.8 || tries === 6) throw e;
    }
  }
}

/** Does the text match? Undefined when the pattern isn't a regular expression here, or takes too long to say. */
export function matches(pattern: string, text: string): boolean | undefined {
  if (runaway.has(pattern)) return undefined;
  try {
    if (quick(pattern, text)) return new RegExp(pattern, 'u').test(text);
    Object.assign(context, { pattern, text });
    // This process's own time, so a busy machine gives the same answer.
    const [answer, took] = run(runaway.size < MAX_RUNAWAY ? MATCH_MS : 10);
    if (took > SLOW_MS) {
      const total = (spent.get(pattern) ?? 0) + took;
      spent.set(pattern, total);
      if (total > SPENT_MS) runaway.add(pattern);
    }
    return answer;
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') runaway.add(pattern);
    return undefined;
  }
}

export interface Lengths {
  min: number;
  max: number;
}

/**
 * The fewest and the most characters a pattern lets through (`^[0-9a-f]{24}$`: 24 and 24).
 * Undefined when it can't be read off: a lookaround, a backreference, syntax this doesn't know.
 */
export function patternLengths(pattern: string): Lengths | undefined {
  const p = [...pattern];
  let i = 0;
  const stop = new Error('unreadable');
  const alternatives = (depth: number): Lengths => {
    if (depth > 30) throw stop;
    let out: Lengths | undefined;
    let here: Lengths = { min: 0, max: 0 };
    let [starts, ends] = [false, false];
    const close = () => {
      // Without both anchors, anything may stand around the match.
      const whole = depth > 0 || (starts && ends) ? here : { min: here.min, max: Infinity };
      out = out ? { min: Math.min(out.min, whole.min), max: Math.max(out.max, whole.max) } : whole;
    };
    for (let first = true; i < p.length && p[i] !== ')'; first = false) {
      if (p[i] === '|') {
        i++;
        close();
        here = { min: 0, max: 0 };
        [starts, ends] = [false, false];
        first = true;
        // The loop's own step would clear it before the next atom is read.
        if (p[i] === '^') {
          i++;
          starts = true;
        }
        continue;
      }
      if (p[i] === '^') {
        i++;
        if (first) starts = true;
        else throw stop;
        continue;
      }
      if (p[i] === '$') {
        i++;
        if (i < p.length && p[i] !== '|' && p[i] !== ')') throw stop;
        ends = true;
        continue;
      }
      const atom = one(depth);
      const [lo, hi] = times();
      here = { min: here.min + atom.min * lo, max: here.max + (atom.max === 0 || hi === 0 ? 0 : atom.max * hi) };
    }
    // Anchors inside a group say nothing about the whole.
    if (depth > 0 && (starts || ends)) throw stop;
    close();
    return out!;
  };
  const times = (): [number, number] => {
    const m = /^(?:([*+?])|\{(\d+)(,?)(\d*)\})\??/.exec(p.slice(i, i + 24).join(''));
    if (!m) return [1, 1];
    i += m[0].length;
    if (m[1]) return m[1] === '*' ? [0, Infinity] : m[1] === '+' ? [1, Infinity] : [0, 1];
    return [Number(m[2]), m[3] ? (m[4] ? Number(m[4]) : Infinity) : Number(m[2])];
  };
  const one = (depth: number): Lengths => {
    const c = p[i++];
    if (c === '(') {
      if (p[i] === '?') {
        const head = /^\?(?::|<[A-Za-z_]\w*>)/.exec(p.slice(i, i + 80).join(''));
        if (!head) throw stop;
        i += head[0].length;
      }
      const inside = alternatives(depth + 1);
      if (p[i++] !== ')') throw stop;
      return inside;
    }
    if (c === '[') {
      while (i < p.length && p[i] !== ']') i += p[i] === '\\' ? 2 : 1;
      if (p[i++] !== ']') throw stop;
      return { min: 1, max: 1 };
    }
    if (c === '\\') return escaped();
    if (/[*+?{}\]]/.test(c)) throw stop;
    return { min: 1, max: 1 };
  };
  const escaped = (): Lengths => {
    const c = p[i++];
    if (c === 'b' || c === 'B') return { min: 0, max: 0 };
    if (c === 'x') i += 2;
    // Half of a surrogate pair is half a character.
    else if (c === 'u') {
      if (!/^(?!d[89a-f])[0-9a-f]{4}$/i.test(p.slice(i, i + 4).join(''))) throw stop;
      i += 4;
    } else if (c === undefined || (/[a-zA-Z0-9]/.test(c) && !/[dDwWsSnrtfv0]/.test(c))) throw stop;
    return { min: 1, max: 1 };
  };
  try {
    if (matches(pattern, '') === undefined) return undefined;
    const out = alternatives(0);
    return i === p.length ? out : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Does the pattern let every string through (`.*`, an empty one)? 'nearly' when it stops
 * only at a line break or an empty string: a value a person has to think of.
 */
export function letsAllThrough(pattern: string): 'all' | 'nearly' | undefined {
  if (!through.has(pattern)) through.set(pattern, readThrough(pattern));
  return through.get(pattern);
}

function readThrough(pattern: string): 'all' | 'nearly' | undefined {
  // Not a regular expression here: it lets nothing through that can be told.
  if (matches(pattern, '') === undefined) return undefined;
  if (/^\^?\$?$/.test(pattern)) return pattern === '^$' ? undefined : 'all';
  const m = /^(\^?)\(?(\.|\[\\s\\S\]|\[\\S\\s\]|\[\\w\\W\]|\[\\d\\D\]|\[\^\])([*+]|\{[01],\})\??\)?(\$?)$/.exec(pattern);
  if (m) return (m[3] === '*' || m[3] === '{0,}') && (m[2] !== '.' || !m[1] || !m[4]) ? 'all' : 'nearly';
  // Nothing about the end, or about what stands around: an empty match at the start is always there.
  if (!/\$|\(\?[=!<]|\\[bB]/.test(pattern) && matches(pattern, '') === true) return 'all';
  return undefined;
}

/** Is the pattern only a length, of any characters (`^[\s\S]{1,10}$`)? */
export function anyOfLength(pattern: string): boolean {
  return /^\^\(?(\[\\s\\S\]|\[\\S\\s\]|\[\\w\\W\]|\[\\d\\D\]|\[\^\])(\{\d+(,\d*)?\}|[*+?])\)?\$$/.test(pattern);
}
