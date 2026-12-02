import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { routeChange } from './routing.mjs';
import { manifestSchema, validateManifest } from './schemas.mjs';

export async function analyzeChange(change, options = {}) {
  const root = resolve(options.root ?? process.cwd());
  if (!/^[a-z0-9][a-z0-9-]*$/.test(change)) throw new Error('Invalid OpenSpec change id');
  const command = process.platform === 'win32' ? 'cmd.exe' : 'openspec';
  const args = process.platform === 'win32' ? ['/d', '/s', '/c', `openspec status --change ${change} --json`] : ['status', '--change', change, '--json'];
  const result = options.statusData ? null : spawnSync(command, args, { cwd: root, encoding: 'utf8' });
  if (result && result.status !== 0) throw new Error(result.stderr || `OpenSpec status failed: ${change}`);
  const status = options.statusData ?? JSON.parse(result.stdout);
  const artifacts = status.artifactPaths;
  const readOne = async key => artifacts[key]?.existingOutputPaths?.[0] ? readFile(artifacts[key].existingOutputPaths[0], 'utf8') : '';
  const specs = (await Promise.all((artifacts.specs?.existingOutputPaths ?? []).map(path => readFile(path, 'utf8')))).join('\n');
  const input = { proposal: await readOne('proposal'), specs, design: await readOne('design'), tasks: await readOne('tasks') };
  const registry = JSON.parse(await readFile(join(root, 'scripts/openspec-execution/registry.json'), 'utf8'));
  const selection = routeChange({ ...input, registry });
  const missing = ['proposal', 'specs', 'tasks'].filter(key => !artifacts[key]?.existingOutputPaths?.length);
  const requirements = [...specs.matchAll(/### Requirement: (.+)/g)].map(match => match[1]);
  const tasks = [...input.tasks.matchAll(/- \[ \] (\d+\.\d+) (.+)/g)].map(match => ({ id: match[1], title: match[2] }));
  const trackedTasks = [...input.tasks.matchAll(/- \[[x ]\] (\d+\.\d+) (.+)/gi)];
  const readiness = assessPlanningInput(input, selection, missing, requirements, trackedTasks);
  const manifest = { schemaVersion: manifestSchema.version, change, status: readiness.status, risk: selection.risk, requirements, tasks, areas: selection.areas, agents: selection.agents, expectedPaths: selection.expectedPaths, validations: selection.validations, scope: ['Implement only listed OpenSpec tasks and requirements.', 'Do not implement unrelated findings.', 'Ask before material scope expansion.'], reasons: [...selection.reasons.map(item => `${item.area}: ${item.reason}`), ...readiness.reasons], decisionRequest: readiness.decisionRequest, concurrency: selection.concurrency, sourceArtifacts: Object.values(artifacts).flatMap(item => item.existingOutputPaths ?? []).map(path => path.slice(root.length + 1)) };
  const errors = validateManifest(manifest);
  if (errors.length) throw new Error(`Invalid manifest: ${errors.join('; ')}`);
  if (!options.noWrite) {
    const directory = join(root, '.artifacts/openspec-execution', change);
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  }
  return manifest;
}

export function assessPlanningInput(input, selection, missingArtifacts = [], requirements = [...input.specs.matchAll(/### Requirement: (.+)/g)], tasks = [...input.tasks.matchAll(/- \[[ x]\] (\d+\.\d+) (.+)/g)]) {
  const reasons = [];
  const questions = [];
  const requiredText = ['proposal', 'specs', 'tasks'];
  for (const key of requiredText) {
    if (!input[key]?.trim()) reasons.push(`required artifact has no usable content: ${key}`);
  }
  for (const key of missingArtifacts) reasons.push(`missing required artifact: ${key}`);
  if (requirements.length === 0) reasons.push('specification has no declared requirements');
  if (tasks.length === 0) reasons.push('task artifact has no tracked tasks');

  const content = Object.values(input).join('\n');
  const pending = [...content.matchAll(/\b(?:TODO|TBD)\b[^\n]*/g), ...content.matchAll(/\b(?:por definir|por aclarar|por confirmar|decisi[oó]n pendiente|pregunta abierta)\b[^\n]*/gi)];
  for (const marker of pending) questions.push(`Resolve pending planning item: ${marker[0].trim()}`);

  const obligations = [...content.matchAll(/\b(MUST\s+NOT|MUST|SHALL\s+NOT|SHALL|NO\s+DEBE|DEBE)\s+([^.;\n]+)/gi)]
    .map(match => ({ negative: /NOT|NO\s+DEBE/i.test(match[1]), action: match[2].toLowerCase().replace(/[’'`".,:;!?()[\]{}]/g, ' ').replace(/\s+/g, ' ').trim() }))
    .filter(item => item.action);
  const conflicts = new Set();
  for (const current of obligations) {
    const opposite = obligations.find(item => item.action === current.action && item.negative !== current.negative);
    if (opposite) conflicts.add(current.action);
  }
  for (const action of conflicts) questions.push(`Resolve conflicting normative rules about: ${action}`);

  if (selection.needsDecision) questions.push('Identify the affected area and route before implementation.');
  if (questions.length) reasons.push('planning contains unresolved decisions or conflicting normative rules');
  const status = reasons.length || questions.length ? 'blocked' : 'ready';
  return { status, reasons, decisionRequest: { required: questions.length > 0, questions } };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) { console.error('Usage: node scripts/openspec-execution/analyze.mjs <change> [--no-write]'); process.exit(2); }
  try { console.log(JSON.stringify(await analyzeChange(process.argv[2], { noWrite: process.argv.includes('--no-write') }), null, 2)); }
  catch (error) { console.error(error.message); process.exit(1); }
}
