export function contextForRole(manifest, role) {
  if (!manifest.agents.includes(role)) throw new Error(`Role is not selected: ${role}`);
  return { change: manifest.change, requirements: manifest.requirements, tasks: manifest.tasks, areas: manifest.areas, expectedPaths: manifest.expectedPaths, scope: manifest.scope, reasons: manifest.reasons.filter(reason => reason.startsWith(role) || reason.includes('impact')), role };
}
