import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTraceability, validateClosure, validateFindings } from '../scope.mjs';
test('traceability allows expected paths and justified necessary paths', () => {
  const traces = [{ path:'backend/src/modules/a.ts', task:'1.1', requirement:'R1' }];
  assert.deepEqual(checkTraceability(['backend/src/modules/a.ts'], ['backend/src/**'], traces), []);
  assert.ok(checkTraceability(['docs/a.md'], [], [{...traces[0], path:'docs/a.md'}]).some(x => x.includes('unexpected')));
});
test('closure rejects untraced paths, unpassed checks, and reviewer writes', () => {
  assert.ok(validateClosure({ changedPaths:['x.ts'], expectedPaths:['**'], traces:[], validations:[{status:'not-run',command:'check'}], reviewerWrites:['qa'] }).length >= 3);
});
test('observed findings do not block, blocking findings request a decision', () => {
  const observed = { id:'F1', summary:'legacy issue', impact:'low', evidence:'file:1', status:'observed' };
  assert.deepEqual(validateFindings([observed]), []);
  assert.ok(validateFindings([{...observed, status:'blocking'}]).length);
});
