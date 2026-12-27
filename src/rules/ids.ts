import { requiredNames } from '../schema-spelling.js';
import type { JsonSchema, MenuTool } from '../types.js';
import { COLLECTION_VERBS, LOOKUP_VERBS, VERBS, article, commonWords, nouns, singular, words } from '../words.js';
import { kept, type Rule, type RuleFinding } from './rule.js';

interface IdParam {
  param: string;
  /** Which kind of thing it identifies (singular noun), when we can tell. */
  kind?: string;
}

// form_id, form-id, formId, formID. Not uid or paid: the suffix needs a boundary.
// Not "key" either: in real menus it's as often a keyboard key as an identifier.
const ID_SUFFIX = /^(.+?)[_-](id|ids|uuid|uuids)$/i;
// UUID before ID: viewUUID is a view's ID, not a viewUU's.
const CAMEL_ID = /^([a-z][a-zA-Z0-9]*?)(UUIDs?|Uuids?|IDs|ID|Ids|Id)$/;
const BARE_ID = /^(id|ids|uid|uuid)$/i;
const CREATE_VERBS = new Set(['create', 'add', 'new', 'insert', 'post', 'upsert', 'start', 'run', 'submit', 'duplicate', 'copy']);
// Words that join alternatives in a name: projectSlugOrId → project.
const JOINERS = new Set(['or', 'and', 'slug', 'name', 'handle']);
// Qualifiers in front of the kind: creatorRegionId and newRegionId are region IDs.
const QUALIFIERS = new Set([
  'creator', 'new', 'old', 'target', 'source', 'parent', 'child', 'from', 'to', 'destination', 'current',
  'previous', 'next', 'owner', 'assigned', 'assignee', 'primary', 'default', 'other', 'related', 'base', 'root',
]);
// Short and long names for the same kind: `orgId` is returned by
// `get-organization` (Miro), `repoId` by `list_repositories`.
const ABBREVIATIONS: Record<string, string> = {
  org: 'organization', repo: 'repository', db: 'database', env: 'environment', dir: 'directory',
  msg: 'message', doc: 'document', proj: 'project', ws: 'workspace', cfg: 'config', conf: 'config',
};
/** One spelling per kind word. */
export const canonicalWord = (w: string): string => ABBREVIATIONS[w] ?? w;

