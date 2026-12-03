## ADDED Requirements

### Requirement: Flujo reutilizable de validación del frontend

El repositorio MUST proporcionar una skill reutilizable que seleccione los comandos de validación del frontend existentes según el alcance solicitado, distinga entre pruebas focalizadas, verificaciones completas y E2E de navegador, e informe con precisión los resultados observados y las limitaciones del entorno.

#### Scenario: Cambio focalizado de frontend

- **WHEN** una tarea solicita o requiere validar un cambio localizado del frontend
- **THEN** la skill selecciona la prueba focalizada existente que corresponda y no ejecuta la suite completa del frontend salvo que se solicite o lo exija el cambio aprobado

#### Scenario: Verificación completa de calidad del frontend

- **WHEN** una tarea solicita una verificación completa del frontend o su plan de validación aprobado la exige
- **THEN** la skill usa el comando existente `npm --prefix frontend run check` e informa los resultados de lint, typecheck, pruebas unitarias y arquitectura

#### Scenario: Pruebas E2E de navegador del frontend

- **WHEN** se solicitan o requieren pruebas de navegador del frontend
- **THEN** la skill prefiere el comando E2E preparado existente, que administra sus servidores de prueba y puertos libres
- **AND** usa un navegador instalado y configurado explícitamente si está disponible, sin descargar uno automáticamente
- **AND** informa la ausencia de navegador, servicio o puerto requerido como un fallo del entorno, no como una prueba aprobada de la aplicación

#### Scenario: Suite E2E con configuración propia

- **WHEN** el cambio afecta un flujo frontend que tiene una suite E2E y configuración dedicadas
- **THEN** la skill selecciona el comando específico existente y respeta sus requisitos de build, navegador, puerto y servicios
- **AND** informa cualquier prerrequisito ausente sin sustituir esa suite por una verificación de cobertura distinta
