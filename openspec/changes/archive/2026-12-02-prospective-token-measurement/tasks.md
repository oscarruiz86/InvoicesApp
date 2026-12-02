# Tasks

## 1. Metadatos y elegibilidad de sesiones

- [x] 1.1 Ampliar el esquema de informes con un bloque opcional de comparación (par, cohorte, cambio emparejado, dominio, riesgo, tareas, rutas, modelo, validaciones y alcance de sesión); conservar compatibilidad de informes actuales y probar campos inválidos y datos históricos con `node --test scripts/openspec-execution/tests/metrics.test.mjs`.
- [x] 1.2 Extender `token-usage.mjs` para aceptar un archivo JSON explícito de metadatos de comparación y fusionarlo con el informe coincidente sin guardar rutas locales ni contenido JSONL; añadir una salida `--help` para las opciones documentadas y verificar validación, deduplicación, fuentes y estado `unavailable` con `node --test scripts/openspec-execution/tests/token-usage.test.mjs`.

## 2. Comparación emparejada y agregación

- [x] 2.1 Implementar el análisis de un par de informes distintos con cohortes `control` y `pilot`; exigir criterios comparables, sesiones declaradas `dedicated`, tokens observados y un total de control mayor que cero; probar par elegible, metadatos no coincidentes, sesiones compartidas, fuentes ausentes y cambios duplicados con `node --test scripts/openspec-execution/tests/comparison.test.mjs`.
- [x] 2.2 Implementar el cálculo de reducción por par y la mediana solo cuando existan al menos tres pares elegibles; conservar razones de exclusión y no modificar informes fuente; probar fórmula, cero pares, menos de tres pares y la mediana con `node --test scripts/openspec-execution/tests/comparison.test.mjs`.

## 3. Protocolo operativo

- [x] 3.1 Documentar la selección de seis cambios pequeños organizados en tres pares control/piloto, su ejecución en sesiones Codex dedicadas, los archivos JSONL explícitos y los criterios de comparabilidad; dejar claro que la selección y ejecución real requieren aprobación separada y que falta de datos deja el porcentaje `unavailable`; verificar los ejemplos contra las salidas de ayuda de `token-usage.mjs` y el comparador con `node --test scripts/openspec-execution/tests/comparison-docs.test.mjs`.

## 4. Verificación de integración

- [x] 4.1 Ejecutar `node --test scripts/openspec-execution/tests/*.test.mjs`, `openspec validate prospective-token-measurement --type change --strict` y `git diff --check`; registrar resultados exactos y confirmar que los pares históricos, complete-parameter-history, los módulos de producto y los hallazgos E2E ajenos no se modificaron.

## Verification record

- `node --test scripts/openspec-execution/tests/metrics.test.mjs scripts/openspec-execution/tests/token-usage.test.mjs`: passed, 9/9.
- `node --test scripts/openspec-execution/tests/comparison.test.mjs`: passed, 4/4.
- `node --test scripts/openspec-execution/tests/comparison.test.mjs scripts/openspec-execution/tests/comparison-docs.test.mjs`: passed, 5/5.
- Final focused run, `node --test scripts/openspec-execution/tests/metrics.test.mjs scripts/openspec-execution/tests/token-usage.test.mjs scripts/openspec-execution/tests/comparison.test.mjs scripts/openspec-execution/tests/comparison-docs.test.mjs`: passed, 14/14 after the evaluation summary was added to comparison results.
- `node --test scripts/openspec-execution/tests/*.test.mjs`: 34 passed, 4 failed (38 total). Three existing tests call `openspec status` for `optimize-openspec-agent-execution` as an active change; the CLI reports it is unavailable as an active change, while its artifacts are under `openspec/changes/archive/2026-12-02-optimize-openspec-agent-execution/`. One existing skill-frontmatter test expects LF line endings and fails against the skill's CRLF content. Neither issue was changed because neither is part of this proposal.
- `openspec validate prospective-token-measurement --type change --strict`: passed (`Change 'prospective-token-measurement' is valid`).
- `git diff --check`: passed (exit code 0).
- `git status --short` and `git diff --name-only` showed changes only in this proposal, `docs/openspec-efficient-delivery.md`, and `scripts/openspec-execution/`; no archived proposal/pilot, product module, or unrelated E2E finding was modified.
