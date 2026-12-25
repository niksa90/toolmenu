/*
 * Two spellings schema generators switch between, written one way: `allOf` around
 * parts that don't conflict, and a union of literals. What a schema accepts stays the
 * same; diff compares the result, and session --auto reads arguments from it.
 */

type Node = Record<string, unknown>;

/** Keywords whose value is data, not a schema: nothing inside is a keyword. */
export const DATA_KEYWORDS = new Set(['default', 'enum', 'const', 'examples', 'x-google-enum-descriptions']);

/**
 * Keywords that are text about a value and limit nothing. x-google-enum-descriptions is
 * how Google's hosted servers say what each enum value means.
 */
export const DESCRIPTIVE = new Set(['description', 'title', 'examples', '$comment', 'x-google-enum-descriptions']);

/** Does a keyword only say something about the value: text, a label (x-…), that it's deprecated? */
export function limitsNothing(key: string): boolean {
  return DESCRIPTIVE.has(key) || LABELS.has(key) || key.startsWith('x-');
}
const LABELS = new Set(['deprecated', 'readOnly', 'writeOnly']);

/** The outermost of these wins in a merge. */
const TEXT = new Set([...DESCRIPTIVE, 'default']);

/** Keywords that read their neighbours (additionalProperties sees only the properties next to it), with what they read. */
const NEIGHBOURS: [string, string[]][] = [
  ['additionalProperties', ['properties', 'patternProperties']],
  ['items', ['prefixItems']],
  ['additionalItems', ['items']],
  ['contains', ['minContains', 'maxContains']],
  ['if', ['then', 'else']],
];

/** These see into an allOf beside them, but not out of a part they stand in. */
const UNEVALUATED = ['unevaluatedProperties', 'unevaluatedItems'];

/**
 * A $ref's target with the keywords beside the $ref: both hold. The text beside it wins. What
 * both say, or what one reads of the other's, is an allOf of the two (mergeAllOf folds it).
 */
export function refMerged(target: Node, beside: Node): Node {
  const clash = Object.keys(beside).some((k) => k in target && !TEXT.has(k) && !limitsNothing(k) && !same(beside[k], target[k]));
  const reads = (a: Node, b: Node) => NEIGHBOURS.some(([key, near]) => key in a && near.some((n) => n in b));
  if (clash || reads(target, beside) || reads(beside, target)) {
    const { default: value, ...rest } = target;
    return { ...beside, ...('default' in target && !('default' in beside) ? { default: value } : {}), allOf: [...(Array.isArray(beside.allOf) ? beside.allOf : []), rest] };
  }
  return { ...target, ...beside, ...('description' in target && 'description' in beside ? { description: joinText(beside.description, target.description) } : {}) };
}

/** Two texts about one thing, the outer first: an agent reads both. */
export function joinText(outer: unknown, inner: unknown): unknown {
  if (typeof outer !== 'string' || typeof inner !== 'string') return outer ?? inner;
  return outer.includes(inner) ? outer : inner.includes(outer) ? inner : `${outer} ${inner}`;
}

/** The names a schema requires. Draft-03 wrote `required: true` on the field itself: no names. */
export function requiredNames(schema: { required?: unknown } | undefined): string[] {
  return Array.isArray(schema?.required) ? (schema.required as string[]) : [];
}

