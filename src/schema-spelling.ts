/*
 * Two spellings schema generators switch between, written one way: `allOf` around
 * parts that don't conflict, and a union of literals. What a schema accepts stays the
 * same; diff compares the result, and session --auto reads arguments from it.
 */

type Node = Record<string, unknown>;

/** Keywords whose value is data, not a schema: nothing inside is a keyword. */
export const DATA_KEYWORDS = new Set(['default', 'enum', 'const', 'examples']);

/** Keywords that describe a value and limit nothing: the outermost one wins in a merge. */
const TEXT = new Set(['description', 'title', 'examples', '$comment', 'default']);

/** Keywords that read their neighbours (additionalProperties sees only the properties next to it), with what they read. */
const NEIGHBOURS: [string, string[]][] = [
  ['additionalProperties', ['properties', 'patternProperties']],
  ['items', ['prefixItems']],
  ['additionalItems', ['items']],
  ['contains', ['minContains', 'maxContains']],
  ['if', ['then', 'else']],
];

const isObject = (v: unknown): v is Node => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * `allOf` folded into the node when every part can be: no keyword said twice with two
 * values (required lists are joined, properties with different names too), and none
 * separated from a keyword it reads. Otherwise the node as it is.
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
  const out: Node = { ...own };
  for (const part of parts as Node[]) {
    for (const [k, v] of Object.entries(part)) {
      if (!Object.hasOwn(out, k)) out[k] = v;
      else if (TEXT.has(k) || same(out[k], v)) continue;
      else if (k === 'required' && Array.isArray(v) && Array.isArray(out[k])) out[k] = [...new Set([...(out[k] as unknown[]), ...v])];
      else if (k === 'properties' && isObject(v) && isObject(out[k])) {
        const mine = out[k] as Node;
        if (Object.keys(v).some((p) => Object.hasOwn(mine, p) && !same(mine[p], v[p]))) return node;
        out[k] = { ...mine, ...v };
      } else return node;
    }
  }
  return out;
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
    if (!isObject(o) || !Object.keys(o).every((k) => LITERAL_KEYS.has(k))) return node;
    const own = 'const' in o ? [o.const] : Array.isArray(o.enum) ? o.enum : undefined;
    if (!own || ('const' in o && 'enum' in o)) return node;
    // A type its values don't have rejects them: leave that alone.
    const types = o.type === undefined ? undefined : Array.isArray(o.type) ? o.type : [o.type];
    if (types && !own.every((v) => types.includes(typeOfValue(v)) || (typeOfValue(v) === 'integer' && types.includes('number')))) return node;
    values.push(...own);
    const text = [o.title, o.description].filter((t): t is string => typeof t === 'string' && t !== '').join(': ');
    if (text) texts.push(`${own.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(', ')}: ${text}`);
  }
  // oneOf takes a value exactly one option has: a repeated one is refused.
  const distinct = new Set(values.map((v) => JSON.stringify(v)));
  if (distinct.size !== values.length && key === 'oneOf') return node;
  const { [key]: _options, ...rest } = node;
  const unique = [...distinct].map((v) => JSON.parse(v) as unknown);
  const description = [...(typeof node.description === 'string' ? [node.description] : []), ...texts].join(' ');
  return { ...rest, ...(node.type === undefined ? { type: typesOfValues(unique) } : {}), enum: unique, ...(description ? { description } : {}) };
}
