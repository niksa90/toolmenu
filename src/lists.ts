/*
 * Prompts and resources: the other lists a client loads up front (2026-07-28:
 * cacheable like tools/list, SEP-2549, and no longer varying per connection).
 * snapshot --lists tools,prompts,resources reads them; the rules in
 * rules/lists.ts check them the way the menu rules check tools.
 */
import { quietExclusions, type Connection } from './connect.js';

export const LIST_KINDS = ['prompts', 'resources', 'resourceTemplates'] as const;
export type ListKind = (typeof LIST_KINDS)[number];

/** The --lists words: `resources` reads both resources/list and resources/templates/list. */
export const LIST_WORDS = ['tools', 'prompts', 'resources'] as const;

/** Each list's JSON-RPC method, result key, the key that names an item, and its words. */
export const LIST_INFO: Record<ListKind, { method: string; key: string; id: string; one: string; capability: 'prompts' | 'resources' }> = {
  prompts: { method: 'prompts/list', key: 'prompts', id: 'name', one: 'prompt', capability: 'prompts' },
  resources: { method: 'resources/list', key: 'resources', id: 'uri', one: 'resource', capability: 'resources' },
  resourceTemplates: { method: 'resources/templates/list', key: 'resourceTemplates', id: 'uriTemplate', one: 'resource template', capability: 'resources' },
};

/**
 * Pages read at most: the official TypeScript SDK client's own limit (listMaxPages, 64 by
 * default in 2.4). A list with a cursor still to follow after that many pages is one the
 * SDK client fails (ListPaginationExceeded), and lists/schema says so.
 */
export const MAX_PAGES = 64;

export interface ListRead {
  kind: ListKind;
  items: Record<string, unknown>[];
  /** Raw result pages, as received (spec/schema checks them). */
  pages: Record<string, unknown>[];
  listMeta: { ttlMs?: number; cacheScope?: string };
  /** A cursor was still to follow after MAX_PAGES pages: the SDK client fails the list. */
  truncated?: boolean;
  /** Why it couldn't be read. */
  error?: string;
  /** The JSON-RPC error code it failed with, when there was one (-32601: method not found). */
  code?: number;
}

/**
 * Read one list, page by page, as the server sends it, walking the pages the way the official
 * SDK client (2.4, `_walkPages`) does, so the list toolmenu checks is the one an SDK client
 * shows: follow each page's nextCursor; a page that gives back the cursor it was asked with
 * and the same items as the page before ends the list (the SDK drops it and stops, without an
 * error); after MAX_PAGES pages with a cursor left, the SDK client fails the list, and toolmenu
 * stops there. Items are compared as sent, where the SDK compares them parsed (key order and
 * stripped keys aside, the same). One request per page, read off the
 * wire, so a page the SDK client's schema rejects is still read (lists/schema says why) and
 * the walk goes on.
 */
export async function readList(connection: Connection, kind: ListKind, timeoutMs?: number): Promise<ListRead> {
  const info = LIST_INFO[kind];
  const items = (p: Record<string, unknown> | undefined) => JSON.stringify(p?.[info.key]);
  const pages: Record<string, unknown>[] = [];
  let cursor: string | undefined;
  for (;;) {
    if (pages.length === MAX_PAGES) return finish(info, kind, pages, true);
    const mark = connection.wire.responses.length;
    let failed: unknown;
    await quietExclusions(() => connection.client.request({ method: info.method, ...(cursor !== undefined ? { params: { cursor } } : {}) } as never, { timeout: timeoutMs })).catch((e) => (failed = e));
    const answer = connection.wire.since(mark, info.method).at(-1);
    const page = answer?.result as Record<string, unknown> | undefined;
    if (!page) {
      const error = failed ?? answer?.error ?? new Error(`no ${info.method} result`);
      // The code as the server sent it: the SDK client reads -32002 with data.uri as -32602.
      const code = typeof answer?.error?.code === 'number' ? answer.error.code : (error as { code?: unknown } | null)?.code;
      const message = error instanceof Error ? error.message : typeof (error as { message?: unknown }).message === 'string' ? (error as { message: string }).message : String(error);
      return { kind, items: [], pages, listMeta: {}, error: message.split('\n')[0].replace(/^MCP error -?\d+:\s*/, ''), ...(typeof code === 'number' ? { code } : {}) };
    }
    // As the SDK client: any string is a cursor to follow, "" included. A nextCursor that isn't
    // a string ends the walk here; the SDK client rejects that page, and lists/schema says why.
    const next = typeof page.nextCursor === 'string' ? page.nextCursor : undefined;
    // The SDK client's end of a list that keeps a cursor: the same cursor back, the same items.
    if (cursor !== undefined && next === cursor && items(page) === items(pages.at(-1))) return finish(info, kind, pages, false);
    pages.push(page);
    if (next === undefined) return finish(info, kind, pages, false);
    cursor = next;
  }
}

function finish(info: (typeof LIST_INFO)[ListKind], kind: ListKind, pages: Record<string, unknown>[], truncated: boolean): ListRead {
  const first = pages[0] ?? {};
  return {
    kind,
    items: pages.flatMap((p) => (Array.isArray(p[info.key]) ? (p[info.key] as Record<string, unknown>[]) : [])),
    pages,
    listMeta: {
      ...(typeof first.ttlMs === 'number' ? { ttlMs: first.ttlMs } : {}),
      ...(typeof first.cacheScope === 'string' ? { cacheScope: first.cacheScope } : {}),
    },
    ...(truncated ? { truncated: true } : {}),
  };
}

/** The list kinds the --lists words ask for that the server declares a capability for, and the ones it doesn't. */
export function kindsToRead(words: string[], capabilities: Record<string, unknown>): { read: ListKind[]; undeclared: ListKind[] } {
  const wanted: ListKind[] = [...(words.includes('prompts') ? (['prompts'] as const) : []), ...(words.includes('resources') ? (['resources', 'resourceTemplates'] as const) : [])];
  return {
    read: wanted.filter((k) => capabilities[LIST_INFO[k].capability] !== undefined),
    undeclared: wanted.filter((k) => capabilities[LIST_INFO[k].capability] === undefined),
  };
}

/** Two reads of one list: what changed between them, by item id and in order. */
export function listChanges(kind: ListKind, before: Record<string, unknown>[], after: Record<string, unknown>[]): string[] {
  const id = (x: Record<string, unknown>) => String(x[LIST_INFO[kind].id] ?? JSON.stringify(x));
  const a = new Map(before.map((x) => [id(x), JSON.stringify(x)]));
  const b = new Map(after.map((x) => [id(x), JSON.stringify(x)]));
  const out: string[] = [];
  for (const k of a.keys()) if (!b.has(k)) out.push(`${k}: gone`);
  for (const k of b.keys()) if (!a.has(k)) out.push(`${k}: new`);
  for (const [k, v] of b) if (a.has(k) && a.get(k) !== v) out.push(`${k}: ${sameKeys(a.get(k)!, v) ? 'key order changed' : 'changed'}`);
  if (!out.length && [...a.keys()].join('\n') !== [...b.keys()].join('\n')) out.push('same items, different order');
  return out;
}

function sameKeys(x: string, y: string): boolean {
  const sort = (v: unknown): unknown => (Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([p], [q]) => p.localeCompare(q)).map(([k, w]) => [k, sort(w)])) : v);
  return JSON.stringify(sort(JSON.parse(x))) === JSON.stringify(sort(JSON.parse(y)));
}