const isObject = (v: unknown): v is Node => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** One keyword said twice, as one that asks for both: the tighter limit, the types or values in both lists. Undefined when it can't be. */
function both(k: string, a: unknown, b: unknown): unknown {
  if (/^(min|exclusiveMin)/.test(k) && typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  if (/^(max|exclusiveMax)/.test(k) && typeof a === 'number' && typeof b === 'number') return Math.min(a, b);
  if (k === 'uniqueItems' && typeof a === 'boolean' && typeof b === 'boolean') return a || b;
  const list = (v: unknown) => (Array.isArray(v) ? v : [v]);
  if (k === 'type') {
    const has = (l: unknown[], t: unknown) => l.includes(t) || (t === 'integer' && l.includes('number'));
    const types = [...new Set([...list(a).filter((t) => has(list(b), t)), ...list(b).filter((t) => has(list(a), t))])];
    return types.length > 1 ? types : types[0];
  }
  if (k === 'enum' && Array.isArray(a) && Array.isArray(b)) {
    const values = a.filter((v) => b.some((x) => same(v, x)));
    return values.length ? values : undefined;
  }
  return undefined;
}

/**
 * `allOf` folded into the node when every part can be: no keyword said twice with two
 * values that don't come down to one (limits, types and lists do, required lists are joined,
 * properties with different names too), and none separated from a keyword it reads. Otherwise the node as it is.
 */
export function mergeAllOf(node: Node): Node {
  const parts = node.allOf;
  if (!Array.isArray(parts) || parts.length === 0 || !parts.every(isObject)) return node;
  const { allOf: _allOf, ...own } = node;
  const all = [own, ...(parts as Node[])];
  if (all.slice(1).some((p) => '$id' in p || '$anchor' in p)) return node;
  // A $ref left unexpanded says something this can't see: only next to text.
  if (all.some((p) => '$ref' in p) && all.some((p) => !('$ref' in p) && Object.keys(p).some((k) => !TEXT.has(k)))) return node;
  for (const [key, reads] of NEIGHBOURS) {
    const holders = all.filter((p) => key in p);
    if (holders.length && all.some((p) => !holders.includes(p) && reads.some((r) => r in p))) return node;
    if (holders.length > 1 && holders.some((p) => reads.some((r) => r in p))) return node;
  }
  if ((parts as Node[]).some((p) => UNEVALUATED.some((k) => k in p)) && all.filter((p) => Object.keys(p).some((k) => !TEXT.has(k))).length > 1) return node;
  const out: Node = { ...own };
  for (const part of parts as Node[]) {
    for (const [k, v] of Object.entries(part)) {
      if (!Object.hasOwn(out, k)) out[k] = v;
      else if (k === 'description') out[k] = joinText(out[k], v);
      else if (limitsNothing(k) || same(out[k], v)) continue;
      else if (k === 'required' && Array.isArray(v) && Array.isArray(out[k])) out[k] = [...new Set([...(out[k] as unknown[]), ...v])];
      else if (k === 'properties' && isObject(v) && isObject(out[k])) {
        const mine = out[k] as Node;
        const shared = Object.keys(v).filter((p) => Object.hasOwn(mine, p) && !same(mine[p], v[p]));
        if (!shared.every((p) => isObject(mine[p]) && isObject(v[p]))) return node;
        // Said in both: what each asks for holds.
        const fields = shared.map((p) => [p, mergeAllOf({ allOf: [mine[p], v[p]] })] as const);
        if (fields.some(([, f]) => 'allOf' in f)) return node;
        out[k] = { ...mine, ...v, ...Object.fromEntries(fields) };
      } else {
        const one = both(k, out[k], v);
        if (one === undefined) return node;
        out[k] = one;
      }
    }
  }
  // Two unions, or a union and a type or a list of values, are read as one schema only where they were written as one.
  const unions = ['anyOf', 'oneOf'].filter((k) => k in out);
  if (unions.length && [...unions, ...['type', 'enum', 'const'].filter((k) => k in out)].length > 1 && !all.some((p) => ['anyOf', 'oneOf', 'type', 'enum', 'const'].every((k) => k in p || !(k in out)))) return node;
  return out;
}

/** What makes a part of an allOf more than limits of its own: a rule or a choice stays a part. */
const NOT_PLAIN = ['if', 'then', 'else', 'anyOf', 'oneOf', 'allOf', 'not', '$ref', '$id', '$anchor', '$dynamicRef', '$dynamicAnchor', ...UNEVALUATED];

/**
 * An allOf that can't be folded whole (two if/then rules), with the parts that only list
 * fields and limits folded into the node: a field's maximum reads the same written on the
 * field or in a part beside the rules.
 */
export function mergePlainParts(node: Node): Node {
  if (!Array.isArray(node.allOf) || !node.allOf.every(isObject)) return node;
  const { allOf, ...own } = node;
  let out: Node = own;
  const left: Node[] = [];
  for (const part of allOf as Node[]) {
    const folded = NOT_PLAIN.some((k) => k in part) ? undefined : mergeAllOf({ ...out, allOf: [part] });
    if (folded && !('allOf' in folded)) out = folded;
    else left.push(part);
  }
  if (left.length === allOf.length) return node;
  return left.length ? { ...out, allOf: left } : out;
}

/** anyOf or oneOf with one option, which is that option. Not next to a type: `type: object, anyOf: [{required}]` reads as one union. */
export function onlyOption(node: Node): Node {
  const key = Array.isArray(node.anyOf) ? 'anyOf' : 'oneOf';
  const options = node[key];
  if (!Array.isArray(options) || options.length !== 1 || !isObject(options[0]) || 'allOf' in node) return node;
  // Its own text stays its own: a union that lost its other options didn't change its description.
  if ('description' in options[0]) return node;
  const { [key]: _o, ...rest } = node;
  // Only a label beside it, however the option is written.
  if (Object.keys(rest).every(limitsNothing)) return { ...options[0], ...rest };
  const out = mergeAllOf({ ...rest, allOf: options });
  return 'allOf' in out ? node : out;
}

const typeOfValue = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v);
/** The type or types a list of values has: 1 and 2.5 together are numbers. */
function typesOfValues(values: unknown[]): string | string[] {
  const types = new Set(values.map(typeOfValue));
  if (types.has('number')) types.delete('integer');
  return types.size === 1 ? [...types][0] : [...types];
}

