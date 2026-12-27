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

/** Limits of a type the value may not have, lengths written as a pattern, patterns that turn nothing or little away. */
function odd(r) {
  const [lo, hi] = [r.int(0, 2), r.int(2, 5)];
  return r.pick([
    () => ({ type: r.pick([['string', 'null'], ['string', 'integer'], ['integer', 'null'], 'integer', 'null']), maxLength: hi, ...(r.chance(0.5) ? { minimum: lo } : {}) }),
    () => ({ type: 'string', pattern: `^[\\s\\S]{${lo},${hi}}$` }),
    () => ({ type: 'string', pattern: r.pick(['^x*', '^(?!x)', '.*', '^.+$', '^x?y*$', 'y|']), ...(r.chance(0.3) ? { minLength: lo } : {}) }),
  ])();
}

function leaf(r) {
  if (r.wild && r.chance(0.12)) return odd(r);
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

/** The shapes generators write less often: tuples, oneOf over objects, keywords beside a union, definitions that hold themselves. */
function rare(r, depth) {
  const sub = () => schema(r, depth + 1);
  const some = () => Array.from({ length: r.int(2, 3) }, sub);
  switch (r.pick(['tuple', 'tuple', 'oneOf', 'objects', 'objects', 'beside', 'required', 'nested', 'self', 'self', 'parts', 'patterns', 'held'])) {
    case 'tuple':
      return { type: 'array', prefixItems: some(), ...(r.chance(0.6) ? { items: r.chance(0.8) ? false : leaf(r) } : {}), ...(r.chance(0.3) ? { minItems: r.int(0, 2) } : {}), ...(r.chance(0.3) ? { maxItems: r.int(1, 3) } : {}) };
    case 'oneOf':
      return { oneOf: some() };
    case 'objects':
      return { [r.pick(['oneOf', 'anyOf'])]: Array.from({ length: r.int(2, 3) }, () => object(r, depth + 1)) };
    case 'beside':
      return { type: 'string', ...(r.chance(0.5) ? { maxLength: r.int(1, 4) } : {}), [r.pick(['anyOf', 'oneOf'])]: [{ minLength: r.int(0, 2) }, { const: r.pick(WORDS) }, { pattern: '^x' }].slice(0, r.int(2, 3)) };
    case 'required': {
      const o = object(r, depth + 1);
      return { ...o, [r.pick(['anyOf', 'oneOf'])]: ['a', 'b'].map((n) => ({ required: [n] })) };
    }
    case 'nested':
      return { anyOf: [{ [r.pick(['oneOf', 'anyOf'])]: some() }, { type: 'null' }] };
    case 'patterns':
      return { ...(r.chance(0.5) ? object(r, depth + 1) : { type: 'object' }), patternProperties: { [r.pick(['^k', '^(a|b)$', '^(.*)$', '1$', '^(?!k)'])]: leaf(r), ...(r.chance(0.3) ? { '^k1': leaf(r) } : {}) } };
    // Keywords beside a $ref hold as well as what it points to.
    case 'held':
      return r.chance(0.5) ? { $ref: '#/$defs/D', ...(r.chance(0.5) ? { maxLength: r.int(1, 4) } : { minimum: r.int(-1, 3) }) } : { $ref: '#/$defs/E', ...(r.chance(0.6) ? { required: [r.pick(['a', 'b'])] } : { properties: { b: leaf(r) } }) };
    case 'self':
      return { $ref: `#/$defs/${r.pick(['E', 'F'])}` };
    default:
      return { type: 'object', properties: { a: sub() }, allOf: [{ if: { properties: { a: { const: 'x' } } }, then: { required: ['b'] } }, ...(r.chance(0.5) ? [{ required: ['a'] }] : [])] };
  }
}

export function schema(r, depth = 0) {
  if (r.wild && depth < 3 && r.chance(0.35)) return rare(r, depth);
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
      for (const m of ['properties', '$defs', 'patternProperties']) for (const k of Object.keys(node[m] ?? {})) visit(node[m][k], (v) => void (node[m][k] = v));
      for (const l of ['anyOf', 'oneOf', 'allOf', 'prefixItems']) (node[l] ?? []).forEach((o, i) => visit(o, (v) => void (node[l][i] = v)));
      for (const k of ['items', 'additionalProperties']) if (typeof node[k] === 'object') visit(node[k], (v) => void (node[k] = v));
    };
    visit(next, undefined);
    const [node, set] = r.pick(nodes);
    const how = r.pick(['replace', 'edit', 'edit', 'required', 'wrap', ...(r.wild ? ['swap'] : [])]);
    if (how === 'replace' && set) set(schema(r, 2));
    else if (how === 'wrap' && set) set({ allOf: [node] });
    else if (how === 'swap' && set && (node.anyOf || node.oneOf)) {
      const { anyOf, oneOf, ...rest } = node;
      set(anyOf ? { ...rest, oneOf: anyOf } : { ...rest, anyOf: oneOf });
    }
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

/** The same schema written another way: whatever diff says of it, it isn't a breaking change. */
function respelled(r, s) {
  const walk = (node) => {
    if (Array.isArray(node)) return node.map(walk);
    if (!node || typeof node !== 'object') return node;
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === 'enum' || k === 'const' || k === 'required') out[k] = v;
      else if (k === 'properties' || k === '$defs' || k === 'patternProperties') out[k] = Object.fromEntries(Object.entries(v).map(([n, x]) => [n, walk(x)]));
      else if (k === '$ref') out[k] = v.replace(/F$/, 'FInput');
      else out[k] = walk(v);
    }
    if (out.$defs && !out.$defs.F) return out;
    if (out.$defs) {
      out.$defs.FInput = out.$defs.F;
      delete out.$defs.F;
      return out;
    }
    if (!r.chance(0.25)) return out;
    if (out.type === 'integer' && Object.keys(out).length === 1 && r.chance(0.5)) return { [r.pick(['anyOf', 'oneOf'])]: [{ type: 'integer', maximum: 2 }, { type: 'integer', minimum: 3 }] };
    if ('const' in out && !('enum' in out) && r.chance(0.5)) return { ...Object.fromEntries(Object.entries(out).filter(([k]) => k !== 'const')), enum: [out.const] };
    if (Array.isArray(out.type) && Object.keys(out).length === 1) return { anyOf: out.type.map((type) => ({ type })) };
    if (Array.isArray(out.prefixItems) && r.chance(0.5)) {
      const { prefixItems, items, ...rest } = out;
      return { ...rest, items: prefixItems, ...(items === undefined ? {} : { additionalItems: items }) };
    }
    if (out.type === 'integer' && Number.isInteger(out.minimum) && out.exclusiveMinimum === undefined) return { ...Object.fromEntries(Object.entries(out).filter(([k]) => k !== 'minimum')), exclusiveMinimum: out.minimum - 1 };
    if (out.type === 'string' && out.pattern === undefined && (out.maxLength ?? out.minLength) !== undefined && r.chance(0.5)) {
      const { minLength = 0, maxLength = '', ...rest } = out;
      if (maxLength === '' || maxLength >= minLength) return { ...rest, pattern: `^[\\s\\S]{${minLength},${maxLength}}$` };
    }
    // A field's limit in a part of its own.
    if (out.properties && !out.allOf && r.chance(0.3)) {
      const [name, f] = Object.entries(out.properties).find(([, x]) => x.type === 'string' && x.maxLength !== undefined) ?? [];
      if (name) {
        const { maxLength, ...rest } = f;
        return { ...out, properties: { ...out.properties, [name]: rest }, allOf: [{ properties: { [name]: { maxLength } } }] };
      }
    }
    // Limits only in name.
    if (out.type === 'string' && out.maxLength === undefined && r.chance(0.3)) return { ...out, maxLength: 2 ** 31 - 1 };
    if (out.type === 'number' && out.maximum === undefined && out.exclusiveMaximum === undefined && r.chance(0.3)) return { ...out, maximum: Number.MAX_VALUE };
    const pick = r.pick(['allOf', 'anyOf', 'oneOf', 'label', 'description', 'order']);
    if (pick === 'label') return { ...out, deprecated: true };
    if (pick === 'description') return { ...out, description: 'Said.' };
    if (pick === 'order' && Array.isArray(out.anyOf)) return { ...out, anyOf: [...out.anyOf].reverse() };
    return pick === 'order' ? out : { [pick]: [out] };
  };
  return walk(s);
}

