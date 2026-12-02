# Tasks

## 1. Contratos y reglas deterministas

- [x] 1.1 Definir bajo `scripts/openspec-execution/` los esquemas versionados del manifiesto, reporte, hallazgo y trazabilidad, y verificar entradas válidas, campos faltantes y estados bloqueados con `node --test scripts/openspec-execution/tests/schema.test.mjs`.
- [x] 1.2 Crear el registro JSON de capacidades, áreas, patrones de rutas, riesgos, roles y comandos existentes sin añadir dependencias, y verificar referencias duplicadas, patrones inválidos y comandos desconocidos con `node --test scripts/openspec-execution/tests/routing-registry.test.mjs`.
- [x] 1.3 Añadir un `AGENTS.md` raíz conciso con planificación previa, alcance aprobado, un único escritor, trazabilidad, tratamiento de hallazgos y evidencia honesta; verificar que no sobrescriba `backend/AGENTS.md` y que cada regla corresponda al delta `openspec-execution-governance`.

## 2. Analizador de impacto y manifiesto

- [x] 2.1 Implementar una utilidad Node que resuelva el cambio mediante OpenSpec, lea solo sus artefactos requeridos y emita el manifiesto bajo `.artifacts/openspec-execution/<change>/`; verificar cambio completo, inexistente e incompleto con `node --test scripts/openspec-execution/tests/analyze-impact.test.mjs`.
- [x] 2.2 Implementar la clasificación `low`/`medium`/`high` y el enrutamiento condicional de arquitectura, desarrollo, DBA, UX, QA y revisión puntual de seguridad; verificar cambio visual, backend, MongoDB, transversal y localizado sin subagentes en la misma suite focal.
- [x] 2.3 Generar vistas de contexto filtradas por rol con requisitos, tareas, rutas, restricciones y razones, y verificar que excluyan specs archivadas, referencias ajenas y conversaciones o logs completos con `node --test scripts/openspec-execution/tests/context-view.test.mjs`.
- [x] 2.4 Bloquear el manifiesto ante artefactos insuficientes, reglas conflictivas o decisiones materiales ambiguas, y verificar que el resultado estructurado solicite decisión humana antes de autorizar escritura.

## 3. Control de alcance, trazabilidad y hallazgos

- [x] 3.1 Implementar la comprobación de rutas esperadas contra un diff suministrado y exigir relación archivo-tarea-requisito; verificar rutas permitidas, rutas necesarias justificadas y modificaciones oportunistas rechazadas con `node --test scripts/openspec-execution/tests/scope-traceability.test.mjs`.
- [x] 3.2 Implementar el registro de hallazgos fuera de alcance con evidencia, impacto, relación y estado, y verificar que un hallazgo observado no cree tareas ni autorice modificaciones mientras uno bloqueante solicite decisión humana.
- [x] 3.3 Implementar el gate de cierre que rechace archivos sin trazabilidad, validaciones pendientes presentadas como aprobadas o participación escritora de un rol revisor; verificar los motivos de bloqueo en la suite de control de alcance.

## 4. Selección y evidencia de validaciones

- [x] 4.1 Mapear en el registro los comandos actuales de backend, frontend, arquitectura, integración MongoDB, HTTP, OpenAPI, build y E2E, documentando prerrequisitos y cobertura; verificar que los comandos coincidan con los `package.json` y scripts existentes.
- [x] 4.2 Implementar la selección de verificaciones focales y finales por área y riesgo, y verificar que MongoDB seleccione integración, contratos seleccionen OpenAPI/HTTP, visual seleccione pruebas responsive/E2E y un cambio localizado no reciba suites ajenas con `node --test scripts/openspec-execution/tests/select-validation.test.mjs`.
- [x] 4.3 Implementar el reporte de resultados `passed`, `failed` y `not-run` con comando, entorno, evidencia y riesgo residual, y verificar que evidencia histórica o una suite omitida nunca se presenten como aprobación actual.

## 5. Skill orquestadora y agentes especializados

