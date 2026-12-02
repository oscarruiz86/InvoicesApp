import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeArchivedChange } from '../analyze-archive.mjs';

test('small historical QR change routes only relevant work', async () => {
  const manifest = await analyzeArchivedChange('support-compact-dian-qr-format', { noWrite:true });
  assert.equal(manifest.status, 'ready');
  assert.ok(manifest.areas.includes('shared'));
  assert.equal(manifest.risk, 'medium');
  assert.ok(!manifest.agents.includes('dba'));
  assert.ok(!manifest.agents.includes('architect'));
  assert.ok(!manifest.agents.includes('ux'));
  assert.ok(manifest.validations.length > 0);
  assert.ok(manifest.validations.some(command => command.includes('invoice-qr-parser')));
});

test('transversal offline invoice change detects app, contract, data, UX and QA impacts', async () => {
  const manifest = await analyzeArchivedChange('recover-offline-invoice-submissions', { noWrite:true });
  assert.equal(manifest.status, 'ready');
  for (const area of ['frontend', 'backend', 'contracts', 'mongodb', 'ux']) assert.ok(manifest.areas.includes(area), `missing ${area}`);
  for (const role of ['architect', 'developer', 'dba', 'ux', 'qa']) assert.ok(manifest.agents.includes(role), `missing ${role}`);
});
