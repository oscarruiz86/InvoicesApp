# openspec-execution-governance Specification

## Purpose

Gobierna las ejecuciones de cambios OpenSpec para mantenerlas dentro del alcance aprobado, seleccionar contexto, especialistas y validaciones de forma proporcional, y producir evidencia medible sin repetir exploraciones innecesarias.

## Requirements

### Requirement: Manifiesto de ejecución derivado del cambio
Antes de implementar, el flujo MUST generar un manifiesto versionado que identifique el cambio, requisitos y tareas aplicables, áreas afectadas, riesgo, agentes requeridos, rutas esperadas, validaciones y límites de alcance.

#### Scenario: Cambio listo para analizar
- **WHEN** un cambio OpenSpec contiene los artefactos requeridos para implementación
- **THEN** el análisis produce un manifiesto válido antes de modificar código
- **AND** cada selección incluye la regla o evidencia que la originó

#### Scenario: Información insuficiente
- **WHEN** los artefactos no permiten determinar con seguridad el alcance, las rutas o una validación necesaria
- **THEN** el manifiesto queda bloqueado con las ambigüedades identificadas
- **AND** la ejecución solicita una decisión humana antes de modificar código

### Requirement: Contexto mínimo y reutilizable
El flujo MUST cargar inicialmente solo los artefactos, capacidades, módulos y referencias relacionados con el cambio, y MUST reutilizar el manifiesto y resúmenes especializados en lugar de repetir la exploración completa.

#### Scenario: Capacidad focalizada
- **WHEN** un cambio afecta una capacidad y un conjunto de módulos identificables
- **THEN** el contexto inicial excluye especificaciones, archivos históricos y referencias no relacionadas

#### Scenario: Especialista activado
- **WHEN** un especialista recibe una tarea derivada del manifiesto
- **THEN** recibe requisitos, rutas, restricciones y evidencia pertinente sin repetir el inventario general del repositorio

### Requirement: Enrutamiento condicional de especialistas
El flujo MUST seleccionar especialistas mediante reglas deterministas de área y riesgo antes de delegar trabajo, y MUST NOT activar un rol cuya competencia no esté afectada.

#### Scenario: Cambio exclusivamente visual
- **WHEN** el impacto se limita a presentación, accesibilidad, responsive o comportamiento visual
- **THEN** el enrutamiento puede activar UX
- **AND** no activa DBA

#### Scenario: Cambio exclusivamente backend sin impacto visual
- **WHEN** el impacto se limita a lógica o presentación HTTP del backend y no modifica experiencia visual
- **THEN** el enrutamiento no activa UX

#### Scenario: Cambio de persistencia MongoDB
- **WHEN** el cambio afecta colecciones, índices, consultas, transacciones, migraciones, retención o integridad de datos
- **THEN** el enrutamiento activa desarrollo y DBA
- **AND** selecciona las verificaciones de integración aplicables

#### Scenario: Cambio transversal o sensible
- **WHEN** el cambio cruza aplicaciones o módulos, altera contratos públicos, incorpora dependencias o afecta autorización, secretos, auditoría o datos sensibles
- **THEN** el enrutamiento activa revisión de arquitectura antes de la implementación
- **AND** incorpora la revisión de seguridad como responsabilidad puntual, sin crear un agente permanente adicional

#### Scenario: Cambio de riesgo bajo
- **WHEN** el cambio es localizado, sigue un patrón existente y sus validaciones son determinables
- **THEN** el flujo permite ejecutarlo sin subagentes

### Requirement: Escritura única y concurrencia limitada
Durante la ejecución normal, el flujo MUST asignar las modificaciones de código a un único agente de desarrollo y MUST limitar a dos los subagentes concurrentes, salvo una excepción humana explícita y registrada.

#### Scenario: Revisión especializada
- **WHEN** arquitectura, DBA, UX o QA participan en un cambio normal
- **THEN** entregan restricciones, hallazgos o evidencia al agente de desarrollo
- **AND** no modifican el código del cambio

