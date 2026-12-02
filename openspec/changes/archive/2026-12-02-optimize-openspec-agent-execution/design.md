# Design

## Context

See `proposal.md` - Why and the `openspec-execution-governance` delta. El repositorio usa el esquema OpenSpec `spec-driven`, skills locales para proponer, aplicar, sincronizar y archivar, y dos aplicaciones independientes con comandos separados de lint, typecheck, unitarias y arquitectura. Existen además suites focales de MongoDB, HTTP, OpenAPI, build y E2E. No hay `AGENTS.md` raíz ni configuración de agentes del proyecto; el único `backend/AGENTS.md` contiene instrucciones generadas por Next.js.

El histórico OpenSpec es amplio y no debe cargarse por defecto. Los dos casos retrospectivos elegidos representan extremos útiles: `support-compact-dian-qr-format` fue un cambio localizado en un parser compartido, mientras `recover-offline-invoice-submissions` cruzó frontend, backend, OpenAPI, persistencia local, autorización, responsive y E2E.

Los agentes personalizados pueden orientar modelo, esfuerzo y herramientas, pero heredan permisos de la sesión y sus instrucciones no crean un sandbox de solo lectura. El control de un único escritor debe imponerse mediante el orquestador, el contrato de tarea y la revisión del diff. El conteo exacto de tokens puede no estar disponible en todos los clientes, por lo que la medición debe distinguir datos observados de métricas ausentes.

## Goals / Non-Goals

**Goals:**

- Resolver en forma determinista la mayor parte del análisis de impacto, enrutamiento y selección de pruebas antes de usar razonamiento especializado.
- Producir un contrato compacto que los participantes reutilicen sin releer el repositorio completo.
- Hacer comprobables los límites de alcance y la trazabilidad antes y después de editar.
- Mantener roles estrechos, activación condicional y una única autoridad normal de escritura.
- Validar el piloto con fixtures históricos y luego con cambios reales comparables.

**Non-Goals:**

- Crear un servicio de orquestación, un protocolo multiagente genérico o telemetría externa.
- Garantizar cuotas duras de tokens o aislamiento de permisos por agente.
- Sustituir las skills OpenSpec existentes, el criterio humano o los comandos de calidad actuales.
- Modificar comportamiento de frontend, backend, APIs, MongoDB, IndexedDB o despliegues.
- Hacer que las revisiones especializadas sean obligatorias para todo cambio.

## Decisions

### Usar un pipeline determinista antes de delegar

Una utilidad local recibirá el identificador del cambio, resolverá su raíz mediante OpenSpec y leerá únicamente propuesta, deltas, diseño y tareas. Combinará esos datos con un registro declarativo versionado de capacidades, áreas, patrones de rutas, riesgos, roles y comandos existentes. El resultado será validado contra un esquema y no dependerá de inferencias libres para decisiones rutinarias.

Si faltan artefactos, una regla entra en conflicto o no puede determinarse una ruta necesaria, el análisis devolverá estado `blocked` con razones estructuradas. No intentará completar silenciosamente información mediante búsqueda amplia. Se descarta usar un agente arquitecto como primer paso universal porque repetiría contexto y convertiría reglas estables en consumo variable.

### Emitir un manifiesto local versionado y compacto

El análisis producirá un JSON con versión de esquema, cambio, requisitos, tareas, áreas, riesgo, rutas esperadas, agentes, validaciones, límites, decisiones pendientes y razones de cada selección. Los archivos generados vivirán bajo `.artifacts/openspec-execution/<change>/`, separados de los artefactos OpenSpec y del código fuente. El manifiesto es un derivado reproducible, no una fuente de verdad ni un archivo que deba archivarse con la spec.

Los especialistas recibirán una vista filtrada del manifiesto y devolverán un resumen estructurado de restricciones, hallazgos o evidencia. Se descarta pasar conversaciones completas o logs crudos entre agentes porque reintroduciría contaminación de contexto.

### Mantener un registro declarativo sin dependencias de producción

El enrutamiento se configurará en un archivo JSON del repositorio para poder validarlo con Node.js sin incorporar un parser YAML ni una dependencia nueva. Contendrá reglas explícitas para módulos backend/frontend, MongoDB, contratos, presentación visual, seguridad y suites existentes. Los scripts reutilizarán el runtime Node ya requerido por el proyecto.

