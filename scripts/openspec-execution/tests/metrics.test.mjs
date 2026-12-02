import test from 'node:test';
import assert from 'node:assert/strict';
import { createMetricsReport, validateMetricsReport } from '../schemas.mjs';
test('unavailable token metrics are explicit and are never estimated', () => {
  const report = createMetricsReport({ change:'example', startedAt:'2026-12-02T10:00:00Z', finishedAt:'2026-12-02T10:01:00Z' });
  assert.equal(report.metrics.tokensTotal.status, 'unavailable');
  assert.ok(report.metrics.tokensTotal.reason);
  assert.deepEqual(validateMetricsReport(report), []);
  report.metrics.tokensCoordination.status = 'guess';
  assert.ok(validateMetricsReport(report).length);
});

test('observed metrics require a source and value', () => {
  const report = createMetricsReport({ change:'example', startedAt:'2026-12-02T10:00:00Z', finishedAt:'2026-12-02T10:01:00Z', metrics: { tokensTotal: { value: 42, status: 'observed', source: 'fixture' } } });
  assert.deepEqual(validateMetricsReport(report), []);
  report.metrics.tokensTotal.source = '';
  assert.ok(validateMetricsReport(report).some(error => error.includes('source')));
  report.metrics.tokensTotal.source = 'fixture';
  report.metrics.tokensTotal.value = '42';
  assert.ok(validateMetricsReport(report).some(error => error.includes('non-negative integer')));
});

test('optional comparison metadata is validated while historical reports remain compatible', () => {
  const report = createMetricsReport({ change:'example', startedAt:'2026-12-02T10:00:00Z', finishedAt:'2026-12-02T10:01:00Z' });
  assert.deepEqual(validateMetricsReport(report), []);

  report.comparison = {
    pairId: 'pair-1', cohort: 'control', matchedChange: 'example-pilot', sessionScope: 'dedicated',
    domain: 'tooling', risk: 'medium', taskCount: 5, changedPaths: 8,
    modelProfile: 'codex-default', validationSet: ['focused-tests', 'strict-openspec'],
  };
  assert.deepEqual(validateMetricsReport(report), []);

  report.comparison.cohort = 'baseline';
  report.comparison.sessionScope = 'shared-ish';
  report.comparison.taskCount = 1.5;
  report.comparison.validationSet = ['focused-tests', 'focused-tests'];
  assert.ok(validateMetricsReport(report).some(error => error.includes('comparison.cohort')));
  assert.ok(validateMetricsReport(report).some(error => error.includes('comparison.sessionScope')));
  assert.ok(validateMetricsReport(report).some(error => error.includes('comparison.taskCount')));
  assert.ok(validateMetricsReport(report).some(error => error.includes('comparison.validationSet')));
});