#### Scenario: Se propone ampliar concurrencia
- **WHEN** una ejecución solicita más de dos subagentes concurrentes
- **THEN** el flujo se detiene hasta registrar la justificación y aprobación humana

### Requirement: Trazabilidad de modificaciones
Cada archivo modificado MUST relacionarse con al menos una tarea y un requisito del cambio, y cualquier ruta no prevista MUST justificarse como necesaria o bloquear la ejecución.

#### Scenario: Archivo dentro del alcance
- **WHEN** el agente modifica un archivo incluido en las rutas esperadas
- **THEN** la evidencia registra la tarea y el requisito que justifican la modificación

#### Scenario: Archivo fuera de las rutas previstas
- **WHEN** aparece una modificación fuera de las rutas esperadas
- **THEN** el flujo exige una justificación mínima vinculada al cambio o detiene la ejecución
- **AND** no acepta la modificación como mejora oportunista

#### Scenario: Cierre con modificación sin trazabilidad
- **WHEN** una verificación final encuentra un archivo sin tarea o requisito asociado
- **THEN** el cambio no puede marcarse como completado

### Requirement: Hallazgos fuera de alcance
Los problemas descubiertos que no sean necesarios para cumplir los requisitos MUST registrarse con impacto y evidencia, y MUST NOT corregirse ni incorporarse implícitamente al cambio.

#### Scenario: Problema preexistente no relacionado
- **WHEN** un agente detecta un defecto, refactorización o mejora sin relación necesaria con las tareas aprobadas
- **THEN** lo registra como hallazgo fuera de alcance
- **AND** continúa sin modificar el comportamiento relacionado con ese hallazgo

#### Scenario: Hallazgo bloqueante
- **WHEN** un hallazgo impide completar un requisito aprobado
- **THEN** el flujo detiene la tarea y solicita una decisión humana sobre la ampliación del alcance

### Requirement: Selección trazable de validaciones
El flujo MUST seleccionar primero comandos y harnesses existentes mediante reglas deterministas vinculadas a áreas y riesgos, y MUST registrar ejecuciones, resultados, omisiones y límites sin confundir evidencia histórica con actual.

#### Scenario: Validación conocida
- **WHEN** las áreas afectadas corresponden a una regla del registro de validaciones
- **THEN** el manifiesto incluye los comandos focalizados y finales aplicables

#### Scenario: QA analiza la cobertura
- **WHEN** un cambio tiene riesgo medio o alto, integración, regresión o validación final
- **THEN** QA revisa escenarios, cobertura y evidencia sin modificar código

#### Scenario: Validación no disponible
- **WHEN** una prueba requiere un servicio o entorno que no está disponible
- **THEN** se registra como no ejecutada con el motivo y el riesgo residual
- **AND** no se presenta como aprobada

### Requirement: Verificación retrospectiva sin reimplementación
El piloto MUST evaluar su enrutamiento sobre cambios archivados sin editar sus artefactos ni volver a implementar su código.

#### Scenario: Caso histórico pequeño
- **WHEN** se analiza `support-compact-dian-qr-format`
- **THEN** el resultado identifica capacidades, áreas, rutas, agentes y validaciones esperadas para un cambio localizado

#### Scenario: Caso histórico transversal
- **WHEN** se analiza `recover-offline-invoice-submissions`
- **THEN** el resultado identifica sus impactos frontend, backend, contrato, datos y UX sin ejecutar sus tareas archivadas

### Requirement: Medición honesta del piloto
Cada ejecución del piloto MUST registrar las métricas disponibles de consumo, coordinación, contexto, herramientas, retrabajo, alcance, duración y calidad, y MUST marcar como no disponible cualquier métrica que el entorno no exponga.