/** A value near what the schema takes: mostly right, sometimes at a limit or past it. */
function value(r, s, defs, depth = 0) {
  if (s === true || s === undefined || r.chance(0.06)) return r.pick(['x', 'xyz', '', 0, 1, 3, 2.5, true, null, [], ['x', 'x'], {}, { a: 'x' }]);
  if (s === false || depth > 8) return 'x';
  if (s.$ref) {
    const target = defs[s.$ref.split('/').pop()];
    return value(r, s.required ? { ...target, required: [...(target.required ?? []), ...s.required] } : target, defs, depth + 1);
  }
  if ('const' in s) return s.const;
  if (s.enum) return r.pick(s.enum);
  // A union or conditions beside fields of its own: the fields, mostly.
  if (s.properties && (s.anyOf || s.oneOf || s.allOf)) {
    const { anyOf: _a, oneOf: _o, allOf: _l, ...own } = s;
    return value(r, { ...own, required: [...(own.required ?? []), ...(r.chance(0.6) ? ['a'] : []), ...(r.chance(0.6) ? ['b'] : [])] }, defs, depth);
  }
  if (s.allOf) {
    const parts = s.allOf.map((p) => value(r, p, defs, depth + 1));
    return parts.every((p) => p && typeof p === 'object' && !Array.isArray(p)) ? Object.assign({}, ...parts) : parts[0];
  }
  const options = s.anyOf ?? s.oneOf;
  if (options) return value(r, r.pick(options), defs, depth + 1);
  const type = Array.isArray(s.type) ? r.pick(s.type) : s.type;
  if (type === 'null') return null;
  if (type === 'boolean') return r.chance(0.5);
  if (type === 'string') return r.pick([...WORDS, 'x'.repeat(s.minLength ?? 1), 'x'.repeat(Math.min(s.maxLength ?? 5, 9)), 'xy']);
  if (type === 'integer' || type === 'number') {
    const at = [s.minimum, s.exclusiveMinimum, s.maximum, s.exclusiveMaximum].filter((n) => n !== undefined);
    const n = at.length && r.chance(0.8) ? r.pick(at) + r.pick([0, 0, 1, -1, 2]) : r.pick([0, 1, 2, 4, 100, -100]);
    return type === 'number' && r.chance(0.3) ? n + 0.5 : n;
  }
  if (type === 'array') {
    const places = s.prefixItems ?? [];
    const n = r.pick([s.minItems ?? 0, s.maxItems ?? 4, 1, 2, places.length]);
    if (places.length) return Array.from({ length: Math.min(n, 5) }, (_, i) => value(r, places[i] ?? s.items, defs, depth + 1));
    const first = value(r, s.items, defs, depth + 1);
    return Array.from({ length: Math.min(n, 5) }, (_, i) => (i && r.chance(0.7) ? value(r, s.items, defs, depth + 1) : first));
  }
  const out = {};
  for (const [k, p] of Object.entries(s.properties ?? {})) if ((s.required ?? []).includes(k) || r.chance(0.5)) out[k] = value(r, p, defs, depth + 1);
  for (const k of s.required ?? []) if (!Object.hasOwn(out, k)) out[k] = 'x';
  for (const [k, p] of Object.entries(s.patternProperties ?? {})) if (r.chance(0.6)) out[r.pick(['a', 'b', 'k1', 'k2'].filter((n) => new RegExp(k).test(n)))] = value(r, p, defs, depth + 1);
  if (s.additionalProperties !== false && r.chance(0.4)) for (const k of ['k1', 'k2'].slice(0, r.int(1, 2))) out[k] = value(r, s.additionalProperties, defs, depth + 1);
  return out;
}

