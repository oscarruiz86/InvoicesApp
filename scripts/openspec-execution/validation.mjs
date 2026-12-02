export function selectValidations(manifest) {
  const selected = [...new Set(manifest.validations)];
  if (manifest.risk !== 'low' && !selected.includes('npm --prefix backend run check') && manifest.areas.includes('backend')) selected.push('npm --prefix backend run check');
  if (manifest.risk !== 'low' && !selected.includes('npm --prefix frontend run check') && manifest.areas.includes('frontend')) selected.push('npm --prefix frontend run check');
  return selected.map(command => ({ command, status: 'not-run', environment: null, evidence: null, residualRisk: null }));
}
export function validationResult(input) {
  if (!['passed', 'failed', 'not-run'].includes(input.status)) throw new Error('invalid validation status');
  if (input.historical && input.status === 'passed') throw new Error('historical evidence cannot pass current validation');
  return { command: input.command, status: input.status, environment: input.environment ?? 'unavailable', evidence: input.evidence ?? null, residualRisk: input.residualRisk ?? (input.status === 'passed' ? 'none reported' : 'unverified') };
}