/** A const or enum with no type, with the type its values have: {const: "a"} takes what {type: "string", const: "a"} does. */
export function typedLiteral(node: Node): Node {
  if (node.type !== undefined || 'anyOf' in node || 'oneOf' in node || '$ref' in node) return node;
  const values = 'const' in node ? [node.const] : Array.isArray(node.enum) && node.enum.length ? node.enum : undefined;
  return values ? { type: typesOfValues(values), ...node } : node;
}

const LITERAL_KEYS = new Set(['type', 'const', 'enum', 'title', 'description']);

/**
 * anyOf/oneOf whose options are each a literal (a const or an enum) as one enum. The
 * options' titles and descriptions join the node's description: agents read them.
 */
export function literalUnion(node: Node): Node {
  const key = Array.isArray(node.anyOf) ? 'anyOf' : 'oneOf';
  const options = node[key];
  if (!Array.isArray(options) || options.length < 2 || 'enum' in node || 'const' in node || ('anyOf' in node && 'oneOf' in node)) return node;
  const values: unknown[] = [];
  const texts: string[] = [];
  for (const o of options) {
    if (!isObject(o) || !Object.keys(o).every((k) => LITERAL_KEYS.has(k) || (k === 'default' && !('default' in node)) || (limitsNothing(k) && k !== 'x-mcp-header'))) return node;
    const own = 'const' in o ? [o.const] : Array.isArray(o.enum) ? o.enum : undefined;
    if (!own || ('const' in o && 'enum' in o)) return node;
    // A type its values don't have rejects them: leave that alone.
    const types = o.type === undefined ? undefined : Array.isArray(o.type) ? o.type : [o.type];
    if (types && !own.every((v) => types.includes(typeOfValue(v)) || (typeOfValue(v) === 'integer' && types.includes('number')))) return node;
    values.push(...own);
    const labels = Object.entries(o).filter(([k, v]) => !LITERAL_KEYS.has(k) && k !== 'default' && v !== false).map(([k, v]) => (v === true ? k : `${k} ${JSON.stringify(v)}`));
    const text = [o.title, o.description, ...labels].filter((t): t is string => typeof t === 'string' && t !== '').join(': ');
    if (text) texts.push(`${own.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(', ')}: ${text}`);
  }
  // oneOf takes a value exactly one option has: a repeated one is refused.
  const distinct = new Set(values.map((v) => JSON.stringify(v)));
  if (distinct.size !== values.length && key === 'oneOf') return node;
  // A default on an option is the parameter's. Two of them say nothing one place can.
  const defaults = options.filter((o: Node) => 'default' in o) as Node[];
  if (defaults.length > 1) return node;
  const { [key]: _options, ...rest } = node;
  if (defaults.length) rest.default = defaults[0].default;
  const unique = [...distinct].map((v) => JSON.parse(v) as unknown);
  const description = [...(typeof node.description === 'string' ? [node.description] : []), ...texts].join(' ');
  return { ...rest, ...(node.type === undefined ? { type: typesOfValues(unique) } : {}), enum: unique, ...(description ? { description } : {}) };
}

