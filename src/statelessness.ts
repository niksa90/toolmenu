// 2026-07-28 statelessness (basic/index): "Servers MUST NOT rely on prior requests over the
// same connection to establish context (e.g., capabilities, protocol version, client
// identity)." Every request carries the client's capabilities in its _meta.
// spec/capability-inferred: on one process (stdio) or one client (HTTP), tools/list
// declaring the capabilities snapshot's main connection declares, then again declaring
// none. Run only when menu/capability-dependent showed the menu depends on them.
import { APPS_EXTENSION, APPS_MIME_TYPE, type Target } from './connect.js';
import { buildMenu } from './menu.js';
import { modernRequest, rawHttp, RawProcess, type RawAnswer } from './raw.js';
import type { MenuTool } from './types.js';

const CAPS = 'io.modelcontextprotocol/clientCapabilities';

/** What the two listings on one process or client gave. */
export interface CapabilityMemory {
  /** Declaring elicitation and MCP Apps, as snapshot's main connection does. */
  declared?: MenuTool[];
  /** Then declaring none. */
  bare?: MenuTool[];
  /** Why the two listings couldn't be compared. */
  error?: string;
}

/** The first page's tools of a raw tools/list answer, as a menu's tools; undefined when there's no result. */
function toolsOf(answer: RawAnswer): MenuTool[] | undefined {
  const tools = (answer.result as { tools?: unknown } | undefined)?.tools;
  return Array.isArray(tools) ? buildMenu(tools as Record<string, unknown>[], {}).tools : undefined;
}

const why = (a: RawAnswer) => (a.error ? `error ${a.error.code}: ${String(a.error.message ?? '').split('\n')[0]}` : a.none ?? 'no tools in the answer');

/** tools/list twice on one process or client: with the main connection's capabilities, then with none. */
export async function capabilityMemory(target: Target, timeoutMs: number, version: string = '2026-07-28'): Promise<CapabilityMemory> {
  const declared = modernRequest('toolmenu-caps-declared', 'tools/list', version, {
    _meta: { [CAPS]: { elicitation: { form: {}, url: {} }, extensions: { [APPS_EXTENSION]: { mimeTypes: [APPS_MIME_TYPE] } } } },
  });
  const bare = modernRequest('toolmenu-caps-bare', 'tools/list', version);
  const pair = async (send: (m: typeof declared) => Promise<RawAnswer>): Promise<CapabilityMemory> => {
    const first = await send(declared);
    const a = toolsOf(first);
    if (!a) return { error: `the listing that declared capabilities got ${why(first)}` };
    const second = await send(bare);
    const b = toolsOf(second);
    if (!b) return { error: `the listing that declared none got ${why(second)}` };
    return { declared: a, bare: b };
  };
  if (target.kind === 'http') return pair((m) => rawHttp(target, m, { protocolVersion: version, timeoutMs }));
  let p: RawProcess;
  try {
    p = await RawProcess.start(target);
  } catch (error) {
    return { error: error instanceof Error ? error.message.split('\n')[0] : String(error) };
  }
  try {
    return await pair((m) => p.request(m, timeoutMs));
  } finally {
    await p.close();
  }
}
