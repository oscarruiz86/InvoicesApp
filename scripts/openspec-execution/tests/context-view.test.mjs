import test from 'node:test';
import assert from 'node:assert/strict';
import { contextForRole } from '../context.mjs';
test('role context is filtered and excludes unrelated history', () => {
  const manifest = { change:'x', agents:['developer'], requirements:['R'], tasks:[{id:'1'}], areas:['backend'], expectedPaths:['backend/src/**'], scope:['only this'], reasons:['backend: match'] };
  const view = contextForRole(manifest, 'developer');
  assert.equal(view.requirements[0], 'R'); assert.ok(!JSON.stringify(view).includes('archive'));
  assert.throws(() => contextForRole(manifest, 'dba'));
});