Se descarta codificar todas las reglas dentro de `SKILL.md`: mezclar datos mecánicos con instrucciones aumentaría el contexto y dificultaría probar cambios de enrutamiento.

### Separar orientación duradera, workflow y roles

Un `AGENTS.md` raíz contendrá solo invariantes duraderas: planificación antes de aplicación, alcance aprobado, un escritor, trazabilidad, manejo de hallazgos y validación honesta. La skill `openspec-efficient-delivery` coordinará el workflow y cargará referencias específicas solo cuando el manifiesto active su área. Los archivos `.codex/agents/*.toml` describirán arquitectura, desarrollo, DBA, UX y QA con responsabilidades estrechas.

Arquitectura, DBA, UX y QA actuarán normalmente como revisores de solo lectura por contrato; desarrollo será el escritor. Seguridad será una responsabilidad puntual de arquitectura o QA según el riesgo, no un sexto agente permanente. Se descarta duplicar las mismas reglas completas en cada agente; todos consumirán el contrato común y solo conservarán instrucciones propias del rol.

### Aplicar una matriz explícita de riesgo y activación

El riesgo tendrá niveles `low`, `medium` y `high`. Un cambio localizado que siga un patrón existente podrá ejecutarse sin subagentes. DBA se activará por persistencia o integridad; UX por presentación y experiencia; arquitectura por transversalidad, contratos, dependencias o sensibilidad; QA por riesgo medio/alto, integración, regresión o cierre. La concurrencia normal quedará limitada a dos subagentes.

Una excepción requerirá justificación y aprobación humana registrada en el manifiesto. Se descarta activar todos los roles para obtener una revisión supuestamente exhaustiva, porque su costo de coordinación contradice el objetivo del piloto.

### Asignar modelo y esfuerzo proporcionales al rol

Los perfiles iniciales usarán desarrollo con `gpt-6.2-sol` en esfuerzo `medium`, arquitectura y DBA con `gpt-6.2-sol` en `high`, UX con `gpt-6.2-sol` en `medium`, y QA rutinario con `gpt-6-luna` en `high`. El orquestador podrá promover QA a `gpt-6.2-sol` en `high` únicamente cuando el manifiesto identifique riesgo alto, contratos sensibles o causas que requieran razonamiento profundo. Todos usarán verbosidad baja o media y salidas estructuradas breves.

Si un modelo no está disponible en la superficie activa, la configuración heredará el modelo permitido y conservará el esfuerzo más cercano compatible; el reporte registrará la resolución efectiva. Se descarta usar el modelo más capaz y esfuerzo máximo para todos los roles, así como imponer presupuestos duros no soportados por la configuración de agentes.

### Tratar las rutas como expectativas verificables, no como globs de escritura automática

El manifiesto enumerará rutas esperadas derivadas de capacidades, tareas y reglas. Antes de editar, el escritor confirmará que su tarea cabe en ellas. Después, una utilidad comparará el diff con esas expectativas y exigirá que cada archivo se relacione con tarea y requisito.

Una ruta adicional podrá aceptarse solo con una justificación necesaria y registrada; si implica comportamiento o alcance nuevo, la ejecución se bloqueará para decisión humana. Se descarta rechazar siempre cualquier ruta adicional porque pruebas, contratos o documentación cercana pueden descubrirse como necesarios durante una implementación válida.

### Registrar hallazgos sin convertirlos en trabajo implícito

Los hallazgos fuera de alcance se almacenarán con identificador, evidencia, impacto, relación con el cambio y estado. `observed` no autoriza corrección. Solo un hallazgo que impida un requisito podrá bloquear la ejecución, y ampliar el cambio requerirá actualizar sus artefactos y aprobación.

Se descarta crear automáticamente tareas, commits o nuevos cambios OpenSpec: esas acciones modifican alcance o coordinación y necesitan una decisión del usuario.

### Seleccionar verificaciones por área y conservar evidencia honesta

El registro mapeará áreas y riesgos a comandos ya existentes. Backend y frontend conservarán sus `check`; MongoDB usará suites de integración aisladas; contratos usarán OpenAPI y HTTP; flujos visuales usarán unitarias responsive o E2E cuando corresponda. El selector producirá verificaciones focales durante el trabajo y gates finales proporcionales.

