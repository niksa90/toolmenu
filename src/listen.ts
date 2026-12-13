// 2026-07-28's `subscriptions/listen` stream, as `session` opens it: what the server
// agreed to, what arrived on it, and the MUSTs it broke (session/listen-refused,
// session/listen-stream). Also the cache hint a menu change outlived (session/stale-cache).
import type { WireLog, WireNotification } from './connect.js';
import { connectionLost, httpStatus, serverWords, tooMany } from './failures.js';
import type { Raw } from './session.js';

export type ListenFilter = { toolsListChanged?: true; promptsListChanged?: true; resourcesListChanged?: true };

/** The notification types only a listen stream carries on 2026-07-28, by the filter field that asks for them. */
const STREAM_TYPES: Record<string, keyof ListenFilter | 'resourceSubscriptions'> = {
  'notifications/tools/list_changed': 'toolsListChanged',
  'notifications/prompts/list_changed': 'promptsListChanged',
  'notifications/resources/list_changed': 'resourcesListChanged',
  'notifications/resources/updated': 'resourceSubscriptions',
};
const ACK = 'notifications/subscriptions/acknowledged';
const CAPABILITY: Record<keyof ListenFilter, string> = { toolsListChanged: 'tools', promptsListChanged: 'prompts', resourcesListChanged: 'resources' };

/** What a host opens a listen for: every list the server says it announces (Client Best Practices). */
export function listenFilter(capabilities: Record<string, unknown>): ListenFilter {
  const says = (k: string) => (capabilities[k] as { listChanged?: unknown } | undefined)?.listChanged === true;
  return {
    ...(says('tools') ? { toolsListChanged: true } : {}),
    ...(says('prompts') ? { promptsListChanged: true } : {}),
    ...(says('resources') ? { resourcesListChanged: true } : {}),
  };
}

/** What became of the listen: opened, or failed. `honored`: what the acknowledgement honors (honoredFilter). */
export type ListenOutcome = { opened: true; honored?: Record<string, unknown> } | { opened: false; error: unknown };

/**
 * What an acknowledgement's `notifications` honors, read as the official SDK client reads it:
 * a filter that isn't an object, or whose known fields have the wrong type, honors nothing.
 */
export function honoredFilter(notifications: unknown): Record<string, unknown> {
  if (!notifications || typeof notifications !== 'object' || Array.isArray(notifications)) return {};
  const f = notifications as Record<string, unknown>;
  const flag = (k: string) => f[k] === undefined || typeof f[k] === 'boolean';
  const uris = f.resourceSubscriptions === undefined || (Array.isArray(f.resourceSubscriptions) && f.resourceSubscriptions.every((u) => typeof u === 'string'));
  return flag('toolsListChanged') && flag('promptsListChanged') && flag('resourcesListChanged') && uris ? f : {};
}

/** 3600000 → "1 h"; the units a ttlMs is usually written in. */
export function span(ms: number): string {
  const n = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  if (ms >= 3_600_000) return `${n(ms / 3_600_000)} h`;
  if (ms >= 60_000) return `${n(ms / 60_000)} min`;
  if (ms >= 1000) return `${n(ms / 1000)} s`;
  return `${ms} ms`;
}

type Breach = { kind: 'before-ack' | 'no-id' | 'wrong-id' | 'not-asked' | 'ack-no-id' | 'ack-wrong-id'; method: string; step: number; id?: unknown };

/**
 * Every notification since the listen was sent, checked against the stream's MUSTs.
 * `stepAt(position)`: the step a notification at that position in `wire.notes` arrived during (0: before the first).
 * `opened`: whether the listen opened. When it didn't, there's no stream to break a MUST of,
 * only messages that name the listen's own id: an acknowledgement, or a notification before one.
 */
export function streamBreaches(wire: WireLog, filter: ListenFilter, stepAt: (position: number) => number, opened = true): Breach[] {
  // The last one sent: a listen refused for being too many is sent again, with a new id.
  const listen = wire.listens.at(-1);
  if (!listen) return [];
  // A late acknowledgement of a listen given up on (refused, then sent again) isn't this
  // stream's. Any other message naming that id is a wrong id: that listen never opened.
  const earlier = new Set(wire.listens.slice(0, -1).map((l) => l.id));
  const out: Breach[] = [];
  let acked = false;
  wire.notes.forEach((note: WireNotification, position) => {
    if (position < listen.at) return;
    const step = stepAt(position);
    const has = Object.hasOwn(note, 'subscriptionId');
    if (note.method === ACK) {
      if (has && earlier.has(note.subscriptionId as string | number)) return;
      if (!has) out.push({ kind: 'ack-no-id', method: ACK, step });
      else if (note.subscriptionId !== listen.id) out.push({ kind: 'ack-wrong-id', method: ACK, step, id: note.subscriptionId });
      else acked = true;
      return;
    }
    // The first message carrying the listen's id MUST be the acknowledgement, whatever its type.
    if (has && note.subscriptionId === listen.id && !acked) {
      out.push({ kind: 'before-ack', method: note.method, step });
      return;
    }
    const field = STREAM_TYPES[note.method];
    if (!field) return;
    if (field === 'resourceSubscriptions' || !filter[field]) out.push({ kind: 'not-asked', method: note.method, step });
    else if (!has) out.push({ kind: 'no-id', method: note.method, step });
    else if (note.subscriptionId !== listen.id) out.push({ kind: 'wrong-id', method: note.method, step, id: note.subscriptionId });
  });
  const own = opened ? out : out.filter((b) => b.kind === 'before-ack' || b.kind === 'ack-no-id' || b.kind === 'ack-wrong-id');
  // An acknowledgement the client can't match leaves every later notification "before" it: one cause, said once.
  return own.some((b) => b.kind === 'ack-no-id' || b.kind === 'ack-wrong-id') ? own.filter((b) => b.kind !== 'before-ack') : own;
}

