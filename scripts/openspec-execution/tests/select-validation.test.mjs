import test from 'node:test';
import assert from 'node:assert/strict';
import { selectValidations, validationResult } from '../validation.mjs';
test('selects area checks and labels them not-run until evidence exists', () => {
  const checks = selectValidations({ validations:['npm --prefix backend run test:integration'], risk:'medium', areas:['backend','mongodb'] });
  assert.ok(checks.some(check => check.command.includes('integration')));
  assert.ok(checks.every(check => check.status === 'not-run'));
  assert.equal(validationResult({ command:'x', status:'not-run' }).residualRisk, 'unverified');
  assert.throws(() => validationResult({ command:'x', status:'passed', historical:true }));
});