/** A definition with itself inside: a list, a tree, a group of leaves and groups. */
function holdsItself(r) {
  const self = { $ref: '#/$defs/F' };
  const o = object(r, 2);
  const next = r.pick([self, { anyOf: [self, { type: 'null' }] }, { type: 'array', items: self }, { type: 'array', items: { [r.pick(['anyOf', 'oneOf'])]: [leaf(r), self] } }]);
  const node = { ...o, properties: { ...(o.properties ?? {}), next } };
  return r.chance(0.2) ? { anyOf: [node, leaf(r)] } : node;
}

const menu = (schema, side = 'inputSchema') => ({ toolmenu: 1, server: {}, capturedAt: '', totalTokens: 1, tools: [{ name: 't', description: 'T.', inputSchema: { type: 'object' }, [side]: schema, tokens: 1 }] });

/** Ajv's 2020-12 has no draft-07 tuples: the same thing, as it writes them. */
function modern(node) {
  if (Array.isArray(node)) return node.map(modern);
  if (!node || typeof node !== 'object') return node;
  const out = Object.fromEntries(Object.entries(node).map(([k, v]) => [k, k === 'enum' || k === 'const' ? v : modern(v)]));
  if (!Array.isArray(out.items)) return out;
  const { items, additionalItems, ...rest } = out;
  return { ...rest, prefixItems: items, ...(additionalItems === undefined ? {} : { items: additionalItems }) };
}

