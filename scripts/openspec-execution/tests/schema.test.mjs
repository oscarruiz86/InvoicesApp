import test from 'node:test';
import assert from 'node:assert/strict';
import { validateManifest, validateReport, validateFinding, validateTrace } from '../schemas.mjs';

test('manifest requires fields and valid enums', () => {
  assert.ok(validateManifest({}).some(error => error.includes('missing change')));
  assert.ok(validateManifest({ change:'x', status:'ready', risk:'low', requirements:[], tasks:[], areas:[], agents:[], expectedPaths:[], validations:[], scope:[], reasons:[], decisionRequest:{ required:false, questions:[] } }).length === 0);
  assert.ok(validateManifest({ schemaVersion:1, change:'x', status:'ready', risk:'low', requirements:[], tasks:[], areas:[], agents:[], expectedPaths:[], validations:[], scope:[], reasons:[] }).length === 0);
  assert.ok(validateManifest({ change:'x', status:'oops', risk:'low' }).some(error => error.includes('invalid status')));
  assert.ok(validateManifest({ change:'x', status:'ready', risk:'low', requirements:[], tasks:[], areas:[], agents:[], expectedPaths:[], validations:[], scope:[], reasons:[], decisionRequest:{ required:true, questions:['Choose a policy'] } }).some(error => error.includes('must block')));
});
test('report, finding, and trace schemas reject incomplete values', () => {
  assert.ok(validateReport({}).length); assert.ok(validateFinding({}).length); assert.ok(validateTrace({}).length);
});
