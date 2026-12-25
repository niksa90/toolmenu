// Mutation testing for diff: edit a real schema at every position diff compares,
// and check that what diff says matches the edit. The edits and what each must
// produce:
//
//   enum-narrowed       drop a value              → only diff/enum-narrowed, major
//   enum-widened        add a value               → only diff/enum-widened, minor
//   type-changed        string ↔ boolean …        → only diff/param-type, major
//   made-required       an optional field         → only diff/param-required, major
//   property-removed    a required field          → only diff/param-removed, major
//   property-added      a new optional field      → only diff/param-added, minor (beside a "review it"
//                       where the object described no field, and took any value under that name)
//   properties-opened   additionalProperties: false removed → only diff/properties-opened, minor
//   properties-closed   additionalProperties: false added   → only diff/properties-closed, major
//   option-removed      one union option          → only diff/param-type, major
//   literal-removed     one of a union of literals → only diff/enum-narrowed, major
//   options-reordered   a union's options         → nothing
//   bound-tightened     a limit moved in, or added → only diff/constraint-tightened, major
//   bound-relaxed       a limit dropped           → only diff/constraint-relaxed, minor
//   wrapped-in-allof    X written allOf: [X]      → only diff/schema-equivalent
//   moved-to-defs       a block into $defs + $ref → only diff/schema-equivalent
//   description-changed a field's description     → only diff/description, patch
//
// "Only": no other rule, no "review it" (diff/schema-other), and one finding: an
// edit to a definition shared by five places is one finding that lists the five,
// the same kind everywhere it's reached, however deep. And whatever the edit, a
// schema that accepts something different never gets no findings at all.

import { diffMenus, resolveRefs } from '../dist/diff.js';
import { canonical } from '../dist/compare.js';
import { buildMenu } from '../dist/menu.js';

/** Keywords whose subschemas diff compares field by field. Below any other keyword it doesn't. */
const MAP_KEYWORDS = new Set(['properties', '$defs', 'definitions']);
const LIST_KEYWORDS = new Set(['anyOf', 'oneOf']);

/**
 * Every schema node diff compares, as a JSON pointer (array of keys) from the
 * tool's inputSchema. Stops at keywords diff doesn't classify
 * (additionalProperties, allOf, not, if/then/else…), and at $refs (their targets
 * are visited as $defs entries).
 */
export function sites(schema) {
  const out = [];
  const visit = (node, ptr) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    out.push({ ptr, node });
    for (const [k, v] of Object.entries(node)) {
      if (MAP_KEYWORDS.has(k) && v && typeof v === 'object') for (const [name, s] of Object.entries(v)) visit(s, [...ptr, k, name]);
      else if (LIST_KEYWORDS.has(k) && Array.isArray(v)) v.forEach((s, i) => visit(s, [...ptr, k, i]));
      else if (k === 'items' && v && typeof v === 'object' && !Array.isArray(v)) visit(v, [...ptr, k]);
    }
  };
  visit(schema, []);
  return out;
}

const get = (root, ptr) => ptr.reduce((n, k) => n?.[k], root);
const clone = (v) => structuredClone(v);
/** The value a discriminator fixes: a field like this names a union option, it isn't one to mutate. */
const fixed = (s) => s && ('const' in s || (Array.isArray(s.enum) && s.enum.length === 1));
const PRIMITIVE = { string: 'boolean', boolean: 'string', integer: 'string', number: 'string' };

