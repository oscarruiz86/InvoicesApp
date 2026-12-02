import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateMetricsReport } from './schemas.mjs';

const SOURCE = 'Derived from observed Codex session token counters';
const COMPARABLE_FIELDS = ['domain', 'risk', 'modelProfile'];

function sameStringSet(left, right) {
  return Array.isArray(left) && Array.isArray(right) && left.length === right.length && [...left].sort().every((item, index) => item === [...right].sort()[index]);
}

function summarizeExecution(report) {
  const tokenMetric = report?.metrics?.tokensTotal;
  const comparison = report?.comparison;
  const findings = report?.findings ?? [];
  return {
    change: report?.change ?? null,
    tokensTotal: tokenMetric?.status === 'observed' ? tokenMetric.value : null,
    tokenStatus: tokenMetric?.status ?? 'unavailable',
    tokenSource: tokenMetric?.source ?? null,
    sessionIds: tokenMetric?.details?.sessionIds ?? [],
    evaluation: {
      taskCount: comparison?.taskCount ?? null,
      changedPaths: comparison?.changedPaths ?? null,
      validationSet: comparison?.validationSet ?? [],
      validations: report?.validations ?? [],
      findings: {
        count: findings.length,
        statuses: findings.map(finding => finding.status ?? 'unknown'),
      },
      durationMs: report?.metrics?.durationMs ?? { value: null, status: 'unavailable', reason: 'No reliable source provided' },
      tests: report?.metrics?.tests ?? { value: null, status: 'unavailable', reason: 'No reliable source provided' },
      scopeDeviations: report?.metrics?.scopeDeviations ?? { value: null, status: 'unavailable', reason: 'No reliable source provided' },
      firstPassApproval: report?.metrics?.firstPassApproval ?? { value: null, status: 'unavailable', reason: 'No reliable source provided' },
    },
  };
}

function comparePair(pairId, entries) {
  const reasons = [];
  if (entries.length !== 2) reasons.push(`expected exactly two reports for pair ${pairId}`);
  const reports = entries.map(entry => entry.report);
  const controlEntry = entries.find(entry => entry.report?.comparison?.cohort === 'control');
  const pilotEntry = entries.find(entry => entry.report?.comparison?.cohort === 'pilot');
  if (entries.length === 2 && (!controlEntry || !pilotEntry)) reasons.push('pair must contain exactly one control and one pilot report');

  if (controlEntry && pilotEntry) {
    const control = controlEntry.report;
    const pilot = pilotEntry.report;
    const controlMeta = control.comparison;
    const pilotMeta = pilot.comparison;
    if (control.change === pilot.change) reasons.push('control and pilot must be distinct changes');
    if (controlMeta.pairId !== pairId || pilotMeta.pairId !== pairId) reasons.push('comparison pair identifiers do not match');
    if (controlMeta.matchedChange !== pilot.change || pilotMeta.matchedChange !== control.change) reasons.push('matchedChange identifiers are not reciprocal');
    for (const field of COMPARABLE_FIELDS) if (controlMeta[field] !== pilotMeta[field]) reasons.push(`comparison field differs: ${field}`);
    if (!sameStringSet(controlMeta.validationSet, pilotMeta.validationSet)) reasons.push('comparison field differs: validationSet');
    for (const [label, meta] of [['control', controlMeta], ['pilot', pilotMeta]]) {
      if (meta.sessionScope !== 'dedicated') reasons.push(`${label} session scope is not dedicated`);
      if (!Number.isSafeInteger(meta.taskCount) || meta.taskCount < 4 || meta.taskCount > 8) reasons.push(`${label} taskCount must be between 4 and 8`);
      if (!Number.isSafeInteger(meta.changedPaths) || meta.changedPaths < 0 || meta.changedPaths >= 20) reasons.push(`${label} changedPaths must be less than 20`);
    }
    for (const [label, report] of [['control', control], ['pilot', pilot]]) {
      const metric = report.metrics?.tokensTotal;
      if (metric?.status !== 'observed' || !Number.isSafeInteger(metric.value) || metric.value < 0) reasons.push(`${label} tokensTotal is not observed`);
      if (typeof metric?.source !== 'string' || !metric.source.trim()) reasons.push(`${label} token source is missing`);
      if (!Array.isArray(metric?.details?.sessionIds) || metric.details.sessionIds.length === 0 || metric.details.sessionIds.some(id => typeof id !== 'string' || !id.trim())) reasons.push(`${label} session identifiers are missing`);
    }
    if (control.metrics?.tokensTotal?.value === 0) reasons.push('control tokensTotal must be greater than zero');
    const controlSessions = new Set(control.metrics?.tokensTotal?.details?.sessionIds ?? []);
    if ((pilot.metrics?.tokensTotal?.details?.sessionIds ?? []).some(id => controlSessions.has(id))) reasons.push('control and pilot share a session identifier');
  }

  const eligible = reasons.length === 0;
  const control = controlEntry ? summarizeExecution(controlEntry.report) : null;
  const pilot = pilotEntry ? summarizeExecution(pilotEntry.report) : null;
  const reductionPercent = eligible ? ((control.tokensTotal - pilot.tokensTotal) / control.tokensTotal) * 100 : null;
  return { pairId, eligible, control, pilot, reductionPercent, reasons };
}

