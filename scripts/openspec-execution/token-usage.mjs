import { createReadStream } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { validateMetricsReport } from './schemas.mjs';

const SOURCE = 'Codex session JSONL: event_msg.token_count.info.total_token_usage';
const COUNTERS = [
  ['input_tokens', 'inputTokens'],
  ['cached_input_tokens', 'cachedInputTokens'],
  ['cache_write_input_tokens', 'cacheWriteInputTokens'],
  ['output_tokens', 'outputTokens'],
  ['reasoning_output_tokens', 'reasoningOutputTokens'],
  ['total_tokens', 'totalTokens'],
];

async function readSession(path) {
  let sessionId;
  let finalCounters;
  let malformed = false;
  const lines = createInterface({ input: createReadStream(path, { encoding: 'utf8' }), crlfDelay: Infinity });

  for await (const line of lines) {
    if (!line.trim()) continue;
    let record;
    try { record = JSON.parse(line); } catch { malformed = true; break; }

    if (record.type === 'session_meta') {
      const id = record.payload?.id ?? record.payload?.session_id;
      if (typeof id === 'string' && id) {
        if (sessionId && sessionId !== id) { malformed = true; break; }
        sessionId = id;
      }
      continue;
    }
    if (record.type !== 'event_msg' || record.payload?.type !== 'token_count') continue;

    const raw = record.payload?.info?.total_token_usage;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { malformed = true; break; }
    const counters = {};
    for (const [sourceKey, outputKey] of COUNTERS) {
      const value = raw[sourceKey];
      if (value === undefined && !['input_tokens', 'output_tokens', 'total_tokens'].includes(sourceKey)) {
        counters[outputKey] = null;
        continue;
      }
      if (!Number.isSafeInteger(value) || value < 0) { malformed = true; break; }
      counters[outputKey] = value;
    }
    if (malformed) break;
    finalCounters = counters; // Each event is cumulative; keep the last counter, never sum events.
  }

  if (malformed) return { unavailable: 'Session file contains malformed JSON or token counters' };
  if (!finalCounters) return { unavailable: 'No valid token_count events found in the supplied session file' };
  return [{ id: sessionId ?? basename(path), counters: finalCounters }];
}

export async function collectCodexTokenMetrics(sessionPaths) {
  if (!Array.isArray(sessionPaths) || sessionPaths.length === 0) throw new Error('Provide at least one --session file');
  const sessions = [];
  for (const path of sessionPaths) {
    const usage = await readSession(resolve(path));
    if (!Array.isArray(usage)) {
      return {
        tokensTotal: { value: null, status: 'unavailable', reason: usage.unavailable, source: SOURCE },
        tokensCoordination: { value: null, status: 'unavailable', reason: 'Codex session counters do not attribute usage by agent role', source: SOURCE },
      };
    }
    sessions.push(...usage);
  }

  const unique = new Map();
  for (const session of sessions) {
    const existing = unique.get(session.id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(session.counters)) {
      throw new Error(`Conflicting cumulative counters for duplicate session ${session.id}`);
    }
    unique.set(session.id, session.counters);
  }

  const totals = Object.fromEntries(COUNTERS.map(([, key]) => [key, 0]));
  for (const counters of unique.values()) {
    for (const [, key] of COUNTERS) {
      if (counters[key] === null) totals[key] = null;
      else if (totals[key] !== null) totals[key] += counters[key];
    }
  }
  const sessionIds = [...unique.keys()].sort();
  return {
    tokensTotal: { value: totals.totalTokens, status: 'observed', source: SOURCE, details: { ...totals, sessionCount: sessionIds.length, sessionIds } },
    tokensCoordination: { value: null, status: 'unavailable', reason: 'Codex session counters do not attribute usage by agent role', source: SOURCE },
  };
}

export function mergeTokenMetrics(report, change, metrics) {
  if (!report || report.change !== change || !report.metrics || typeof report.metrics !== 'object') {
    throw new Error('Execution report must exist and match --change before token metrics can be merged');
  }
  const merged = { ...report, metrics: { ...report.metrics, ...metrics } };
  const errors = validateMetricsReport(merged);
  if (errors.length) throw new Error(`Invalid execution report: ${errors.join('; ')}`);
  return merged;
}

function parseArgs(args) {
  const parsed = { sessions: [] };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--session' && args[i + 1]) parsed.sessions.push(args[++i]);
    else if (args[i] === '--change' && args[i + 1]) parsed.change = args[++i];
    else if (args[i] === '--report' && args[i + 1]) parsed.report = args[++i];
    else throw new Error(`Unknown or incomplete option: ${args[i]}`);
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(parsed.change ?? '')) throw new Error('Provide a valid --change id');
  if (!parsed.sessions.length) throw new Error('Provide at least one --session file');
  return parsed;
}

async function main(args) {
  const options = parseArgs(args);
  const metrics = await collectCodexTokenMetrics(options.sessions);
  if (!options.report) {
    process.stdout.write(`${JSON.stringify({ change: options.change, metrics }, null, 2)}\n`);
    return;
  }
  const reportPath = resolve(options.report);
  const report = JSON.parse(await readFile(reportPath, 'utf8'));
  const merged = mergeTokenMetrics(report, options.change, metrics);
  await writeFile(reportPath, `${JSON.stringify(merged, null, 2)}\n`);
  process.stdout.write(`Updated token metrics for ${options.change}: ${metrics.tokensTotal.status}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
