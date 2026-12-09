// 2026-07-28's error-code policy (basic/index, "Error codes"), read 2026-12-09:
//   - "-32020 to -32099 — reserved for the MCP specification. Error codes in this sub-range
//     are defined exclusively by the MCP specification and recorded in the schema."
//     "Implementations MUST NOT emit any code from this sub-range that is not defined by
//     this specification."
//   - "Implementations of this protocol version MUST NOT emit these codes: -32002 —
//     resource not found (2025-11-25 and earlier; replaced by -32602). -32042 — URL
//     elicitation required (2025-11-25 only)."
// The legacy sub-range (-32000 to -32019) is a SHOULD NOT for new implementations, and
// common in SDKs: not checked.
import type { Era } from './types.js';

export const ERROR_CODES_URL = 'https://modelcontextprotocol.io/specification/2026-07-28/basic/index';

/** The codes the 2026-07-28 spec defines in -32020..-32099, as its schema records them. */
export const SPEC_CODES: Record<number, string> = {
  [-32020]: 'HeaderMismatch',
  [-32021]: 'MissingRequiredClientCapability',
  [-32022]: 'UnsupportedProtocolVersion',
};

/** Codes 2026-07-28 forbids outright, with what replaced them. */
const RETIRED: Record<number, { name: string; instead: string }> = {
  [-32002]: { name: 'resource not found (2025-11-25 and earlier)', instead: '-32602 (Invalid params), which replaced it' },
  [-32042]: { name: 'URL elicitation required (2025-11-25 only)', instead: 'an input_required result carrying the URL elicitation, as 2026-07-28 asks for input' },
};

/**
 * Codes an official extension defines in the spec's sub-range. The base spec doesn't say
 * extensions may; an official extension's own specification does, and a server that
 * declares the extension may send them. Each with its source, read 2026-12-09.
 */
export const EXTENSION_CODES: { extension: string; codes: Record<number, string>; source: string }[] = [
  {
    extension: 'io.modelcontextprotocol/events',
    codes: { [-32023]: 'NotFound', [-32024]: 'Forbidden', [-32025]: 'ResourceExhausted', [-32026]: 'Unsupported', [-32027]: 'CallbackEndpointError' },
    source: 'https://github.com/modelcontextprotocol/ext-events/blob/main/specification/beta/events/events.mdx',
  },
];

export interface CodeProblem {
  code: number;
  /** What's wrong, said after the code. */
  why: string;
  /** What to send instead, where the spec says. */
  instead?: string;
  /** The official extension that defines the code, when the server doesn't declare it. */
  extension?: string;
}

/**
 * Whether a code a server sent breaks 2026-07-28's policy. `extensions`: the ids the server
 * declares in capabilities.extensions. Undefined on 2025 and for allowed codes.
 */
export function checkCode(code: unknown, era: Era | undefined, extensions: string[] = []): CodeProblem | undefined {
  if (era !== 'modern' || typeof code !== 'number' || !Number.isInteger(code)) return undefined;
  const retired = RETIRED[code];
  if (retired) return { code, why: `is ${retired.name}, which 2026-07-28 implementations MUST NOT send`, instead: retired.instead };
  if (code > -32020 || code < -32099 || SPEC_CODES[code]) return undefined;
  const ext = EXTENSION_CODES.find((e) => e.codes[code] !== undefined);
  if (ext && extensions.includes(ext.extension)) return undefined;
  return {
    code,
    why: ext
      ? `is ${ext.extension}'s ${ext.codes[code]}, but the server doesn't declare that extension; otherwise the range -32020 to -32099 is the spec's alone, and the spec defines no such code`
      : 'is in -32020 to -32099, which the spec reserves for its own codes, and the spec defines no such code',
    ...(ext ? { extension: ext.extension } : {}),
  };
}

/** One place a code was seen: the request and, in session, the step and tool. */
export interface SeenCode {
  code: number;
  where: string;
  step?: number;
  tool?: string;
}

/** The finding's text for the codes that break the policy, each code said once with where it came. */
export function codeFinding(seen: SeenCode[], era: Era | undefined, extensions: string[]): { message: string; detail?: string[]; fix: string; step?: number; problems: CodeProblem[] } | undefined {
  const byCode = new Map<number, { problem: CodeProblem; where: string[]; step?: number }>();
  for (const s of seen) {
    const problem = checkCode(s.code, era, extensions);
    if (!problem) continue;
    const entry = byCode.get(s.code) ?? { problem, where: [], ...(s.step !== undefined ? { step: s.step } : {}) };
    if (!entry.where.includes(s.where)) entry.where.push(s.where);
    byCode.set(s.code, entry);
  }
  if (!byCode.size) return undefined;
  const lines = [...byCode.values()].map(({ problem, where }) => `${problem.code} (${where.slice(0, 3).join('; ')}${where.length > 3 ? `; and ${where.length - 3} more` : ''}) ${problem.why}${problem.instead ? `: send ${problem.instead}` : ''}`);
  const problems = [...byCode.values()].map((e) => e.problem);
  const steps = [...byCode.values()].map((e) => e.step).filter((s): s is number => s !== undefined);
  const undeclared = [...new Set(problems.flatMap((p) => (p.extension ? [p.extension] : [])))];
  return {
    message: `The server answered with ${lines.length === 1 ? 'an error code' : `${lines.length} error codes`} 2026-07-28 doesn't allow: ${lines[0]}.${lines.length > 1 ? ` And ${lines.length - 1} more, in the detail.` : ''}`,
    ...(lines.length > 1 ? { detail: lines } : {}),
    fix: `Send a code the spec defines for the case (${ERROR_CODES_URL}), or one outside -32768 to -32000 for your own errors, as the spec asks.${undeclared.length ? ` If the server implements ${undeclared.join(' and ')}, declare it in capabilities.extensions instead: its codes are then allowed.` : ''}`,
    ...(steps.length ? { step: Math.min(...steps) } : {}),
    problems,
  };
}
