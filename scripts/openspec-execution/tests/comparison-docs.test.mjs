import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateComparisonMetadata } from '../schemas.mjs';

const root = new URL('../../../', import.meta.url);
const tokenScript = fileURLToPath(new URL('../token-usage.mjs', import.meta.url));
const comparisonScript = fileURLToPath(new URL('../comparison.mjs', import.meta.url));

test('prospective protocol examples match collector and comparator help and schema', async () => {
  const docs = await readFile(new URL('docs/openspec-efficient-delivery.md', root), 'utf8');
  const tokenHelp = spawnSync(process.execPath, [tokenScript, '--help'], { encoding: 'utf8' });
  const comparisonHelp = spawnSync(process.execPath, [comparisonScript, '--help'], { encoding: 'utf8' });
  assert.equal(tokenHelp.status, 0, tokenHelp.stderr);
  assert.equal(comparisonHelp.status, 0, comparisonHelp.stderr);

  for (const flag of ['--change', '--session', '--comparison', '--report']) assert.match(tokenHelp.stdout, new RegExp(flag));
  for (const flag of ['--report', '--output']) assert.match(comparisonHelp.stdout, new RegExp(flag));
  assert.match(docs, /token-usage\.mjs --change <change-id> --session <session\.jsonl> --comparison <comparison\.json> --report <execution-report\.json>/);
  assert.match(docs, /comparison\.mjs --report <control-1\.json>[\s\S]*--output <comparison-report\.json>/);
  assert.match(docs, /does not search for log files/i);
  assert.match(docs, /unavailable/i);

  const match = docs.match(/```json\s*([\s\S]*?)\s*```/);
  assert.ok(match, 'comparison metadata JSON example exists');
  const metadata = JSON.parse(match[1]);
  assert.deepEqual(validateComparisonMetadata(metadata), []);
});