/** Each mutation: where it applies, how it edits a copy of the node, and what diff may say. */
export const MUTATIONS = {
  'enum-narrowed': {
    applies: (n) => Array.isArray(n.enum) && n.enum.length >= 2 && !('const' in n),
    edit: (n) => void n.enum.pop(),
    rules: ['diff/enum-narrowed'],
    bump: 'major',
  },
  'enum-widened': {
    applies: (n) => Array.isArray(n.enum) && n.enum.length >= 2 && n.enum.every((v) => typeof v === 'string') && !('const' in n),
    edit: (n) => void n.enum.push('__mutation__'),
    rules: ['diff/enum-widened'],
    bump: 'minor',
  },
  'type-changed': {
    // Not an option whose type another option also has: changing it leaves that
    // type accepted, a widening, not a narrowing (Notion's children items).
    applies: (n, ptr, root) => typeof n.type === 'string' && n.type in PRIMITIVE && !n.enum && !('const' in n) && !n.anyOf && !n.oneOf && !typeElsewhere(n, ptr, root),
    edit: (n) => void (n.type = PRIMITIVE[n.type]),
    rules: ['diff/param-type'],
    bump: 'major',
  },
  'made-required': {
    applies: (n) => optionalFields(n).length > 0,
    edit: (n) => void (n.required = [...(n.required ?? []), optionalFields(n)[0]]),
    rules: ['diff/param-required'],
    bump: 'major',
  },
  'property-removed': {
    applies: (n) => requiredFields(n).length > 0,
    edit: (n) => {
      const p = requiredFields(n)[0];
      delete n.properties[p];
      n.required = n.required.filter((r) => r !== p);
    },
    rules: ['diff/param-removed'],
    bump: 'major',
  },
  'properties-opened': {
    applies: (n) => isObject(n) && n.additionalProperties === false,
    edit: (n) => void delete n.additionalProperties,
    rules: ['diff/properties-opened'],
    bump: 'minor',
  },
  'properties-closed': {
    applies: (n) => isObject(n) && n.additionalProperties === undefined,
    edit: (n) => void (n.additionalProperties = false),
    rules: ['diff/properties-closed'],
    bump: 'major',
  },
  'property-added': {
    applies: (n) => isObject(n),
    edit: (n) => void (n.properties.__mutation__ = { type: 'string' }),
    beside: (n) => (Object.keys(n.properties).length === 0 && n.additionalProperties !== false ? ['diff/schema-other'] : []),
    rules: ['diff/param-added'],
    bump: 'minor',
  },
  'literal-removed': {
    applies: (n) => distinctOptions(n) >= 3 && options(n).every(literal),
    edit: (n) => void options(n).pop(),
    rules: ['diff/enum-narrowed'],
    bump: 'major',
  },
  'bound-tightened': {
    applies: (n, ptr, root) => bounded(n) !== undefined && !typeElsewhere(n, ptr, root),
    edit: (n) => {
      const [, hi] = bounded(n);
      // 1,000 characters tightens nothing where a pattern or a format already says how long.
      n[hi] = typeof n[hi] === 'number' ? n[hi] - 1 : n.pattern || n.format ? 3 : 1000;
    },
    rules: ['diff/constraint-tightened'],
    bump: 'major',
  },
  'bound-relaxed': {
    applies: (n, ptr, root) => bounded(n) !== undefined && !typeElsewhere(n, ptr, root) && typeof n[bounded(n)[1]] === 'number' && n[bounded(n)[1]] !== Number.MAX_SAFE_INTEGER,
    edit: (n) => void delete n[bounded(n)[1]],
    rules: ['diff/constraint-relaxed'],
    bump: 'minor',
  },
  'wrapped-in-allof': {
    applies: (n, ptr) => ptr.length > 0 && typeof n.type === 'string' && !('allOf' in n) && ptr.at(-2) === 'properties',
    edit: (n) => {
      const inner = { ...n };
      for (const k of Object.keys(n)) delete n[k];
      n.allOf = [inner];
      if (inner.description !== undefined) {
        n.description = inner.description;
        delete inner.description;
      }
    },
    rules: ['diff/schema-equivalent'],
    bump: 'patch',
  },
  'option-removed': {
    // Two literals left as one, and literals beside others, are literal-removed's.
    applies: (n) => distinctOptions(n) >= 2 && !options(n).every(literal),
    edit: (n) => void options(n).pop(),
    rules: ['diff/param-type'],
    bump: 'major',
  },
  'options-reordered': {
    applies: (n) => distinctOptions(n) >= 2,
    edit: (n) => void options(n).reverse(),
    rules: [],
    bump: 'none',
  },
  'moved-to-defs': {
    applies: (n, ptr) => ptr.length > 0 && isObject(n) && !JSON.stringify(n).includes('"$ref"'),
    edit: null, // needs the root: see mutate()
    rules: ['diff/schema-equivalent'],
    bump: 'patch',
  },
  'description-changed': {
    applies: (n, ptr) => ptr.length > 0 && typeof n.description === 'string' && n.description.length > 0,
    edit: (n) => void (n.description += ' (mutated)'),
    rules: ['diff/description'],
    bump: 'patch',
  },
};

