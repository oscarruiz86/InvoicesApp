# Tasks

## 1. Skill y selección de validaciones

- [x] 1.1 Confirmar la cobertura de los comandos de frontend y los requisitos E2E preparados mediante los scripts del paquete, la configuración de Playwright y el arnés de pruebas existente.
- [x] 1.2 Crear `.agents/skills/run-frontend-tests/SKILL.md` con selección entre Vitest focalizado, `check` completo y E2E preparado; mantener proporcionales las pruebas ejecutadas.
- [x] 1.3 Documentar los requisitos del ejecutable del navegador y del entorno, el manejo seguro de procesos y puertos, y el registro exacto de resultados, sin añadir un lanzador duplicado.
- [x] 1.4 Añadir metadatos breves de interfaz coherentes con el nombre y alcance de la skill y con su política de invocación automática.
- [x] 1.5 Permitir en `.gitignore` la versión de esta skill concreta y conservar ignoradas las demás cachés locales de agentes.

## 2. Validación y trazabilidad

- [x] 2.1 Validar la estructura de la skill con `scripts/quick_validate.py` y validar este cambio OpenSpec en modo estricto.
- [x] 2.2 Ejecutar `git diff --check` y confirmar que cada archivo modificado corresponde a este requisito de la skill, sin cambios en el producto frontend ni en los lanzadores de prueba existentes.
