import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeChange, assessPlanningInput } from '../analyze.mjs';
import { routeChange } from '../routing.mjs';
import { readFile } from 'node:fs/promises';

const registry = JSON.parse(await readFile(new URL('../registry.json', import.meta.url), 'utf8'));
function assess(input) {
  return assessPlanningInput(input, routeChange({ ...input, registry }));
}

test('analyzes a complete OpenSpec change and emits a valid manifest', async () => {
  const manifest = await analyzeChange('optimize-openspec-agent-execution', { noWrite:true });
  assert.equal(manifest.status, 'ready');
  assert.ok(manifest.requirements.length > 0);
  assert.ok(Array.isArray(manifest.tasks));
});

test('rejects an unknown or invalid change id without writing', async () => {
  await assert.rejects(analyzeChange('does-not-exist', { noWrite:true }));
  await assert.rejects(analyzeChange('../unsafe', { noWrite:true }), /Invalid OpenSpec change id/);
});

test('blocks incomplete change artifacts with an actionable manifest', async () => {
  const base = await analyzeChange('optimize-openspec-agent-execution', { noWrite:true });
  const statusData = { artifactPaths: { proposal:{existingOutputPaths:[]}, specs:{existingOutputPaths:[]}, design:{existingOutputPaths:[]}, tasks:{existingOutputPaths:[]} } };
  const manifest = await analyzeChange('incomplete-change', { noWrite:true, statusData, root:process.cwd() });
  assert.equal(manifest.status, 'blocked');
  assert.ok(manifest.reasons.some(reason => reason.includes('missing required artifact')));
  assert.ok(base.status === 'ready');
});

test('blocks insufficient planning inputs without authorizing execution', () => {
  const result = assess({ proposal:'Change backend configuration', specs:'', design:'', tasks:'No tracked task yet' });
  assert.equal(result.status, 'blocked');
  assert.equal(result.decisionRequest.required, false);
  assert.ok(result.reasons.some(reason => reason.includes('no usable content')));
  assert.ok(result.reasons.some(reason => reason.includes('no declared requirements')));
  assert.ok(result.reasons.some(reason => reason.includes('no tracked tasks')));
});

test('returns a human decision request for unresolved planning markers and unclassifiable scope', () => {
  const input = { proposal:'Update TODO: define the affected area', specs:'### Requirement: Pending behavior', design:'', tasks:'- [ ] 1.1 Implement pending behavior' };
  const result = assess(input);
  assert.equal(result.status, 'blocked');
  assert.equal(result.decisionRequest.required, true);
  assert.ok(result.decisionRequest.questions.some(question => question.includes('TODO')));
  assert.ok(result.decisionRequest.questions.some(question => question.includes('affected area')));
});

test('requests a human decision when normative rules directly conflict', () => {
  const input = { proposal:'Change backend policy', specs:'### Requirement: Retention\nThe service MUST retain invoices.\nThe service MUST NOT retain invoices.', design:'', tasks:'- [ ] 1.1 Apply the retention rule' };
  const result = assess(input);
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.decisionRequest.questions, ['Resolve conflicting normative rules about: retain invoices']);
});
