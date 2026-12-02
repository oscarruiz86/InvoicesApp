export function routeChange(input) {
  const text = [input.proposal, input.specs, input.design, input.tasks].join('\n').toLowerCase();
  const positiveText = text.split(/[.!?\n]+/).filter(sentence => !/\b(no|sin|not|never|ninguna|ning[uú]n|nunca)\b/.test(sentence)).join('\n');
  const areas = new Set();
  const reasons = [];
  const add = (area, reason) => { areas.add(area); reasons.push({ area, reason }); };
  if (/frontend|interfaz|visual|responsive|accesibilidad/.test(text)) add('frontend', 'referencia frontend o experiencia');
  if (/backend|endpoint|servidor|mongodb|persistencia/.test(text)) add('backend', 'referencia backend o persistencia');
  if (/shared|compartid|parser/.test(text)) add('shared', 'código compartido');
  if (/mongodb|colecci[oó]n|[ií]ndice|transacci[oó]n|migraci[oó]n|retenci[oó]n|integridad de datos/.test(positiveText)) add('mongodb', 'impacto de datos');
  if (/openapi|contrato p[uú]blico|api p[uú]blica|endpoint/.test(positiveText)) add('contracts', 'impacto de contrato');
  if (/visual|ux|responsive|accesibilidad|pantalla|navegaci[oó]n/.test(positiveText)) add('ux', 'impacto visual');
  if (/autorizaci[oó]n|keycloak|secreto|auditor[ií]a|dato sensible/.test(positiveText)) add('security', 'impacto sensible');
  const capabilitySection = input.proposal.match(/## Capabilities([\s\S]*?)(?:\n## Impact|$)/)?.[1] ?? '';
  const capabilityCount = [...capabilitySection.matchAll(/^- [^\n]+/gm)].length;
  const governanceOnly = /openspec-execution-governance/.test(text) && !/\b(?:backend|frontend|shared)\/(?:src|tests)\//.test(text);
  if (governanceOnly) {
    areas.clear(); reasons.length = 0;
    add('tooling', 'la capacidad modifica el workflow y las utilidades de ejecución OpenSpec');
  }
  const cross = !governanceOnly && (capabilityCount > 2 || /transversal|m[uú]ltiples m[oó]dulos|nueva dependencia/.test(positiveText));
  const sensitive = areas.has('security') || areas.has('contracts');
  const risk = governanceOnly ? 'medium' : cross || sensitive ? 'high' : areas.has('mongodb') || areas.size > 1 ? 'medium' : 'low';
  const agents = ['developer'];
  if (governanceOnly || cross || sensitive) agents.unshift('architect');
  if (areas.has('mongodb')) agents.push('dba');
  if (areas.has('ux')) agents.push('ux');
  if (risk !== 'low' || areas.has('contracts')) agents.push('qa');
  return { areas: [...areas], risk, agents: [...new Set(agents)], expectedPaths: [...new Set([...areas].flatMap(area => input.registry.areas[area]?.paths ?? []))], validations: [...new Set([...areas].flatMap(area => input.registry.validations[area] ?? []))], reasons, needsDecision: areas.size === 0, concurrency: Math.min(2, agents.length - 1) };
}

export function planDelegation(manifest, requestedCount = Math.max(0, manifest.agents.length - 1), approval = null) {
  const selected = manifest.risk === 'low' ? 0 : Math.min(requestedCount, 2);
  if (requestedCount > 2 && !(approval?.approved === true && typeof approval.reason === 'string' && approval.reason.trim())) {
    return { status: 'blocked', concurrency: 0, reason: 'More than two subagents requires recorded human approval.' };
  }
  return { status: 'ready', concurrency: Math.min(selected, manifest.agents.length - 1), exception: requestedCount > 2 ? approval.reason.trim() : null };
}