/** A schema's fields, types and listed values: no limits, no conditions, any further field. */
const LIMITS = new Set(['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'minLength', 'maxLength', 'pattern', 'minItems', 'maxItems', 'uniqueItems', 'minProperties', 'maxProperties', 'if', 'then', 'else']);
function shape(node) {
  if (Array.isArray(node)) return node.map(shape);
  if (!node || typeof node !== 'object') return node;
  const out = {};
  for (const [k, v] of Object.entries(node)) {
    if (k === 'enum' || k === 'const' || k === 'required') out[k] = v;
    else if (['properties', '$defs', 'patternProperties'].includes(k)) out[k] = Object.fromEntries(Object.entries(v).map(([n, s]) => [n, shape(s)]));
    else if (!LIMITS.has(k) && !(v === false && ['additionalProperties', 'items'].includes(k))) out[k === 'oneOf' ? 'anyOf' : k] = shape(v);
  }
  return out;
}

/**
 * One random pair: what diff said, and a call that worked and now fails, if one was found.
 * `wild`: the rarer shapes too, and a new parameter beside the change, so a change diff
 * says nothing of shows. `respell`: the new schema is the old one written another way;
 * `nullable`: and each parameter takes null too. `results`: they're output schemas, where
 * what breaks is a result the new one allows and the old one ruled out (`reshaped`: by its
 * fields, types or listed values, whatever the limits).
 */
export function trial(seed, tries = 60, { wild = false, respell = false, nullable = false, results = false } = {}) {
  const r = Object.assign(random(seed), { wild });
  const root = (props) => ({ type: 'object', properties: props, required: ['p'], $defs: { D: leaf(r), E: object(r, 2), ...(wild ? { F: holdsItself(r) } : {}) } });
  const before = root({ p: schema(r), q: leaf(r) });
  const after = respell ? respelled(r, before) : edited(r, before);
  // Taking null as well refuses nothing.
  if (nullable) for (const p of ['p', 'q']) after.properties[p] = r.chance(0.5) ? { anyOf: [after.properties[p], { type: 'null' }], default: null } : { anyOf: [{ type: 'null' }, after.properties[p]] };
  if (wild) after.properties.extra = {};
  // ownProperties: a parameter named constructor isn't the one every object inherits.
  const ajv = new Ajv({ ownProperties: true, strict: false, validateFormats: false, logger: false });
  const [was, now] = [ajv.compile(before), ajv.compile(modern(after))];
  const were = results ? ajv.compile(shape(before)) : undefined;
  let broken;
  let reshaped;
  for (let i = 0; i < tries && (results ? reshaped : broken) === undefined; i++) {
    const v = value(r, i % 4 === 3 ? after : before, before.$defs);
    if (results ? now(v) && !was(v) : was(v) && !now(v)) broken ??= v;
    if (results && now(v) && !were(v)) reshaped = v;
  }
  const d = results ? diffMenus(menu(before, 'outputSchema'), menu(after, 'outputSchema')) : diffMenus(menu(before), menu(after));
  const breaking = d.findings.filter((f) => f.class === 'breaking');
  // Not the last resort, said where nothing else was: here that's a miss.
  const review = d.findings.some((f) => f.rule === 'diff/schema-other' && !/in a way toolmenu doesn't classify/.test(f.message));
  return { before, after, broken, reshaped, breaking, review, findings: d.findings };
}
