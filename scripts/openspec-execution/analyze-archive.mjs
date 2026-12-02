import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { routeChange } from './routing.mjs';

const archivedChanges = {
  'support-compact-dian-qr-format': '2026-11-29-support-compact-dian-qr-format',
  'recover-offline-invoice-submissions': '2026-11-30-recover-offline-invoice-submissions',
};

export async function analyzeArchivedChange(id, options = {}) {
  const folder = archivedChanges[id];
  if (!folder) throw new Error(`Unsupported archived case: ${id}`);
  const root = resolve(options.root ?? process.cwd());
  const base = join(root, 'openspec/changes/archive', folder);
  const [proposal, design, tasks] = await Promise.all(['proposal.md', 'design.md', 'tasks.md'].map(file => readFile(join(base, file), 'utf8')));
  const specFiles = id === 'support-compact-dian-qr-format'
    ? ['specs/invoice-qr-scanning/spec.md']
    : ['specs/invoice-sync/spec.md', 'specs/invoice-management/spec.md', 'specs/invoice-qr-scanning/spec.md'];
  const specs = (await Promise.all(specFiles.map(file => readFile(join(base, file), 'utf8')))).join('\n');
  const registry = JSON.parse(await readFile(join(root, 'scripts/openspec-execution/registry.json'), 'utf8'));
  const result = routeChange({ proposal, design, tasks, specs, registry });
  const taskCommands = [...tasks.matchAll(/(?:npm --prefix (?:backend|frontend) (?:run )?[^\n`]+|openspec validate[^\n`]+)/g)].map(item => item[0].replace(/[.)]+$/, ''));
  const validations = [...new Set([...taskCommands, ...result.validations.filter(command => !command.includes('run check') && !command.includes('test:e2e'))])];
  const manifest = { schemaVersion: 1, change: id, source: 'archived-read-only', status: result.needsDecision ? 'blocked' : 'ready', risk: result.risk, requirements: [...specs.matchAll(/### Requirement: (.+)/g)].map(item => item[1]), areas: result.areas, agents: result.agents, expectedPaths: result.expectedPaths, validations, reasons: result.reasons, historicalTasks: [...tasks.matchAll(/- \[[x ]\] (\d+\.\d+) (.+)/gi)].map(item => ({ id: item[1], title: item[2] })), note: 'Analysis only. Archived files are inputs and are never modified or executed.' };
  if (!options.noWrite) {
    const output = join(root, '.artifacts/openspec-execution', id);
    await mkdir(output, { recursive: true });
    await writeFile(join(output, 'retrospective-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  }
  return manifest;
}

if (process.argv[1]?.endsWith('analyze-archive.mjs')) {
  try { console.log(JSON.stringify(await analyzeArchivedChange(process.argv[2], { noWrite: process.argv.includes('--no-write') }), null, 2)); }
  catch (error) { console.error(error.message); process.exit(1); }
}