const when = (steps: number[]) => {
  const at = [...new Set(steps)].map((s) => (s === 0 ? 'before the first step' : `step ${s}`));
  return at.length === 1 ? at[0] : `${at.slice(0, -1).join(', ')} and ${at.at(-1)}`;
};
const asked = (filter: ListenFilter) => Object.keys(filter).join(', ') || 'nothing';
const short = (method: string) => method.replace(/^notifications\//, '');

function said(b: Breach[], filter: ListenFilter, listenId: unknown): string {
  const { kind, method } = b[0];
  const steps = when(b.map((x) => x.step));
  switch (kind) {
    case 'before-ack':
      return `${method} arrived on the stream before notifications/subscriptions/acknowledged (${steps}): the acknowledgement MUST be the first message carrying the subscription's id`;
    case 'no-id':
      return `${method} arrived without io.modelcontextprotocol/subscriptionId in _meta (${steps}): every notification on a listen stream MUST carry it, and on 2026-07-28 ${short(method)} is only sent on one`;
    case 'wrong-id':
      return `${method} named subscription ${JSON.stringify(b[0].id)}, not the listen's ${JSON.stringify(listenId)} (${steps}): the id MUST be the JSON-RPC id of the listen request that opened the stream`;
    case 'not-asked':
      return `${method} arrived although the listen asked only for ${asked(filter)} (${steps}): servers MUST NOT send notification types the client hasn't requested`;
    case 'ack-no-id':
      return `the acknowledgement had no io.modelcontextprotocol/subscriptionId (${steps}), so a client can't tell which listen it answers: the official TypeScript SDK client (2.4) matches it by that id, so its listen() never opens and fails at its timeout`;
    case 'ack-wrong-id':
      return `the acknowledgement named subscription ${JSON.stringify(b[0].id)}, not the listen's ${JSON.stringify(listenId)} (${steps}): the official TypeScript SDK client (2.4) matches it by that id, so its listen() never opens and fails at its timeout`;
  }
}

/**
 * One finding for the stream's broken MUSTs, each kind said once with the steps it happened at.
 * `opened`: whether the listen opened; when it didn't, the message says session/unannounced wasn't checked.
 */
export function streamFinding(breaches: Breach[], filter: ListenFilter, listenId: unknown, opened = true): Raw | undefined {
  if (!breaches.length) return undefined;
  const groups = new Map<string, Breach[]>();
  for (const b of breaches) {
    const key = `${b.kind}\0${b.method}\0${JSON.stringify(b.id) ?? ''}`;
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  const lines = [...groups.values()].map((g) => said(g, filter, listenId));
  return {
    rule: 'session/listen-stream',
    severity: 'error',
    step: breaches[0].step,
    message: `The subscriptions/listen stream broke ${lines.length === 1 ? 'a MUST' : `${lines.length} MUSTs`}: ${lines[0]}.${lines.length > 1 ? ` And ${lines.length - 1} more, in the detail.` : ''}${!opened && filter.toolsListChanged ? " The listen didn't open, so session/unannounced, which needs it, wasn't checked." : ''}`,
    ...(lines.length > 1 ? { detail: lines } : {}),
    fix: "On each listen stream, send notifications/subscriptions/acknowledged first; put the listen request's id in io.modelcontextprotocol/subscriptionId on it and on every notification after it; send only the types the listen asked for.",
  };
}

/**
 * A listen that didn't give the client its notifications: refused, never acknowledged,
 * or acknowledged without a type the server declares. Undefined when it opened with
 * everything asked for, when the stream's own breaches explain the failure
 * (session/listen-stream says it), or when the server exited. Info when the failure is the
 * run's (a rate limit, the network, credentials): what wasn't checked.
 */
export function refusedFinding(outcome: ListenOutcome, filter: ListenFilter, breaches: Breach[], timeoutMs: number): Raw | undefined {
  const declared = (Object.keys(filter) as (keyof ListenFilter)[]).map((k) => `${CAPABILITY[k]}.listChanged`);
  const tools = filter.toolsListChanged === true;
  const unchecked = tools ? ' session/unannounced, which needs the stream, wasn\'t checked.' : '';
  const fix = 'Answer subscriptions/listen with notifications/subscriptions/acknowledged, honoring every type you declare listChanged for, and send list_changed on that stream; or stop declaring listChanged.';
  if (outcome.opened) {
    if (!outcome.honored) return undefined;
    const honored = outcome.honored;
    const dropped = (Object.keys(filter) as (keyof ListenFilter)[]).filter((k) => honored[k] !== true);
    if (!dropped.length) return undefined;
    const lost = dropped.map((k) => `${CAPABILITY[k]}.listChanged`);
    return {
      rule: 'session/listen-refused',
      severity: 'warn',
      step: 0,
      message: `The server declares ${lost.join(' and ')} but acknowledged subscriptions/listen without ${dropped.join(' or ')}: it agreed not to send ${dropped.length === 1 ? 'that notification' : 'those notifications'}, and on 2026-07-28 a listen stream is the only way ${dropped.length === 1 ? 'it arrives' : 'they arrive'}. No client learns of a change before its cache hint runs out.${dropped.includes('toolsListChanged') ? unchecked : ''}`,
      detail: [`asked for: ${asked(filter)}; honored: ${JSON.stringify(honored)}`],
      fix,
    };
  }
  if (breaches.some((b) => b.kind === 'before-ack' || b.kind === 'ack-no-id' || b.kind === 'ack-wrong-id')) return undefined;
  const why = serverWords(outcome.error, 200);
  // A server that exited: the run fails at the next request, and says why.
  if (/^(?:MCP error -?\d+: )?Connection closed$/.test(outcome.error instanceof Error ? outcome.error.message : String(outcome.error))) return undefined;
  // The run's, not the server's refusal: a rate limit that outlasted the waits, the network,
  // credentials (a 403 may ask for a scope the listen needs). The later requests can still
  // work, so it's said, at info: what wasn't checked.
  // A JSON-RPC error (a numeric code, no HTTP status) is the server's own answer, whatever
  // status its words name: "upstream refused (HTTP 403)" is a refusal, not toolmenu's credentials.
  const sent = typeof (outcome.error as { code?: unknown } | null)?.code === 'number' && (outcome.error as { status?: unknown }).status === undefined;
  const status = sent ? undefined : httpStatus(outcome.error);
  const runs = tooMany(outcome.error) ? 'a rate limit' : connectionLost(outcome.error) ? 'the network' : status === 401 || status === 403 ? `the credentials (HTTP ${status})` : undefined;
  if (runs) {
    return {
      rule: 'session/listen-refused',
      severity: 'info',
      step: 0,
      message: `toolmenu's subscriptions/listen failed on ${runs}, so whether the server delivers its list_changed notifications wasn't checked.${tools ? " Nor was session/unannounced, which needs the stream." : ''}`,
      detail: [`subscriptions/listen: ${why}`],
      fix: status === 401 || status === 403 ? 'Rerun with credentials that may open subscriptions/listen (a 403 may name the scope it needs).' : 'Rerun when the limit or the network allows.',
    };
  }
  const timedOut = /ack timed out/.test(why);
  return {
    rule: 'session/listen-refused',
    severity: 'warn',
    step: 0,
    message: `The server declares ${declared.join(' and ')} but ${timedOut ? `didn't acknowledge subscriptions/listen within ${span(timeoutMs)} (--timeout)` : 'subscriptions/listen failed'}: no client gets its list_changed notifications, since on 2026-07-28 they only arrive on a listen stream (the Client Best Practices page tells hosts to open one).${unchecked}`,
    detail: [`subscriptions/listen: ${why}`],
    fix,
  };
}

/**
 * session/stale-cache: the menu changed at a step, the tools/list before it gave a positive
 * ttlMs, and the server declares no tools.listChanged, so no client learns of the change
 * before the hint runs out. `ttlMs: 0` stays quiet. How long the step took doesn't count: a
 * client that listed just before the call holds a list that is still fresh, and the same
 * server gives the same finding on every run.
 */
export function staleCacheFinding(step: number, ttlMs: number | undefined, added: string[]): Raw | undefined {
  if (!ttlMs || ttlMs <= 0) return undefined;
  const unseen = added.length ? ` The tool${added.length === 1 ? '' : 's'} it added (${added.slice(0, 5).join(', ')}${added.length > 5 ? ', …' : ''}) stay${added.length === 1 ? 's' : ''} invisible there.` : '';
  return {
    rule: 'session/stale-cache',
    severity: 'warn',
    step,
    message: `The menu changed at step ${step}, and the tools/list before it said ttlMs: ${ttlMs} (${span(ttlMs)}), and the server doesn't declare tools.listChanged, so no client can learn of the change early: one that honors the hint, as the caching page says clients SHOULD, keeps the old menu for up to ${span(ttlMs)}.${unseen}`,
    fix: 'Declare tools.listChanged and send notifications/tools/list_changed on listen streams when the menu changes; or give tools/list a ttlMs no longer than the menu stays the same (0 if it can change at any call).',
  };
}

/** session/unannounced's added sentence: what the TTL costs on top of the missing notification. */
export function ttlCost(ttlMs: number | undefined): string {
  if (!ttlMs || ttlMs <= 0) return '';
  return ` A client that honors the cache hints keeps the old list for up to ${span(ttlMs)}, the ttlMs of the tools/list before the change.`;
}
