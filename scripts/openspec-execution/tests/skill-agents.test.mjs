import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { validateHandoff } from '../schemas.mjs';

test('skill frontmatter is valid and linked references exist', async () => {
  const path = new URL('../../../.agents/skills/openspec-efficient-delivery/SKILL.md', import.meta.url);
  const skill = await readFile(path, 'utf8');
  assert.match(skill, /^---\nname: openspec-efficient-delivery\ndescription: .+\n---/);
  for (const file of ['routing-rules.md','scope-control.md','validation-matrix.md']) await access(new URL(`../../../.agents/skills/openspec-efficient-delivery/references/${file}`, import.meta.url));
});

test('review handoff is concise and structured', () => {
  assert.deepEqual(validateHandoff({ role:'qa', change:'x', summary:'Coverage reviewed', findings:[], files:[] }), []);
  assert.ok(validateHandoff({ role:'qa', change:'x', summary:'x'.repeat(7000) }).length);
});
