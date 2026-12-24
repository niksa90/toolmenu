// Differential testing for diff: two random schemas, the values that pass the old one
// and fail the new one (Ajv is the referee), and what diff said. The claim under test
// is diff's own definition of breaking: "a call that passed validation before now fails".
//
//   missed   a call that worked now fails, and diff says neither "breaking" nor "review it"
//   false    diff says breaking, and none of the values tried shows it
//
// `false` is only evidence (the values tried may not include the one that breaks), so the
// caller decides which rules to hold to it.
import Ajv2020 from 'ajv/dist/2020.js';
import { diffMenus } from '../dist/diff.js';

const Ajv = Ajv2020.default ?? Ajv2020;

/** A small seeded generator (mulberry32): the same seed gives the same schemas. */
export function random(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = { next, int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), chance: (p) => next() < p, pick: (xs) => xs[Math.floor(next() * xs.length)] };
  return r;
}

const NAMES = ['a', 'b', 'c', 'constructor'];
const WORDS = ['x', 'y', 'xy', 'xyz', ''];

function leaf(r) {
  const kind = r.pick(['string', 'string', 'integer', 'number', 'boolean', 'enum', 'const', 'nullable', 'literals']);
  const maybe = (p, o) => (r.chance(p) ? o : {});
  switch (kind) {
    case 'string':
      return { type: 'string', ...maybe(0.3, { minLength: r.int(0, 2) }), ...maybe(0.3, { maxLength: r.int(1, 4) }), ...maybe(0.15, { pattern: r.pick(['^x', 'y$']) }) };
    case 'integer':
    case 'number':
      return { type: kind, ...maybe(0.3, { minimum: r.int(-2, 2) }), ...maybe(0.2, { exclusiveMinimum: r.int(-2, 2) }), ...maybe(0.3, { maximum: r.int(2, 6) }), ...maybe(0.2, { exclusiveMaximum: r.int(3, 6) }), ...maybe(0.2, { multipleOf: r.pick([1, 2, 4, 0.5]) }) };
    case 'boolean':
      return { type: 'boolean' };
    case 'enum':
      return { ...maybe(0.6, { type: 'string' }), enum: ['x', 'y', 'xy'].filter(() => r.chance(0.7)).concat('xyz') };
    case 'const':
      return { const: r.pick(['x', 'y', 1, null]) };
    case 'nullable':
      return r.chance(0.5) ? { type: ['string', 'null'], ...maybe(0.4, { maxLength: r.int(1, 3) }) } : { anyOf: [{ type: 'string', ...maybe(0.4, { maxLength: r.int(1, 3) }) }, { type: 'null' }] };
    default:
      return { [r.pick(['anyOf', 'oneOf'])]: ['x', 'y', 1].filter(() => r.chance(0.8)).concat('xy').map((c) => ({ const: c, ...maybe(0.3, { type: typeof c === 'number' ? 'integer' : 'string' }), ...maybe(0.3, { title: String(c) }) })) };
  }
}

export function schema(r, depth = 0) {
  if (depth >= 3 || r.chance(0.45)) return leaf(r);
  const maybe = (p, o) => (r.chance(p) ? o() : {});
  switch (r.pick(['object', 'object', 'array', 'map', 'union', 'allOf', 'ref'])) {
    case 'object':
      return object(r, depth);
    case 'array':
      return { type: 'array', ...maybe(0.8, () => ({ items: schema(r, depth + 1) })), ...maybe(0.3, () => ({ minItems: r.int(0, 2) })), ...maybe(0.3, () => ({ maxItems: r.int(1, 3) })), ...maybe(0.2, () => ({ uniqueItems: r.chance(0.7) })) };
    case 'map':
      return { type: 'object', additionalProperties: r.chance(0.8) ? leaf(r) : r.chance(0.5), ...maybe(0.2, () => ({ minProperties: 1 })), ...maybe(0.2, () => ({ maxProperties: r.int(1, 2) })) };
    case 'union':
      return { anyOf: [schema(r, depth + 1), schema(r, depth + 1)] };
    case 'allOf':
      return r.chance(0.6) ? { allOf: [schema(r, depth + 1)], description: 'wrapped' } : { allOf: [object(r, depth + 1), object(r, depth + 1)] };
    default:
      return { $ref: `#/$defs/${r.pick(['D', 'E'])}` };
  }
}

function object(r, depth) {
  const names = NAMES.filter(() => r.chance(0.55));
  return {
    type: 'object',
    ...(names.length || r.chance(0.7) ? { properties: Object.fromEntries(names.map((n) => [n, schema(r, depth + 1)])) } : {}),
    ...(r.chance(0.6) ? { required: names.filter(() => r.chance(0.5)).concat(r.chance(0.05) ? ['z'] : []) } : {}),
    ...(r.chance(0.3) ? { additionalProperties: r.chance(0.7) ? false : leaf(r) } : {}),
  };
}