export function compareReports(reports) {
  if (!Array.isArray(reports) || reports.length === 0) throw new Error('Provide at least one explicit execution report');
  const pairs = new Map();
  for (const report of reports) {
    const errors = validateMetricsReport(report);
    if (errors.length) throw new Error(`Invalid execution report: ${errors.join('; ')}`);
    if (report.comparison === undefined) throw new Error(`Report ${report.change} has no comparison metadata`);
    const id = report.comparison.pairId;
    if (!pairs.has(id)) pairs.set(id, []);
    pairs.get(id).push({ report });
  }
  const results = [...pairs].map(([pairId, entries]) => comparePair(pairId, entries));
  const eligible = results.filter(pair => pair.eligible);
  const reductions = eligible.map(pair => pair.reductionPercent).sort((a, b) => a - b);
  let aggregateReductionPercent;
  if (reductions.length < 3) {
    aggregateReductionPercent = { value: null, status: 'unavailable', reason: `At least three eligible pairs are required; found ${reductions.length}` };
  } else {
    const middle = Math.floor(reductions.length / 2);
    const median = reductions.length % 2 ? reductions[middle] : (reductions[middle - 1] + reductions[middle]) / 2;
    aggregateReductionPercent = { value: median, status: 'observed', source: SOURCE };
  }
  return {
    schemaVersion: 1,
    pairCount: results.length,
    eligiblePairCount: eligible.length,
    pairs: results,
    aggregateReductionPercent,
    experimentalTargetPercent: 25,
    targetMet: aggregateReductionPercent.status === 'observed' ? aggregateReductionPercent.value >= 25 : null,
    note: 'The 25 percent target is experimental and is not a contractual gate.',
  };
}

function parseArgs(args) {
  const parsed = { reports: [] };
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--report' && args[index + 1]) parsed.reports.push(args[++index]);
    else if (args[index] === '--output' && args[index + 1]) parsed.output = args[++index];
    else throw new Error(`Unknown or incomplete option: ${args[index]}`);
  }
  if (parsed.reports.length === 0) throw new Error('Provide at least one --report file');
  return parsed;
}

async function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    process.stdout.write('Usage: node scripts/openspec-execution/comparison.mjs --report <execution-report.json> [--report <execution-report.json> ...] [--output <comparison-report.json>]\n\nOptions:\n  --report  Explicit execution report; repeat to provide additional pair members\n  --output  Optional path for a derived comparison report (must differ from all input reports)\n  --help    Show this help\n\nAt least three eligible pairs are required for an aggregate median.\n');
    return;
  }
  const options = parseArgs(args);
  const inputPaths = options.reports.map(path => resolve(path));
  const reports = await Promise.all(inputPaths.map(async path => JSON.parse(await readFile(path, 'utf8'))));
  const result = compareReports(reports);
  if (!options.output) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }
  const outputPath = resolve(options.output);
  if (inputPaths.includes(outputPath)) throw new Error('--output must not overwrite an input report');
  await writeFile(outputPath, `${JSON.stringify(result, null, 2)}\n`);
  process.stdout.write(`Wrote comparison report: ${outputPath}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
