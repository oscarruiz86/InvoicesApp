import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { collectCodexTokenMetrics, mergeTokenMetrics } from '../token-usage.mjs';
import { createMetricsReport, validateMetricsReport } from '../schemas.mjs';

const meta = id => ({ type: 'session_meta', payload: { id } });
const count = total => ({ type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { input_tokens: total - 4, cached_input_tokens: 2, cache_write_input_tokens: 0, output_tokens: 4, reasoning_output_tokens: 1, total_tokens: total } } } });
const jsonl = (...records) => `${records.map(record => JSON.stringify(record)).join('\n')}\n`;
const comparison = () => ({
  pairId: 'pair-1', cohort: 'control', matchedChange: 'example-pilot', sessionScope: 'dedicated',
  domain: 'tooling', risk: 'medium', taskCount: 5, changedPaths: 8,
  modelProfile: 'codex-default', validationSet: ['focused-tests', 'strict-openspec'],
});

async function withTempDir(run) {
  const directory = await mkdtemp(join(tmpdir(), 'openspec-token-usage-'));
  try { await run(directory); } finally { await rm(directory, { recursive: true, force: true }); }
}

test('reads final cumulative counters and deduplicates repeated session files', async () => withTempDir(async directory => {
  const first = join(directory, 'first.jsonl');
  const second = join(directory, 'copy.jsonl');
  const content = jsonl(meta('session-a'), { type: 'response_item', payload: { text: 'must not appear in metrics' } }, count(10), count(20));
  await writeFile(first, content);
  await writeFile(second, content);
  const metrics = await collectCodexTokenMetrics([first, second]);
  assert.equal(metrics.tokensTotal.value, 20);
  assert.equal(metrics.tokensTotal.details.sessionCount, 1);
  assert.deepEqual(metrics.tokensTotal.details.sessionIds, ['session-a']);
  assert.equal(metrics.tokensCoordination.status, 'unavailable');
  assert.ok(!JSON.stringify(metrics).includes('must not appear'));
}));

test('aggregates separate session counters for one execution', async () => withTempDir(async directory => {
  const first = join(directory, 'first.jsonl');
  const second = join(directory, 'second.jsonl');
  await writeFile(first, jsonl(meta('session-a'), count(20)));
  await writeFile(second, jsonl(meta('session-b'), count(30)));
  const metrics = await collectCodexTokenMetrics([first, second]);
  assert.equal(metrics.tokensTotal.value, 50);
  assert.equal(metrics.tokensTotal.details.sessionCount, 2);
}));

test('reports missing or malformed token telemetry as unavailable', async () => withTempDir(async directory => {
  const missing = join(directory, 'missing.jsonl');
  const malformed = join(directory, 'malformed.jsonl');
  await writeFile(missing, jsonl(meta('session-empty'), { type: 'event_msg', payload: { type: 'other' } }));
  await writeFile(malformed, jsonl(meta('session-bad'), { type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: { total_tokens: -1 } } } }));
  for (const file of [missing, malformed]) {
    const metrics = await collectCodexTokenMetrics([file]);
    assert.equal(metrics.tokensTotal.status, 'unavailable');
    assert.ok(metrics.tokensTotal.reason);
    assert.equal(metrics.tokensTotal.value, null);
  }
}));

test('merges metrics only into the matching valid execution report', () => {
  const report = createMetricsReport({ change:'example-change', startedAt:'2026-12-02T10:00:00Z', finishedAt:'2026-12-02T10:01:00Z' });
  const metrics = { tokensTotal: { value: 25, status: 'observed', source: 'fixture' }, tokensCoordination: { value: null, status: 'unavailable', reason: 'not attributed' } };
  const merged = mergeTokenMetrics(report, 'example-change', metrics);
  assert.equal(merged.metrics.tokensTotal.value, 25);
  assert.deepEqual(validateMetricsReport(merged), []);
  assert.throws(() => mergeTokenMetrics(report, 'other-change', metrics), /must exist and match/);
});

test('merges explicit validated comparison metadata without retaining its source path', async () => withTempDir(async directory => {
  const reportPath = join(directory, 'report.json');
  const sessionPath = join(directory, 'session.jsonl');
  const comparisonPath = join(directory, 'comparison.json');
  const report = createMetricsReport({ change:'example-change', startedAt:'2026-12-02T10:00:00Z', finishedAt:'2026-12-02T10:01:00Z' });
  await writeFile(reportPath, JSON.stringify(report));
  await writeFile(sessionPath, jsonl(meta('session-a'), count(25)));
  await writeFile(comparisonPath, JSON.stringify(comparison()));

  const script = fileURLToPath(new URL('../token-usage.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script, '--change', 'example-change', '--session', sessionPath, '--comparison', comparisonPath, '--report', reportPath], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const merged = JSON.parse(await readFile(reportPath, 'utf8'));
  assert.equal(merged.metrics.tokensTotal.value, 25);
  assert.deepEqual(merged.comparison, comparison());
  assert.ok(!JSON.stringify(merged).includes(comparisonPath));
  assert.ok(!JSON.stringify(merged).includes(sessionPath));
  assert.deepEqual(validateMetricsReport(merged), []);
}));

test('rejects unsupported comparison fields and exposes documented CLI help', async () => withTempDir(async directory => {
  const invalidPath = join(directory, 'comparison.json');
  await writeFile(invalidPath, JSON.stringify({ ...comparison(), transcript: 'must not be copied' }));
  const script = fileURLToPath(new URL('../token-usage.mjs', import.meta.url));
  const invalid = spawnSync(process.execPath, [script, '--change', 'example-change', '--session', 'unused.jsonl', '--comparison', invalidPath], { encoding: 'utf8' });
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /unsupported field/);

  const help = spawnSync(process.execPath, [script, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /--comparison/);
  assert.match(help.stdout, /--session/);
  assert.match(help.stdout, /--report/);
}));
