import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { routeChange, planDelegation } from '../routing.mjs';
import { validateRegistry } from '../schemas.mjs';
import { analyzeChange } from '../analyze.mjs';
const registry = JSON.parse(await readFile(new URL('../registry.json', import.meta.url), 'utf8'));
const route = text => routeChange({ proposal:text, specs:'', design:'', tasks:'', registry });
test('visual-only changes omit DBA and backend-only changes omit UX', () => {
  assert.ok(!route('Ajustar visual responsive').agents.includes('dba'));
  assert.ok(!route('Cambiar lógica backend').agents.includes('ux'));
});
test('MongoDB and cross-cutting changes route specialists', () => {
  const mongo = route('Agregar índice MongoDB y transacción');
  assert.ok(mongo.agents.includes('dba')); assert.ok(mongo.validations.some(item => item.includes('integration')));
  assert.ok(route('Cambio transversal frontend y backend').agents.includes('architect'));
});
test('localized changes use no subagents', () => {
  assert.deepEqual(route('Cambio local de documentación').agents, ['developer']);
});
test('registry paths and validation commands match project scripts', async () => {
  const backend = JSON.parse(await readFile(new URL('../../../backend/package.json', import.meta.url), 'utf8'));
  const frontend = JSON.parse(await readFile(new URL('../../../frontend/package.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateRegistry(registry, [backend, frontend]), []);
  assert.ok(validateRegistry({ ...registry, areas: { broken: { paths: ['bad'] } } }, [backend, frontend]).length);
});
test('delegation uses no subagents for low risk and requires approval above two', () => {
  assert.equal(planDelegation({ risk:'low', agents:['developer'] }, 0).concurrency, 0);
  assert.equal(planDelegation({ risk:'high', agents:['developer','architect','qa'] }, 2).concurrency, 2);
  assert.equal(planDelegation({ risk:'high', agents:['developer','architect','qa'] }, 3).status, 'blocked');
  assert.equal(planDelegation({ risk:'high', agents:['developer','architect','qa','dba'] }, 3, { approved:true, reason:'Independent reviews' }).status, 'ready');
});
test('unclassifiable scope requests a human decision', () => {
  assert.equal(route('Unrecognized topic').needsDecision, true);
});
test('OpenSpec governance tooling routes to its own paths instead of application modules', async () => {
  const manifest = await analyzeChange('optimize-openspec-agent-execution', { noWrite:true });
  assert.deepEqual(manifest.areas, ['tooling']);
  assert.ok(manifest.expectedPaths.includes('scripts/openspec-execution/**'));
  assert.ok(manifest.expectedPaths.includes('.gitignore'));
  assert.ok(manifest.expectedPaths.includes('.agents/**'));
  assert.ok(manifest.expectedPaths.includes('.codex/**'));
  assert.ok(!manifest.expectedPaths.some(path => path.startsWith('frontend/src/') || path.startsWith('backend/src/')));
  assert.ok(manifest.agents.includes('architect') && manifest.agents.includes('qa'));
  assert.ok(!manifest.agents.includes('dba') && !manifest.agents.includes('ux'));
  assert.ok(manifest.validations.includes('node --test scripts/openspec-execution/tests/*.test.mjs'));
});