// A description that tells the agent not to make the value up.
const DONT_INVENT = /\b(do not|don't|never|avoid|must not)\s+(invent|make up|guess|fabricate|generate)\b/i;
// "Omit this in the normal case": optional, and the agent is told to leave it out.
const OMIT = /\b(omit|leave out|leave (it|this) (out|empty|unset|blank))\b/i;

/**
 * The agent is told not to make this value up, in the parameter's description
 * or in a sentence of the tool's description that names the parameter
 * ("don't invent a sessionId").
 */
function toldNotToInvent(tool: MenuTool, param: string, schema: JsonSchema | undefined): boolean {
  const own = typeof schema?.description === 'string' ? schema.description : '';
  if (DONT_INVENT.test(own) || OMIT.test(own)) return true;
  const spaced = param.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase();
  return (tool.description ?? '')
    .split(/(?<=[.!?])\s+|\n+/)
    .some((sentence) => {
      const lower = sentence.toLowerCase();
      return (lower.includes(param.toLowerCase()) || lower.includes(spaced)) && DONT_INVENT.test(sentence);
    });
}

/** Inputs that look like opaque IDs the agent has to supply. */
export function idParams(tool: MenuTool): IdParam[] {
  const params: IdParam[] = [];
  const props = tool.inputSchema?.properties ?? {};
  for (const [param, schema] of Object.entries(props)) {
    if (!looksLikeIdValue(schema)) continue;
    const match = CAMEL_ID.exec(param) ?? ID_SUFFIX.exec(param);
    const bare = BARE_ID.test(param);
    const opaqueFormat = schema.format === 'uuid' || (typeof schema.pattern === 'string' && /\[0-9a-f|\[a-f0-9/i.test(schema.pattern));
    if (!match && !bare && !opaqueFormat) continue;
    const kindWords = match?.[1] ? words(match[1]).map(singular).filter((w) => !JOINERS.has(w)).map(canonicalWord) : [];
    while (kindWords.length > 1 && QUALIFIERS.has(kindWords[0])) kindWords.shift();
    // A qualifier alone (`parentId`, `targetId`) says how it relates, not what it is.
    if (kindWords.length === 1 && QUALIFIERS.has(kindWords[0])) kindWords.length = 0;
    // A GraphQL node ID is the thing's own ID: commentNodeID is a comment's (GitHub).
    if (kindWords.length > 1 && kindWords.at(-1) === 'node') kindWords.pop();
    const prefix = kindWords.join('_');
    // A bare `id` doesn't say what it identifies (naming/vague-id covers that), so no kind is guessed.
    params.push({ param, kind: prefix || undefined });
  }
  return params;
}

function looksLikeIdValue(schema: JsonSchema): boolean {
  // null, true, false: not a schema an ID's value is described by.
  if (!schema || typeof schema !== 'object') return false;
  if (schema.enum) return false; // a fixed set of values is chosen, not invented
  const type = schema.type;
  return type === undefined || type === 'string' || type === 'integer' || (Array.isArray(type) && type.includes('string'));
}

/**
 * A tool's operations, when an enum lists them under their own names: a router such as
 * github-mcp-server's actions_list { method: list_workflows | list_workflow_runs } lists
 * workflows as surely as a list_workflows tool would. Each value that reads as a list
 * or search (list_project_views) counts as a tool of that name, with the router's parameters.
 */
/** Marks a tool made from an enum value: it counts only when its name says the kind. */
const OPERATION = Symbol('operation');

function withOperations(tools: MenuTool[]): MenuTool[] {
  const out = [...tools];
  for (const t of tools) {
    for (const schema of Object.values(t.inputSchema?.properties ?? {})) {
      // A property schema can be anything a server sends (null, true): only an object has an enum.
      for (const v of schema && typeof schema === 'object' && Array.isArray(schema.enum) ? schema.enum : []) {
        if (typeof v !== 'string' || !/^[a-z]+(?:_[a-z]+)+$/.test(v)) continue;
        // Lists and searches only: a router's get_workflow needs the ID it would hand out.
        if (!COLLECTION_VERBS.has(singular(v.split('_')[0]))) continue;
        out.push({ ...t, name: v, outputSchema: undefined, [OPERATION]: true } as MenuTool);
      }
    }
  }
  return out;
}

/** Does some other tool look like it hands out IDs of this kind? */
function isReturnedBySomeTool(kind: string, self: MenuTool, tools: MenuTool[], common: Set<string>): boolean {
  return tools.some((other) => {
    if (other.name === self.name) return false;
    const w = words(other.name).map(singular).map(canonicalWord).filter((x) => !common.has(x));
    const verbs = w.filter((x) => VERBS.has(x));
    const subject = nouns(other.name).filter((x) => !common.has(x));
    // The kind in its name, as a noun or a word run (data_source), or as the verb itself (searchId ← search).
    const mentionsKind = w.join('_').split('_').includes(kind) || `_${w.join('_')}_`.includes(`_${kind}_`);
    const lookup = verbs.some((v) => LOOKUP_VERBS.has(v));
    const collection = verbs.some((v) => COLLECTION_VERBS.has(v)) || w.includes('children');
    const needsSameId = idParams(other).some((p) => p.kind === kind);
    // An operation from an enum counts only when it names the kind (list_workflows):
    // sapiens' action: list_public or list_mine says nothing about which IDs it lists.
    // And after its verb: list_public lists no "list" IDs.
    if ((other as { [OPERATION]?: boolean })[OPERATION]) return lookup && `_${w.slice(1).join('_')}_`.includes(`_${kind}_`) && !needsSameId;
    // A list or search for that kind; a get that doesn't itself need the ID.
    if (lookup && mentionsKind && (collection || !needsSameId)) return true;
    // A search that names nothing in particular: that's how agents find IDs of any kind.
    if (collection && subject.length === 0) return true;
    // Creating a thing returns its ID.
    if (verbs.some((v) => CREATE_VERBS.has(v)) && mentionsKind && !needsSameId) return true;
    // Or an output schema that carries the ID.
    return outputMentions(other.outputSchema, kind);
  });
}

function outputMentions(schema: JsonSchema | undefined, kind: string, depth = 0, parent = ''): boolean {
  if (!schema || depth > 6) return false;
  for (const [name, child] of Object.entries(schema.properties ?? {})) {
    const n = words(name).map(singular).map(canonicalWord).join('_');
    if (n === `${kind}_id` || n === `${kind}_uuid` || (n === 'id' && canonicalWord(singular(parent)) === kind)) return true;
    if (outputMentions(child, kind, depth + 1, name)) return true;
  }
  if (schema.items && outputMentions(schema.items, kind, depth + 1, parent)) return true;
  return false;
}

export const authoredIds: Rule = {
  id: 'ids/authored',
  scope: 'agent',
  // A heuristic: IDs that only appear in another tool's text output look the same
  // as invented ones from the schema alone (FINDINGS F12).
  severity: 'info',
  lesson: '01',
  summary: 'IDs the agent must supply should come from some other tool',
  run(ctx) {
    const byKind = new Map<string, { tool: string; param: string }[]>();
    const common = commonWords(ctx.menu.tools.map((t) => t.name));
    const operations = withOperations(ctx.menu.tools);
    for (const tool of kept(ctx.menu.tools, ctx)) {
      for (const { param, kind } of idParams(tool)) {
        if (!kind || isReturnedBySomeTool(kind, tool, operations, common)) continue;
        const schema = tool.inputSchema?.properties?.[param];
        if (saysWhereItComesFrom(schema, ctx.menu.tools, tool.name)) continue;
        // Optional, and the description already tells the agent not to invent it.
        const optional = !requiredNames(tool.inputSchema).includes(param);
        if (optional && toldNotToInvent(tool, param, schema)) continue;
        byKind.set(kind, [...(byKind.get(kind) ?? []), { tool: tool.name, param }]);
      }
    }
    // One finding per kind: 17 tools taking an orgId are one question, not 17.
    return [...byKind].map(([kind, uses]): RuleFinding => {
      const tools = [...new Set(uses.map((u) => u.tool))];
      const where = uses.map((u) => `${u.tool}.${u.param}`);
      const one = where.length === 1;
      const a = article(kind);
      return {
        ...(tools.length === 1 ? { tool: tools[0] } : {}),
        confidence: 'unsure',
        message: `${one ? `${where[0]} takes` : `${where.length} parameters take`} ${a} ${kind} ID, and no tool in the menu appears to return one: no list, search, get or create tool for "${kind}", and no output schema with ${a} ${kind} ID. If the agent can't find one anywhere, it has to guess.`,
        ...(one ? {} : { detail: [where.join(', ')] }),
        fix: `If ${kind} IDs come from somewhere the agent can see (a URL the user pastes, another tool's text output), say so in the parameter's description; if not, add a tool that lists or finds them.`,
      };
    });
  },
};

// Where the value comes from: another tool, or a URL the user has ("often found as
// URL parameter node-id": Figma). A bare mention of a URL isn't enough: Sentry's
// "Required when not using a URL" names an alternative input, not a source.
const PROVENANCE = /\b(from|returned by|obtained|output of|result of|as (listed|shown|returned))\b|\bfound (in|as|on)\b[^.]{0,40}\b(url|link)\b|\b(url|query) param(eter)?\b/i;

/** The parameter's description says where the value comes from, or names the tool that gives it. */
function saysWhereItComesFrom(schema: JsonSchema | undefined, tools: MenuTool[], self: string): boolean {
  const text = typeof schema?.description === 'string' ? schema.description : '';
  if (!text) return false;
  return PROVENANCE.test(text) || tools.some((t) => t.name !== self && text.includes(t.name));
}