/** Is `n` a union option whose type another option of the same union has too? */
function typeElsewhere(n, ptr, root) {
  const [list, i] = [ptr.at(-2), ptr.at(-1)];
  if (!root || (list !== 'anyOf' && list !== 'oneOf')) return false;
  const siblings = get(root, ptr.slice(0, -1)) ?? [];
  return siblings.some((o, j) => j !== i && o && o.type === n.type);
}

function isObject(n) {
  return n.properties && typeof n.properties === 'object' && !Array.isArray(n.properties);
}
function optionalFields(n) {
  if (!isObject(n)) return [];
  const req = new Set(n.required ?? []);
  return Object.keys(n.properties).filter((p) => !req.has(p) && !fixed(n.properties[p]));
}
function requiredFields(n) {
  if (!isObject(n)) return [];
  return (n.required ?? []).filter((p) => p in n.properties && !fixed(n.properties[p]));
}
const literal = (o) => o && typeof o === 'object' && ('const' in o || Array.isArray(o.enum));
/** The upper limit a plain value has or could have. Not where another option of a union may take what it turns away. */
function bounded(n) {
  if (Array.isArray(n.enum) || 'const' in n || n.anyOf || n.oneOf) return undefined;
  if (n.type === 'string') return ['minLength', 'maxLength'];
  if (n.type === 'array') return ['minItems', 'maxItems'];
  if ((n.type === 'integer' || n.type === 'number') && n.exclusiveMaximum === undefined) return ['minimum', 'maximum'];
  return undefined;
}
function options(n) {
  return n.anyOf ?? n.oneOf;
}
function distinctOptions(n) {
  const o = options(n);
  return Array.isArray(o) ? new Set(o.map((x) => canonical(x))).size === o.length && o.length : 0;
}

/** The tool with `kind` applied at `ptr`, or undefined when it doesn't apply there. */
export function mutate(tool, ptr, kind) {
  const m = MUTATIONS[kind];
  const node = get(tool.inputSchema, ptr);
  if (!node || !m.applies(node, ptr, tool.inputSchema)) return undefined;
  const next = clone(tool);
  if (kind === 'moved-to-defs') {
    const root = next.inputSchema;
    const parent = get(root, ptr.slice(0, -1));
    root.$defs = { ...(root.$defs ?? {}), __moved__: clone(node) };
    parent[ptr[ptr.length - 1]] = { $ref: '#/$defs/__moved__' };
    return next;
  }
  m.edit(get(next.inputSchema, ptr));
  return next;
}

/** Unions inside one that also takes any object ({type: object, additionalProperties: true}): what a typed option beside it loses, no call does. */
const ANY_OBJECT_BESIDE = new RegExp(
  '^(API-patch-block-children/\\$defs/(blockObject|paragraphBlock|bulletedListItemBlock|richText)Request' +
    '|API-create-a-comment/properties/rich_text/items/anyOf/0' +
    '|API-query-data-source/\\$defs/sortObject' +
    '|API-(update|create)-a-data-source/\\$defs/richTextRequest' +
    // MongoDB's pipeline: a $vectorSearch stage, or any other.
    '|(aggregate|explain|export)/.*properties/pipeline/items/anyOf/0)(/|$)',
);

