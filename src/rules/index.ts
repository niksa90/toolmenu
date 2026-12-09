import type { Finding, Severity } from '../types.js';
import { SEVERITY_RANK } from '../types.js';
import { buried, cut } from './description.js';
import { unknownName } from './instructions.js';
import { connectionVariance, hostSpecific, nondeterministic, processVariance } from './determinism.js';
import { authoredIds } from './ids.js';
import { clientFeatures, clientLimit, clientName } from './clients.js';
import { invalidCredential } from './auth.js';
import { networkDependent } from './network.js';
import { capabilityDependent, capabilityInferred } from './capabilities.js';
import { listSchema, listVariance, resourceReadSchema, resourceUnread, resourceUnreadable } from './lists.js';
import { handleLifetime } from './handles.js';
import { authVariance, cacheScopePublic } from './identities.js';
import { route, sharedWord, vagueId } from './naming.js';
import { cacheHints, cacheScopePages, deprecated, discover, discoverRefused, duplicateName, errorCode, extensionId, schema, serverInfo, stdinExit, taskRequired, toolName, toolsCapability } from './spec.js';
import { noDryRun, readOnlyMismatch, unannotated } from './write.js';
import { gated } from './gated.js';
import { xMcpHeader, xMcpHeaderSecret } from './headers.js';
import { schemaRef } from './refs.js';
import { clientDifference, findable } from './search.js';
// scan's rule across servers (search/outranked): run after a scan, on every server's tools.
export { crossServerFindings } from './cross.js';
import { appsAppOnlyListed, appsLegacyKey, appsResource, appsVisibility } from './apps.js';
import { agentMenu } from '../apps.js';
import { serverCard } from './card.js';
import { discoverSilentRule, eraCoverage, eraVariance, unknownMethod, versionError } from './era.js';
import type { Rule, RuleContext } from './rule.js';

export type { Rule, RuleContext } from './rule.js';

export const MENU_RULES: Rule[] = [
  nondeterministic,
  duplicateName,
  toolName,
  gated,
  processVariance,
  connectionVariance,
  hostSpecific,
  vagueId,
  sharedWord,
  route,
  clientName,
  clientLimit,
  clientFeatures,
  findable,
  clientDifference,
  authoredIds,
  handleLifetime,
  buried,
  cut,
  noDryRun,
  unannotated,
  readOnlyMismatch,
  schema,
  xMcpHeader,
  xMcpHeaderSecret,
  schemaRef,
  toolsCapability,
  discover,
  discoverRefused,
  discoverSilentRule,
  eraCoverage,
  eraVariance,
  versionError,
  unknownMethod,
  deprecated,
  cacheHints,
  cacheScopePages,
  errorCode,
  stdinExit,
  authVariance,
  invalidCredential,
  networkDependent,
  capabilityDependent,
  capabilityInferred,
  listVariance,
  listSchema,
  resourceUnreadable,
  resourceReadSchema,
  resourceUnread,
  cacheScopePublic,
  serverInfo,
  extensionId,
  taskRequired,
  serverCard,
  appsResource,
  appsLegacyKey,
  appsVisibility,
  appsAppOnlyListed,
  unknownName,
];

/**
 * Rules that no longer exist, and why. A config may still name one: it changes nothing,
 * and loading the config says so. `explain` says the same.
 */
export const RETIRED_RULES: Record<string, string> = {
  'description/late-instruction':
    "retired after 0.28.1: it checked a cut at 280 characters, which no client documents. If your client cuts descriptions, set descriptionLimit to its cut and description/buried checks against it.",
};

export interface RuleSettings {
  /** Per-rule severity override, or 'off'. */
  rules?: Record<string, Severity | 'off'>;
  /** Tool names or globs (`*`) whose findings are dropped. */
  ignore?: string[];
}

export function runRules(rules: Rule[], ctx: RuleContext, settings: RuleSettings = {}): Finding[] {
  const ignore = (settings.ignore ?? []).map(globToRegExp);
  const isIgnored = (tool: string) => ignore.some((re) => re.test(tool));
  const findings: Finding[] = [];
  // The menu as an MCP Apps host shows it to the agent: app-only tools left out.
  const shown = agentMenu(ctx.menu).shown;
  for (const rule of rules) {
    const configured = settings.rules?.[rule.id];
    if (configured === 'off') continue;
    if (rule.since && (!ctx.protocolVersion || ctx.protocolVersion < rule.since)) continue;
    for (const f of rule.run({ ...ctx, ...(rule.scope === 'agent' ? { menu: shown } : {}), isIgnored })) {
      if (f.tool && isIgnored(f.tool)) continue;
      findings.push({ rule: rule.id, ...f, severity: configured ?? f.severity ?? rule.severity });
    }
  }
  return findings.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
}

function globToRegExp(glob: string): RegExp {
  return new RegExp('^' + glob.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
}
