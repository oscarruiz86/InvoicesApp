import { validateTrace, validateFinding } from './schemas.mjs';

export function checkTraceability(changedPaths, expectedPaths, traces, approvals = []) {
  const errors = [];
  for (const trace of traces) errors.push(...validateTrace(trace));
  for (const path of changedPaths) {
    const covered = expectedPaths.some(pattern => pathMatches(path, pattern));
    const trace = traces.find(item => item.path === path);
    if (!covered && !approvals.some(item => item.path === path && item.reason)) errors.push(`unexpected path without justification: ${path}`);
    if (!trace) errors.push(`missing task/requirement trace: ${path}`);
  }
  return errors;
}

function pathMatches(path, pattern) {
  const prefix = pattern.replace(/\*\*/g, '').replace(/\*/g, '');
  return path.startsWith(prefix);
}

export function validateFindings(findings) {
  const errors = findings.flatMap(validateFinding);
  for (const finding of findings) if (finding.status === 'blocking') errors.push(`blocking finding requires human decision: ${finding.id}`);
  return errors;
}

export function validateClosure({ changedPaths, expectedPaths, traces, approvals = [], validations = [], reviewerWrites = [] }) {
  return [...checkTraceability(changedPaths, expectedPaths, traces, approvals), ...validations.filter(item => item.status === 'not-run' || item.status === 'failed').map(item => `validation not passed: ${item.command}`), ...reviewerWrites.map(role => `reviewer wrote code: ${role}`)];
}