/**
 * What diff says about one mutation, and whether that's what it should say. The
 * expectation is relaxed only where the edit can't be seen: an unused $defs entry
 * (the expanded schemas are equal).
 */
export function check(tool, ptr, kind) {
  const next = mutate(tool, ptr, kind);
  if (!next) return undefined;
  const m = MUTATIONS[kind];
  const node = get(tool.inputSchema, ptr);
  const d = diffMenus(buildMenu([tool], {}), buildMenu([next], {}));
  const rules = [...new Set(d.findings.map((f) => f.rule))].sort();
  const invisible = canonical(resolveRefs(tool.inputSchema)) === canonical(resolveRefs(next.inputSchema));
  const problems = [];
  if (invisible) {
    // An edit nothing refers to changes no accepted input: at most the notice.
    if (rules.some((r) => r !== 'diff/schema-equivalent')) problems.push(`an unreferenced edit gave ${rules.join(', ')}`);
  } else if (m.bump === 'major' && ANY_OBJECT_BESIDE.test(`${tool.name}/${ptr.join('/')}`)) {
    if (d.findings.some((f) => f.class === 'breaking') || !d.findings.some((f) => f.rule === 'diff/schema-other' && /takes any object/.test(f.message))) problems.push(`nothing is lost, and it said ${rules.join(', ')}`);
  } else {
    // Without its one field the option takes any object, so the oneOf refuses what its others take: said as well.
    const overlaps = kind === 'property-removed' && `${tool.name}/${ptr.join('/')}` === 'API-post-page/$defs/pageIdParentRequest' ? ['diff/schema-other'] : [];
    const beside = [...(m.beside?.(node) ?? []), ...overlaps];
    const unexpected = rules.filter((r) => !m.rules.includes(r) && !beside.includes(r));
    if (unexpected.length) problems.push(`unexpected ${unexpected.join(', ')}`);
    for (const r of m.rules) if (!rules.includes(r)) problems.push(`missing ${r}`);
    // One edit is one finding, however many places reach it through a shared
    // definition (those are listed in the finding, not repeated as findings).
    if (m.rules.length && d.findings.filter((f) => !beside.includes(f.rule)).length > 1) problems.push(`${d.findings.length} findings for one edit`);
    if (m.rules.length && d.suggestedBump !== m.bump) problems.push(`bump ${d.suggestedBump}, expected ${m.bump}`);
    if (!m.rules.length && d.findings.length) problems.push(`findings on a change that accepts the same: ${rules.join(', ')}`);
  }
  return { problems, rules, bump: d.suggestedBump, findings: d.findings, invisible };
}

/**
 * Up to `perKind` sites per tool and mutation kind, spread over the schema
 * (every site when perKind is Infinity), checked. Returns every mismatch.
 */
export function run(menu, { perKind = 6 } = {}) {
  const failures = [];
  let checked = 0;
  for (const tool of menu.tools) {
    const all = sites(tool.inputSchema);
    for (const kind of Object.keys(MUTATIONS)) {
      const applicable = all.filter((s) => MUTATIONS[kind].applies(s.node, s.ptr, tool.inputSchema));
      const step = Math.max(1, Math.ceil(applicable.length / perKind));
      for (let i = 0; i < applicable.length; i += step) {
        const r = check(tool, applicable[i].ptr, kind);
        if (!r) continue;
        checked++;
        if (r.problems.length) {
          failures.push({ tool: tool.name, kind, at: '/' + applicable[i].ptr.join('/'), problems: r.problems, messages: r.findings.map((f) => `${f.severity} ${f.rule}: ${f.message.slice(0, 160)}`) });
        }
      }
    }
  }
  return { checked, failures };
}