/** The same schema with one or two places replaced or edited. */
function edited(r, s) {
  const next = structuredClone(s);
  for (let n = r.int(1, 2); n > 0; n--) {
    const nodes = [];
    const visit = (node, set) => {
      if (!node || typeof node !== 'object') return;
      nodes.push([node, set]);
      for (const m of ['properties', '$defs']) for (const k of Object.keys(node[m] ?? {})) visit(node[m][k], (v) => void (node[m][k] = v));
      for (const l of ['anyOf', 'oneOf', 'allOf']) (node[l] ?? []).forEach((o, i) => visit(o, (v) => void (node[l][i] = v)));
      for (const k of ['items', 'additionalProperties']) if (typeof node[k] === 'object') visit(node[k], (v) => void (node[k] = v));
    };
    visit(next, undefined);
    const [node, set] = r.pick(nodes);
    const how = r.pick(['replace', 'edit', 'edit', 'required', 'wrap']);
    if (how === 'replace' && set) set(schema(r, 2));
    else if (how === 'wrap' && set) set({ allOf: [node] });
    else if (how === 'required' && node.properties) node.required = Object.keys(node.properties).filter(() => r.chance(0.5));
    else {
      const numeric = Object.keys(node).filter((k) => typeof node[k] === 'number' && k !== 'const' && k !== 'multipleOf');
      if (numeric.length) {
        const k = r.pick(numeric);
        if (r.chance(0.3)) delete node[k];
        else node[k] = Math.max(/^(min|max)(L|I|P)/.test(k) ? 0 : -9, node[k] + r.pick([-1, 1]));
      } else if (Array.isArray(node.enum) && node.enum.length > 1) node.enum.splice(r.int(0, node.enum.length - 1), 1);
      else if (node.properties) node.additionalProperties = r.pick([false, true, { type: 'string' }]);
      else if (set) set(leaf(r));
    }
  }
  return next;
}

/** A value near what the schema takes: mostly right, sometimes at a limit or past it. */
function value(r, s, defs, depth = 0) {
  if (s === true || s === undefined || r.chance(0.06)) return r.pick(['x', 'xyz', '', 0, 1, 3, 2.5, true, null, [], ['x', 'x'], {}, { a: 'x' }]);
  if (s === false || depth > 8) return 'x';
  if (s.$ref) return value(r, defs[s.$ref.split('/').pop()], defs, depth + 1);
  if ('const' in s) return s.const;
  if (s.enum) return r.pick(s.enum);
  if (s.allOf) {
    const parts = s.allOf.map((p) => value(r, p, defs, depth + 1));
    return parts.every((p) => p && typeof p === 'object' && !Array.isArray(p)) ? Object.assign({}, ...parts) : parts[0];
  }
  const options = s.anyOf ?? s.oneOf;
  if (options) return value(r, r.pick(options), defs, depth + 1);
  const type = Array.isArray(s.type) ? r.pick(s.type) : s.type;
  if (type === 'null') return null;
  if (type === 'boolean') return r.chance(0.5);
  if (type === 'string') return r.pick([...WORDS, 'x'.repeat(s.minLength ?? 1), 'x'.repeat(s.maxLength ?? 5), 'xy']);
  if (type === 'integer' || type === 'number') {
    const at = [s.minimum, s.exclusiveMinimum, s.maximum, s.exclusiveMaximum].filter((n) => n !== undefined);
    const n = at.length && r.chance(0.8) ? r.pick(at) + r.pick([0, 0, 1, -1, 2]) : r.pick([0, 1, 2, 4, 100, -100]);
    return type === 'number' && r.chance(0.3) ? n + 0.5 : n;
  }
  if (type === 'array') {
    const n = r.pick([s.minItems ?? 0, s.maxItems ?? 4, 1, 2]);
    const first = value(r, s.items, defs, depth + 1);
    return Array.from({ length: Math.min(n, 5) }, (_, i) => (i && r.chance(0.7) ? value(r, s.items, defs, depth + 1) : first));
  }
  const out = {};
  for (const [k, p] of Object.entries(s.properties ?? {})) if ((s.required ?? []).includes(k) || r.chance(0.5)) out[k] = value(r, p, defs, depth + 1);
  for (const k of s.required ?? []) if (!Object.hasOwn(out, k)) out[k] = 'x';
  if (s.additionalProperties !== false && r.chance(0.4)) for (const k of ['k1', 'k2'].slice(0, r.int(1, 2))) out[k] = value(r, s.additionalProperties, defs, depth + 1);
  return out;
}

const menu = (inputSchema) => ({ toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools: [{ name: 't', description: 'T.', inputSchema, tokens: 1 }] });

/** One random pair: what diff said, and a call that worked and now fails, if one was found. */
export function trial(seed, tries = 60) {
  const r = random(seed);
  const root = (props) => ({ type: 'object', properties: props, required: ['p'], $defs: { D: leaf(r), E: object(r, 2) } });
  const before = root({ p: schema(r), q: leaf(r) });
  const after = edited(r, before);
  // ownProperties: a parameter named constructor isn't the one every object inherits.
  const ajv = new Ajv({ ownProperties: true, strict: false, validateFormats: false, logger: false });
  const [was, now] = [ajv.compile(before), ajv.compile(after)];
  let broken;
  for (let i = 0; i < tries && broken === undefined; i++) {
    const v = value(r, i % 4 === 3 ? after : before, before.$defs);
    if (was(v) && !now(v)) broken = v;
  }
  const d = diffMenus(menu(before), menu(after));
  const breaking = d.findings.filter((f) => f.class === 'breaking');
  const review = d.findings.some((f) => f.rule === 'diff/schema-other');
  return { before, after, broken, breaking, review, findings: d.findings };
}
