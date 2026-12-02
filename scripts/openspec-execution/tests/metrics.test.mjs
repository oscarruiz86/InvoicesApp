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
