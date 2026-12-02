export const manifestSchema = { version: 2, required: ['change', 'status', 'risk', 'requirements', 'tasks', 'areas', 'agents', 'expectedPaths', 'validations', 'scope', 'reasons', 'decisionRequest'], risks: ['low', 'medium', 'high'], statuses: ['ready', 'blocked'] };
export function validateManifest(value) {
  const errors = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['manifest must be an object'];
  const version = value.schemaVersion ?? manifestSchema.version;
  if (![1, manifestSchema.version].includes(version)) errors.push('unsupported manifest schema version');
  const required = version === 1 ? manifestSchema.required.filter(key => key !== 'decisionRequest') : manifestSchema.required;
  for (const key of required) if (!(key in value)) errors.push(`missing ${key}`);
  if (!manifestSchema.risks.includes(value.risk)) errors.push('invalid risk');
  if (!manifestSchema.statuses.includes(value.status)) errors.push('invalid status');
  for (const key of ['requirements', 'tasks', 'areas', 'agents', 'expectedPaths', 'validations', 'scope', 'reasons']) if (key in value && !Array.isArray(value[key])) errors.push(`${key} must be an array`);
  const request = version === manifestSchema.version ? value.decisionRequest : null;
  if (request && (typeof request.required !== 'boolean' || !Array.isArray(request.questions))) errors.push('decisionRequest must include required and questions');
  if (request?.required && (value.status !== 'blocked' || request.questions.length === 0)) errors.push('decisionRequest must block an unanswered decision');
  if (request && !request.required && request.questions.length > 0) errors.push('decisionRequest questions require a human decision');
  return errors;
}
export function validateReport(value) { return value && ['change', 'startedAt', 'finishedAt', 'metrics', 'validations', 'findings'].every(key => key in value) ? [] : ['report is incomplete']; }
export function validateFinding(value) { return value && ['id', 'summary', 'impact', 'evidence', 'status'].every(key => key in value) ? [] : ['finding is incomplete']; }
export function validateTrace(value) { return value && ['path', 'task', 'requirement'].every(key => key in value) ? [] : ['trace is incomplete']; }
export function createMetricsReport(input) {
  const metricNames = ['tokensTotal', 'tokensCoordination', 'agents', 'filesRead', 'specsRead', 'toolCalls', 'rework', 'scopeDeviations', 'firstPassApproval', 'durationMs', 'tests'];
  const metrics = Object.fromEntries(metricNames.map(name => [name, input.metrics?.[name] ?? { value: null, status: 'unavailable', reason: 'No reliable source provided' }]));
  return { change: input.change, startedAt: input.startedAt, finishedAt: input.finishedAt, metrics, validations: input.validations ?? [], findings: input.findings ?? [] };
}
export function validateMetricsReport(value) {
  const errors = validateReport(value);
  if (value?.comparison !== undefined) errors.push(...validateComparisonMetadata(value.comparison).map(error => `comparison.${error}`));
  for (const [name, metric] of Object.entries(value?.metrics ?? {})) {
    if (!metric || !['observed', 'unavailable'].includes(metric.status)) errors.push(`invalid metric status: ${name}`);
    if (metric.status === 'unavailable' && !metric.reason) errors.push(`missing unavailable reason: ${name}`);
    if (metric.status === 'observed' && (!('value' in metric) || !metric.source)) errors.push(`observed metric requires value and source: ${name}`);
    if (name.startsWith('tokens') && metric.status === 'observed' && (!Number.isSafeInteger(metric.value) || metric.value < 0)) errors.push(`observed token metric must be a non-negative integer: ${name}`);
  }
  return errors;
}

export function validateComparisonMetadata(comparison) {
  const errors = [];
  if (!comparison || typeof comparison !== 'object' || Array.isArray(comparison)) return ['must be an object'];
  const allowed = new Set(['pairId', 'cohort', 'matchedChange', 'sessionScope', 'domain', 'risk', 'taskCount', 'changedPaths', 'modelProfile', 'validationSet']);
  for (const key of Object.keys(comparison)) if (!allowed.has(key)) errors.push(`contains unsupported field: ${key}`);
  for (const key of ['pairId', 'matchedChange', 'domain', 'risk', 'modelProfile']) {
    if (typeof comparison[key] !== 'string' || !comparison[key].trim()) errors.push(`${key} must be a non-empty string`);
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(comparison.matchedChange ?? '')) errors.push('matchedChange must be a valid change id');
  if (!['control', 'pilot'].includes(comparison.cohort)) errors.push('cohort must be control or pilot');
  if (!['dedicated', 'shared', 'unknown'].includes(comparison.sessionScope)) errors.push('sessionScope must be dedicated, shared, or unknown');
  if (!['low', 'medium', 'high'].includes(comparison.risk)) errors.push('risk must be low, medium, or high');
  for (const key of ['taskCount', 'changedPaths']) {
    if (!Number.isSafeInteger(comparison[key]) || comparison[key] < 0) errors.push(`${key} must be a non-negative integer`);
  }
  if (!Array.isArray(comparison.validationSet) || comparison.validationSet.some(item => typeof item !== 'string' || !item.trim()) || new Set(comparison.validationSet).size !== comparison.validationSet.length) {
    errors.push('validationSet must be an array of unique non-empty strings');
  }
  return errors;
}
export function validateHandoff(value) {
  const errors = [];
  for (const key of ['role', 'change', 'summary']) if (!(key in (value ?? {}))) errors.push(`missing handoff ${key}`);
  if (value && 'files' in value && !Array.isArray(value.files)) errors.push('handoff files must be an array');
  if (value && 'findings' in value && !Array.isArray(value.findings)) errors.push('handoff findings must be an array');
  if (value && JSON.stringify(value).length > 6000) errors.push('handoff exceeds compact output limit');
  return errors;
}

export function validateRegistry(value, packageManifests = []) {
  const errors = [];
  if (!value || value.version !== 1 || !value.roles || !value.areas || !value.validations) return ['registry structure is invalid'];
  for (const [name, area] of Object.entries(value.areas)) {
    if (!Array.isArray(area.paths) || area.paths.some(path => typeof path !== 'string' || (!path.includes('/') && !/^(?:\.[A-Za-z0-9_-]+|[A-Za-z0-9_-]+\.[A-Za-z0-9]+)$/.test(path)))) errors.push(`invalid paths for area ${name}`);
  }
  for (const [name, commands] of Object.entries(value.validations)) {
    if (!Array.isArray(commands)) errors.push(`validations for ${name} must be an array`);
    for (const command of commands ?? []) {
      const match = command.match(/npm --prefix (backend|frontend) run ([\w:-]+)/);
      if (match && !packageManifests.some(manifest => manifest.name === `invoices-${match[1]}` && match[2] in (manifest.scripts ?? {}))) errors.push(`unknown validation command: ${command}`);
    }
  }
  return errors;
}