- [x] 5.1 Crear `.agents/skills/openspec-efficient-delivery/` con entrada breve, referencias progresivas y scripts reutilizados; validar estructura y frontmatter con el validador de `skill-creator` y comprobar que no replique reglas mecánicas del registro.
- [x] 5.2 Crear agentes de arquitectura, desarrollo, DBA, UX y QA bajo `.codex/agents/` con responsabilidades, límites de escritura, salida estructurada, modelo y esfuerzo definidos en el diseño; verificar que los TOML sean parseables y que revisores no se describan como escritores.
- [x] 5.3 Implementar en la skill el límite normal de dos subagentes, cero subagentes para riesgo bajo y la excepción con aprobación registrada; verificar las tres decisiones mediante fixtures sin iniciar agentes reales.
- [x] 5.4 Implementar el contrato de handoff para que los revisores devuelvan solo restricciones, hallazgos o evidencia al escritor, y verificar que los resúmenes respeten el esquema y no incluyan volcados de contexto.

## 6. Medición y ensayos retrospectivos

- [x] 6.1 Implementar el reporte de duración, roles, lecturas observables, tool calls disponibles, retrabajos, desviaciones, aprobación y pruebas; verificar que tokens no expuestos se registren como `unavailable` con fuente y motivo mediante `node --test scripts/openspec-execution/tests/metrics.test.mjs`.
- [x] 6.2 Añadir un fixture de solo análisis para `support-compact-dian-qr-format` y verificar capacidad, parser compartido, ausencia de DBA, rutas y validaciones esperadas sin modificar ni ejecutar el cambio archivado.
- [x] 6.3 Añadir un fixture de solo análisis para `recover-offline-invoice-submissions` y verificar impactos frontend, backend, contrato, datos locales, UX, arquitectura y QA sin modificar ni ejecutar el cambio archivado.
- [x] 6.4 Ejecutar todas las pruebas del piloto con `node --test scripts/openspec-execution/tests/*.test.mjs`, regenerar ambos manifiestos retrospectivos y confirmar que el árbol de los cambios archivados permanece sin modificaciones.
- [x] 6.5 Añadir un colector opt-in para contadores Codex de archivos JSONL de sesión explícitos, deduplicar sesiones, integrar el resultado al reporte de métricas y probar contadores válidos, sesiones repetidas, fuente ausente y registros inválidos sin conservar contenido de conversación con `node --test scripts/openspec-execution/tests/token-usage.test.mjs scripts/openspec-execution/tests/metrics.test.mjs`.

## 7. Activación controlada del piloto

- [x] 7.1 Documentar el procedimiento de invocación explícita, aprobación, rollback y selección de un cambio real pequeño; verificar que el flujo predeterminado de las skills OpenSpec continúe funcionando sin activar el piloto.
- [x] 7.2 Ejecutar el piloto prospectivamente sobre un cambio real pequeño aprobado, iniciándolo antes de modificar código; conservar manifiesto y reporte, y verificar ausencia de rutas sin trazabilidad, hallazgos implementados fuera de alcance y validaciones reportadas incorrectamente. Se completó con `complete-parameter-history`: el manifiesto y el reporte están en `.artifacts/openspec-execution/complete-parameter-history/`; el piloto comenzó antes de editar código, cubrió 12 rutas y 5 tareas (dentro del criterio de menos de 20 rutas y 4–8 tareas), pasó la trazabilidad y registró los resultados exactos, incluido el fallo de 20 escenarios E2E ajenos al cambio sin implementar sus hallazgos. La telemetría de tokens quedó `unavailable` con motivo, sin estimar ahorros. La auditoría posterior de `parameterize-invitation-validity` y el intento de `show-notification-delivery-attempt-history` no se usan como evidencia de esta ejecución.
- [x] 7.3 Evaluar tres cambios comparables, calcular la mediana de métricas observadas y contrastar el objetivo experimental del 25 por ciento junto con calidad, cobertura y aprobación en primer intento; documentar una decisión de adoptar, ajustar o retirar el piloto sin convertir el objetivo en gate contractual.

## Workflow follow-up

- Revisar los resultados del piloto antes de habilitar invocación implícita o ampliar la concurrencia.
- Sincronizar la nueva capacidad y archivar el cambio únicamente después de implementar, validar y aprobar todas las tareas aplicables.