#### Scenario: Métricas disponibles
- **WHEN** termina una ejecución del piloto
- **THEN** el informe conserva valores, fuente de medición y resultado de validación

#### Scenario: Tokens no expuestos por el cliente
- **WHEN** el entorno no ofrece conteos confiables de tokens totales o de coordinación
- **THEN** el informe marca esas métricas como no disponibles con su motivo
- **AND** no las estima como si fueran observadas

#### Scenario: Contadores locales de sesión Codex
- **WHEN** la persona proporciona uno o más archivos de sesión Codex con eventos `token_count` válidos
- **THEN** el colector usa el contador acumulado final de cada sesión única y registra los tokens totales con su fuente e identificadores de sesión
- **AND** no conserva contenido de conversación ni descubre archivos de sesión automáticamente
- **AND** marca la atribución de tokens de coordinación como no disponible cuando la fuente no los desglosa por rol
- **AND** si faltan eventos válidos, marca tokens totales como no disponibles en vez de estimarlos

#### Scenario: Evaluación tras tres cambios comparables
- **WHEN** existen resultados de tres cambios reales comparables
- **THEN** el informe calcula la mediana observada y contrasta el objetivo experimental de reducción del 25 por ciento
- **AND** informa por separado calidad, cobertura y aprobación en primer intento

### Requirement: Comparación prospectiva emparejada de consumo
El flujo MUST calcular reducción de tokens solo cuando existe un par prospectivo elegible con una ejecución de control y otra del piloto, ambas con contadores totales observados y criterios de comparabilidad registrados. Los pares no elegibles MUST conservar su motivo y dejar la reducción como `unavailable`.

#### Scenario: Par prospectivo elegible
- **WHEN** dos cambios distintos comparten dominio principal, nivel de riesgo, perfil de modelo y cobertura de validaciones, tienen cada uno entre 4 y 8 tareas y menos de 20 rutas modificadas, y sus reportes declaran cohortes de control y piloto con sesiones dedicadas
- **THEN** el comparador calcula la reducción del par como porcentaje de tokens de control menos tokens de piloto respecto a tokens de control
- **AND** conserva las fuentes de contadores y los identificadores de sesión sin copiar contenido de conversación

#### Scenario: Contador o sesión no elegible
- **WHEN** falta un contador total observado, se declara una sesión compartida o desconocida, hay identificadores de sesión contradictorios o no se cumplen los criterios del par
- **THEN** el resultado marca la reducción como `unavailable` con el motivo
- **AND** no usa ese par para calcular la mediana

#### Scenario: Mediana sin tres pares válidos
- **WHEN** hay menos de tres pares prospectivos elegibles con una reducción calculada
- **THEN** el resultado de reducción agregada queda `unavailable` e informa cuántos pares válidos existen
- **AND** no infiere valores de comparadores históricos, tamaños de archivos, prompts ni límites de cuenta

#### Scenario: Mediana con tres pares válidos
- **WHEN** hay al menos tres pares prospectivos elegibles con reducción calculada
- **THEN** el informe calcula la mediana de las reducciones por par y la contrasta con el objetivo experimental del 25 por ciento
- **AND** informa aparte calidad, cobertura, duración, desviaciones y aprobación en primer intento
- **AND** no convierte el objetivo en un gate contractual

### Requirement: Compatibilidad con el flujo OpenSpec existente
La gobernanza MUST complementar las skills y artefactos OpenSpec actuales sin iniciar implementación durante propuesta, alterar cambios archivados ni automatizar commits, pushes, pull requests o despliegues.

#### Scenario: Propuesta completada
- **WHEN** los artefactos de planificación quedan listos
- **THEN** el flujo se detiene hasta una solicitud explícita de aplicación

#### Scenario: Ejecución gobernada
- **WHEN** se autoriza aplicar un cambio futuro
- **THEN** la gobernanza consume sus artefactos existentes sin reemplazar el ciclo de propuesta, aplicación, sincronización y archivo