/**
 * A tuple whose places all take the same and that takes nothing past them, as a list of
 * that many at most: [name, value] written as two string prefixItems and `items: false`
 * (draft-07: two items and `additionalItems: false`) is a list of strings, maxItems 2.
 */
export function uniformTuple(node: Node): Node {
  const old = Array.isArray(node.items);
  const places = (old ? node.items : node.prefixItems) as unknown;
  if (!Array.isArray(places) || places.length === 0 || (old && 'prefixItems' in node)) return node;
  const bare = (p: unknown) => (isObject(p) ? Object.fromEntries(Object.entries(p).filter(([k]) => !TEXT.has(k))) : p);
  if (!isObject(places[0]) || !places.every((p) => same(bare(p), bare(places[0])))) return node;
  const most = typeof node.maxItems === 'number' ? node.maxItems : Infinity;
  const closed = takesNone(old ? node.additionalItems : node.items);
  if (!closed && most > places.length) return node;
  // A default of its own per place would be lost.
  if (!places.every((p) => same((p as Node).default, (places[0] as Node).default))) return node;
  const { prefixItems: _p, items: _i, additionalItems: _a, ...rest } = node;
  const maxItems = Math.min(most, places.length);
  if (places.every((p) => same(p, places[0]))) return { ...rest, items: places[0], maxItems };
  // What each place means ([longitude, latitude]) joins the list's own text.
  const texts = (places as Node[]).map((p, i) => [`item ${i + 1}`, [p.title, p.description].filter((t) => typeof t === 'string' && t !== '').join(': ')]).filter(([, t]) => t);
  const description = [...(typeof node.description === 'string' ? [node.description] : []), ...texts.map((t) => t.join(': '))].join('; ');
  const { default: d } = places[0] as Node;
  return { ...rest, items: { ...(bare(places[0]) as Node), ...(d === undefined ? {} : { default: d }) }, maxItems, ...(description ? { description } : {}) };
}

/** `false`, as a boolean or written as a schema. */
export const takesNone = (v: unknown) => v === false || (isObject(v) && same(v, { not: {} }));

/** Draft-07's tuple (a list under `items`, `additionalItems` for the rest) as 2020-12's. */
export function tuple(node: Node): Node {
  if (!Array.isArray(node.items) || 'prefixItems' in node) return node;
  const { items, additionalItems, ...rest } = node;
  return { ...rest, prefixItems: items, ...(additionalItems === undefined ? {} : { items: additionalItems }) };
}

const TYPES = ['array', 'boolean', 'null', 'number', 'object', 'string'];

/**
 * All six types, as a list or as an anyOf/oneOf of plain ones, is no limit at all
 * (Apify's request body): written with no type.
 */
export function everyType(node: Node): Node {
  if (Array.isArray(node.type)) {
    if (!TYPES.every((t) => (node.type as unknown[]).includes(t))) return node;
    const { type: _t, ...rest } = node;
    return rest;
  }
  const key = Array.isArray(node.anyOf) ? 'anyOf' : 'oneOf';
  const options = node[key];
  if (!Array.isArray(options) || node.type !== undefined || ('anyOf' in node && 'oneOf' in node)) return node;
  const empty = (v: unknown) => isObject(v) && Object.keys(v).length === 0;
  // An option with text of its own, or anything besides a type, stays as it is.
  const types = options.map((o) => (isObject(o) && Object.entries(o).every(([k, v]) => k === 'type' || ((k === 'items' || k === 'properties') && empty(v))) ? o.type : undefined));
  if (!TYPES.every((t) => types.includes(t))) return node;
  // A oneOf refuses what two options take: exactly the six, and no integer beside number.
  if (key === 'oneOf' && options.length !== TYPES.length) return node;
  const { [key]: _o, ...rest } = node;
  return rest;
}
