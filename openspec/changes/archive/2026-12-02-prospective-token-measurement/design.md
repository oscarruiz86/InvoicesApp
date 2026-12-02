# Design

## Context

See `proposal.md` - Why and `specs/openspec-execution-governance/spec.md`. La Fase 1 acepta rutas JSONL explícitas, conserva el último contador acumulado por sesión, deduplica por identificador y puede fusionar los tokens en un informe. No existe todavía un esquema de cohorte/par ni una utilidad para validar comparabilidad y calcular reducción.

El informe de `complete-parameter-history` es prospectivo para alcance y calidad, pero no contiene tokens observados. Los tres casos retrospectivos tampoco tienen fuentes contemporáneas de tokens. Ninguno sirve como control para una reducción porcentual.

## Goals / Non-Goals

**Goals:**

- Representar pares de ejecuciones de control y piloto con criterios de inclusión explícitos.
- Reutilizar el colector y validar las métricas observadas antes de calcular diferencias.
- Producir resultados reproducibles por par y mediana sobre al menos tres pares válidos.
- Mantener inválidos o ausentes como `unavailable`, con causas inspeccionables y sin inferencias.

**Non-Goals:**

- Ejecutar ahora los pares prospectivos o decidir los cambios funcionales que los integrarán.
- Descubrir sesiones Codex, leer conversaciones, hacer cargas externas o atribuir tokens por agente.
- Cambiar la invocación explícita, el límite normal de un escritor y dos revisores, o la calidad de aplicaciones.
- Recalcular comparadores históricos o completar el informe de `complete-parameter-history` retrospectivamente.

## Decisions

### Usar pares de controles prospectivos

Cada `pairId` agrupa dos cambios OpenSpec distintos: uno ejecutado con el flujo habitual y otro con la invocación explícita del piloto. Ambos tendrán reportes independientes y sesiones Codex dedicadas. Los controles no invocan la skill ni ejecutan su analizador; la configuración común del repositorio se mantiene igual en ambas cohortes.

Un par solo es comparable si ambos reportes declaran el mismo dominio principal, nivel de riesgo, perfil de modelo efectivo y conjunto de validaciones, tienen entre 4 y 8 tareas y menos de 20 rutas modificadas, y registran sesiones como `dedicated`. Los criterios se guardan en ambos reportes para que el comparador pueda rechazarlos determinísticamente. No se duplica la implementación de una misma funcionalidad.

Alternativa considerada: comparar nuevos resultados piloto con los tres casos históricos. Se descarta porque esos casos no tienen contadores contemporáneos y uno fue una auditoría posterior; no hay denominador válido para tokens.

### Extender el reporte de ejecución de forma compatible

Se añade un objeto opcional `comparison` con `pairId`, `cohort` (`control` o `pilot`), `matchedChange`, `sessionScope`, `domain`, `risk`, `taskCount`, `changedPaths`, `modelProfile` y `validationSet`. Los reportes ordinarios siguen siendo válidos si no incluyen este objeto. Una sesión `shared` o `unknown` puede conservar su consumo absoluto observado, pero nunca hace elegible una comparación.

Los identificadores de sesión y fuentes ya salen del colector. No se guardan rutas locales de JSONL ni texto de conversación. El comando de recolección continúa aceptando solo los archivos `--session` indicados; los parámetros de comparación se registran en el informe y no activan descubrimiento automático.

Alternativa considerada: guardar solo el porcentaje calculado. Se descarta porque elimina la evidencia de elegibilidad y dificulta auditar qué par se comparó.

### Validar y calcular en una utilidad aparte

Una nueva utilidad recibe reportes explícitos de pareja(s), verifica `change` distintos, `pairId` concordante, cohortes complementarias, criterios coincidentes, sesión dedicada, validaciones y `tokensTotal.status === observed` con fuente. Para cada par calcula `(control - piloto) / control * 100`; un total de control cero invalida el par. No modifica los informes de origen y escribe un resultado derivado identificando los pares incluidos y excluidos con razones.

La mediana solo se calcula cuando hay tres o más pares válidos. Con menos pares, el porcentaje agregado queda `unavailable` e incluye el conteo disponible. Las ejecuciones individuales válidas pueden mostrar sus reducciones aunque el resultado agregado siga pendiente.

Alternativa considerada: sumar todos los tokens de una cohorte antes de comparar. Se descarta porque una ejecución grande podría dominar el resultado y ocultar variación entre pares; la mediana mantiene el análisis alineado con el diseño emparejado.

### Exigir sesiones dedicadas para elegibilidad, no para recolección absoluta

Cada control y piloto se inicia en una conversación Codex limpia dedicada a una sola ejecución. Si intervienen sesiones de agentes, la persona suministra explícitamente todos los JSONL que pertenecen a esa ejecución; el colector deduplica identificadores. La declaración `sessionScope` es una condición de elegibilidad registrada, no una detección automática del contenido del chat.

Un par con una sesión compartida, identidad contradictoria, fuente ausente o JSONL sin contadores válidos permanece excluido del cálculo. No se reemplaza su valor por estimaciones. Los tokens de coordinación permanecen `unavailable` mientras el cliente no desglose el uso por rol.

### Mantener la evaluación como exploratoria

El análisis de tres o más pares informa mediana, distribución individual, cobertura, fallos, desviaciones, duración y disponibilidad de aprobación inicial. El 25 % se contrasta con los datos, pero no autoriza adopción automática ni bloquea entregas. El reporte de `complete-parameter-history` aporta evidencia de flujo y calidad y no se incluye en la cohorte de tokens.

## Risks / Trade-offs

- [El emparejamiento de cambios distintos no elimina toda variación] → Registrar dominio, riesgo, tareas, rutas, modelo y validaciones; mostrar cada par además de la mediana.
- [La condición `dedicated` es una declaración humana] → Requerir sesiones nuevas por ejecución en la guía y conservar esa declaración en el reporte; no afirmar que el programa inspecciona privacidad o exclusividad.
- [Ejecutar controles y pilotos aumenta el consumo total] → Mantener los cambios pequeños y limitar la fase experimental a tres pares; el costo queda explícito y se evalúa junto al beneficio.
- [Sin sesiones válidas puede no haber porcentaje] → Preservar `unavailable` con motivo y dejar abierta la evaluación sin fabricar una línea base.
- [Un control puede invocar accidentalmente herramientas del piloto] → Documentar el protocolo de cohortes y validar los metadatos antes de aceptar el par.

## Migration Plan

1. Extender el esquema de reportes sin exigir metadatos de comparación para informes existentes.
2. Probar compatibilidad del colector y validación del nuevo bloque con fixtures JSONL sintéticos, sin contenido de conversación.
3. Implementar el comparador emparejado y pruebas para pares válidos, sesiones compartidas, datos ausentes, criterios no coincidentes, deduplicación y mediana mínima.
4. Documentar cómo iniciar control/piloto en sesiones separadas y cómo suministrar JSONL explícitos.
5. Validar la herramienta y dejar la elección y autorización de los pares reales para una solicitud posterior.

El rollback consiste en dejar de usar el comparador y conservar los informes existentes. Los reportes sin el objeto opcional `comparison` siguen siendo válidos.