QA revisará escenarios, omisiones, fallos y riesgo residual, pero no ejecutará arreglos. Los resultados distinguirán comandos ejecutados, no ejecutados y fallidos, además de entorno y límites, en consonancia con `testing-quality`. Se descarta inventar una suite universal o presentar un check local como evidencia de integración.

### Medir datos observables y declarar ausencias

Cada ejecución generará un reporte compacto con duración, agentes activados, archivos y specs leídos cuando sean observables, llamadas a herramientas cuando el cliente las exponga, retrabajos, desviaciones, primer intento y pruebas. Para Codex se admitirá un colector opt-in que lee archivos JSONL de sesión proporcionados explícitamente y extrae únicamente los contadores acumulados de eventos `token_count`; no busca logs por sí solo ni guarda el contenido de conversación. El valor total y su desglose conservan la fuente e identificadores de sesión, y sesiones repetidas se cuentan una sola vez. La atribución de coordinación seguirá como `unavailable` mientras la fuente no exponga un desglose confiable por rol. Si no hay eventos válidos, los tokens se guardan como `unavailable` con motivo.

El objetivo de 25 % se evaluará sobre la mediana de tres cambios comparables y siempre junto a calidad y cobertura. No será un gate contractual del sistema. Se descartan estimaciones de tokens basadas en longitud de archivos porque no representan caché, razonamiento ni tool calls reales.

### Validar primero en retrospectiva y luego en un cambio pequeño

Los cambios archivados se copiarán como fixtures de entrada mínimas o se leerán en modo de solo análisis; nunca se editarán ni aplicarán. Cada caso tendrá expectativas declaradas de capacidades, áreas, roles y validaciones. Después de aprobar esas pruebas, el piloto se habilitará explícitamente para un cambio real pequeño y luego para tres cambios comparables.

Se descarta empezar con `recover-offline-invoice-submissions` como ejecución real porque su amplitud dificultaría distinguir fallos del router de complejidad inherente al cambio.

## Risks / Trade-offs

- [Las reglas de rutas pueden quedar desactualizadas] → Validarlas con fixtures y hacer que patrones desconocidos bloqueen o pidan justificación en vez de clasificarlos silenciosamente.
- [El manifiesto puede convertirse en una segunda especificación] → Mantenerlo derivado, compacto, versionado y regenerable; requisitos y tareas siguen siendo la fuente de verdad.
- [Las instrucciones de solo lectura no son un sandbox] → Restringir la autoridad de escritura desde el orquestador y detectar cualquier edición especializada mediante el diff final.
- [El enrutamiento por palabras clave puede producir falsos positivos] → Priorizar capacidades, rutas y metadatos estructurados; usar texto libre solo como señal secundaria con razón visible.
- [Dos subagentes pueden seguir costando más que un agente] → Permitir cero subagentes en riesgo bajo y registrar activaciones para comparar beneficio y costo.
- [Las métricas dependen del cliente] → Marcar fuentes y valores ausentes; nunca convertir aproximaciones en observaciones.
- [Las pruebas retrospectivas pueden sobreajustar las reglas] → Usar un caso localizado y otro transversal, y reservar la decisión de adopción para cambios reales posteriores.
- [Reglas demasiado estrictas pueden bloquear trabajo legítimo] → Admitir justificación mínima para rutas necesarias sin permitir cambios funcionales no aprobados.

## Migration Plan

1. Incorporar invariantes y formatos sin activar delegación automática.
2. Implementar registro, esquema, analizador, selector y pruebas unitarias.
3. Añadir la skill y agentes deshabilitados por defecto para ejecuciones no solicitadas.
4. Ejecutar los dos ensayos retrospectivos de solo análisis y ajustar únicamente reglas respaldadas por evidencia.
5. Habilitar el piloto mediante invocación explícita en un cambio real pequeño.
6. Evaluar tres cambios comparables antes de recomendar adopción, modificación o retiro.

El rollback consiste en dejar de invocar la skill y retirar sus instrucciones, configuraciones y utilidades; no hay migración de datos ni dependencia de producción. Los cambios OpenSpec continúan funcionando con las skills actuales.
