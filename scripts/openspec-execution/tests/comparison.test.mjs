import test from 'node:test';
import assert from 'node:assert/strict';
import { createMetricsReport } from '../schemas.mjs';
import { compareReports } from '../comparison.mjs';

function report(change, pairId, cohort, matchedChange, tokenCount, overrides = {}) {
  const value = createMetricsReport({
    change,
    startedAt: '2026-12-02T10:00:00Z',
    finishedAt: '2026-12-02T10:01:00Z',
    metrics: {
      tokensTotal: { value: tokenCount, status: 'observed', source: 'fixture-token-counters', details: { sessionIds: [`session-${change}`] } },
    },
  });
  value.comparison = {
    pairId, cohort, matchedChange, sessionScope: 'dedicated', domain: 'tooling', risk: 'medium',
    taskCount: 5, changedPaths: 8, modelProfile: 'codex-default', validationSet: ['focused', 'strict'],
    ...overrides,
  };
  return value;
}

function pair(pairId, controlTokens, pilotTokens, controlOverrides = {}, pilotOverrides = {}) {
  return [
    report(`control-${pairId}`, pairId, 'control', `pilot-${pairId}`, controlTokens, controlOverrides),
    report(`pilot-${pairId}`, pairId, 'pilot', `control-${pairId}`, pilotTokens, pilotOverrides),
  ];
}

test('accepts comparable distinct reports and calculates per-pair reduction', () => {
  const reports = pair('pair-1', 1000, 700);
  reports[0].metrics.durationMs = { value: 120000, status: 'observed', source: 'execution-report' };
  reports[0].metrics.tests = { value: 8, status: 'observed', source: 'validation-run' };
  reports[0].metrics.scopeDeviations = { value: 0, status: 'observed', source: 'execution-report' };
  reports[0].metrics.firstPassApproval = { value: true, status: 'observed', source: 'review-record' };
  reports[0].validations = [{ command: 'node --test focused.test.mjs', status: 'passed' }];
  reports[0].findings = [{ id: 'finding-1', summary: 'evidence', impact: 'low', evidence: 'test', status: 'resolved' }];
  const before = structuredClone(reports);
  const result = compareReports(reports);
  assert.equal(result.pairs[0].eligible, true);
  assert.equal(result.pairs[0].reductionPercent, 30);
  assert.equal(result.aggregateReductionPercent.status, 'unavailable');
  assert.deepEqual(result.pairs[0].control.evaluation.validations, reports[0].validations);
  assert.equal(result.pairs[0].control.evaluation.changedPaths, 8);
  assert.equal(result.pairs[0].control.evaluation.durationMs.value, 120000);
  assert.equal(result.pairs[0].control.evaluation.scopeDeviations.value, 0);
  assert.equal(result.pairs[0].control.evaluation.firstPassApproval.value, true);
  assert.deepEqual(result.pairs[0].control.evaluation.findings.statuses, ['resolved']);
  assert.deepEqual(reports, before);
});

test('retains exclusion reasons for mismatched metadata and shared sessions', () => {
  const mismatch = pair('pair-1', 100, 80, {}, { domain: 'product' });
  const shared = pair('pair-2', 100, 80, {}, { sessionScope: 'shared' });
  shared[1].metrics.tokensTotal.details.sessionIds = ['session-control-pair-2'];
  const result = compareReports([...mismatch, ...shared]);
  assert.equal(result.pairs[0].eligible, false);
  assert.ok(result.pairs[0].reasons.includes('comparison field differs: domain'));
  assert.equal(result.pairs[1].eligible, false);
  assert.ok(result.pairs[1].reasons.includes('pilot session scope is not dedicated'));
  assert.ok(result.pairs[1].reasons.includes('control and pilot share a session identifier'));
  assert.equal(result.eligiblePairCount, 0);
  assert.equal(result.aggregateReductionPercent.status, 'unavailable');
});

test('excludes missing token sources, zero control totals, and duplicate change identities', () => {
  const missing = pair('pair-1', 100, 80);
  missing[1].metrics.tokensTotal = { value: null, status: 'unavailable', reason: 'No valid counters' };
  const zero = pair('pair-2', 0, 0);
  const duplicate = pair('pair-3', 100, 80);
  duplicate[1].change = duplicate[0].change;
  duplicate[1].comparison.matchedChange = duplicate[0].change;
  const result = compareReports([...missing, ...zero, ...duplicate]);
  assert.ok(result.pairs[0].reasons.includes('pilot tokensTotal is not observed'));
  assert.ok(result.pairs[0].reasons.includes('pilot token source is missing'));
  assert.ok(result.pairs[1].reasons.includes('control tokensTotal must be greater than zero'));
  assert.ok(result.pairs[2].reasons.includes('control and pilot must be distinct changes'));
});

test('computes the median only after three eligible pairs', () => {
  const twoPairs = compareReports([...pair('pair-1', 100, 80), ...pair('pair-2', 100, 60)]);
  assert.equal(twoPairs.aggregateReductionPercent.status, 'unavailable');
  assert.match(twoPairs.aggregateReductionPercent.reason, /found 2/);

  const threePairs = compareReports([
    ...pair('pair-1', 100, 80),
    ...pair('pair-2', 100, 60),
    ...pair('pair-3', 100, 70),
  ]);
  assert.equal(threePairs.aggregateReductionPercent.status, 'observed');
  assert.equal(threePairs.aggregateReductionPercent.value, 30);
  assert.equal(threePairs.targetMet, true);
});
