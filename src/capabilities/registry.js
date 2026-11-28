// Metadata only. Registration, discovery or listing never authorizes execution.
// Existing permission checks and approval gates remain the source of authority.
export const CAPABILITY_SCHEMA_VERSION = 1;
const CATEGORIES = new Set(['agent', 'worker', 'provider', 'tool', 'skill', 'mcp', 'workflow', 'extension']);
const RISKS = new Set(['low', 'medium', 'high', 'unknown']);
const FIELDS = new Set(['id', 'name', 'category', 'description', 'version', 'source', 'module', 'risk', 'permissions', 'dependencies', 'platforms', 'evidence', 'limitations']);
const ID = /^[a-z0-9][a-z0-9._-]{0,79}$/;
function text(value, label, max = 240) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\x00-\x1f\x7f-\x9f]/.test(value)) throw new TypeError(`invalid capability ${label}`);
  return value.trim();
}
function list(value, label, max = 20) {
  if (!Array.isArray(value) || value.length > max) throw new TypeError(`invalid capability ${label}`);
  const values = value.map(v => text(v, label));
  if (new Set(values).size !== values.length) throw new TypeError(`duplicate capability ${label}`);
  return values;
}
export function validateCapability(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || ![Object.prototype, null].includes(Object.getPrototypeOf(input))) throw new TypeError('capability must be a plain object');
  for (const key of Reflect.ownKeys(input)) {
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if (typeof key !== 'string' || !FIELDS.has(key) || !descriptor || !('value' in descriptor)) throw new TypeError('unsupported capability field');
  }
  for (const key of FIELDS) if (!Object.hasOwn(input, key)) throw new TypeError(`missing capability field: ${key}`);
  const id = text(input.id, 'id', 80), category = text(input.category, 'category', 40), risk = text(input.risk, 'risk', 20);
  if (!ID.test(id) || !CATEGORIES.has(category) || !RISKS.has(risk)) throw new TypeError('invalid capability id, category, or risk');
  return {
    id, name: text(input.name, 'name'), category, description: text(input.description, 'description', 1000),
    version: text(input.version, 'version', 80), source: text(input.source, 'source', 200), module: text(input.module, 'module', 240), risk,
    permissions: list(input.permissions, 'permissions'), dependencies: list(input.dependencies, 'dependencies'), platforms: list(input.platforms, 'platforms'),
    evidence: list(input.evidence, 'evidence'), limitations: list(input.limitations, 'limitations'),
  };
}

export class CapabilityRegistry {
  #entries = new Map();
  constructor(entries = []) {
    if (!Array.isArray(entries) || entries.length > 1000) throw new TypeError('invalid capability list');
    for (const entry of entries) this.register(entry);
  }
  register(entry) {
    const validated = validateCapability(entry);
    if (this.#entries.size >= 1000) throw new Error('capability registry capacity exceeded');
    if (this.#entries.has(validated.id)) throw new Error(`duplicate capability id: ${validated.id}`);
    this.#entries.set(validated.id, validated);
    return validated.id;
  }
  get(id) {
    const entry = this.#entries.get(id);
    // Runtime readiness and authorization are deliberately not inferred from
    // registration. Callers must use the actual policy and runtime preflight.
    return entry ? { schemaVersion: CAPABILITY_SCHEMA_VERSION, ...structuredClone(entry), readiness: 'not-evaluated', authorization: 'not-evaluated' } : null;
  }
  list({ category } = {}) {
    if (category !== undefined && !CATEGORIES.has(category)) throw new TypeError('invalid capability category');
    return [...this.#entries.keys()].sort().map(id => this.get(id)).filter(entry => category === undefined || entry.category === category);
  }
}

// Curated starting points, not a comprehensive discovery or health report.
export function createBuiltinCapabilityRegistry() {
  return new CapabilityRegistry([
    { id: 'supervisor.openhands-sdk-local', name: 'OpenHands SDK local worker', category: 'worker', version: 'experimental', source: 'built-in', module: 'src/workers/openhands-sdk.js', description: 'Local SDK worker with pending-action approval.', risk: 'high', permissions: ['host-execution', 'workspace-write', 'provider-network'], dependencies: ['openhands-sdk', 'openhands-tools'], platforms: ['local'], evidence: ['test/openhands-sdk.test.js', 'docs/openhands-supervisor.md'], limitations: ['Not sandboxed.', 'Action approval is not a security boundary.'] },
    { id: 'supervisor.openhands-sdk-isolated', name: 'OpenHands SDK experimental isolated worker', category: 'worker', version: 'experimental', source: 'built-in', module: 'src/workers/isolated-openhands.js', description: 'Linux namespace worker with staged promotion and limited model egress.', risk: 'high', permissions: ['sandbox-execution', 'provider-network', 'approved-workspace-promotion'], dependencies: ['openhands-sdk', 'openhands-tools', 'bubblewrap', 'prlimit', 'socat'], platforms: ['linux'], evidence: ['test/isolated-openhands.test.js', 'docs/openhands-supervisor.md'], limitations: ['Not security-audited or suitable for hostile multi-tenant use.', 'Promotion is limited to one text file per ticket.'] },
    { id: 'verification.offline', name: 'Offline verification', category: 'tool', version: 'experimental', source: 'built-in', module: 'src/workers/isolated-verify.js', description: 'Run a verification command inside a Linux namespace on a copied workspace.', risk: 'high', permissions: ['sandbox-execution'], dependencies: ['bubblewrap', 'prlimit', 'git'], platforms: ['linux'], evidence: ['test/isolated-verify.test.js', 'docs/openhands-supervisor.md'], limitations: ['Not an independently audited sandbox.', 'Ignored dependencies and Git metadata are excluded.'] },
  ]);
}
