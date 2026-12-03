# Design

## Context

El frontend ya ofrece los comandos `lint`, `typecheck`, `test`, `test:architecture`, `check` y `test:e2e`. El comando E2E preparado inicia servidores aislados para pruebas en puertos libres; Playwright también acepta la ruta a un ejecutable de Chromium instalado mediante `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.

## Goals / Non-Goals

**Objetivos:**
- Darle a Codex un punto de entrada fácil de encontrar para seleccionar y ejecutar verificaciones del frontend.
- Preferir una prueba focalizada cuando solo se necesita verificar un cambio acotado; usar `check` completo cuando se solicite o lo exija el cambio.
- Usar el arnés E2E preparado para las pruebas de navegador que necesiten el entorno de la aplicación.
- Registrar con exactitud los comandos, el entorno, los resultados y las verificaciones omitidas.

**Exclusiones:**
- Añadir o modificar comportamiento de la aplicación frontend, dependencias o suites de pruebas.
- Duplicar la preparación de servidores E2E existente.
- Descargar navegadores automáticamente, terminar procesos ajenos o declarar aprobada una verificación cuando falló la preparación.

## Decisions

- Crear `.agents/skills/run-frontend-tests/SKILL.md` como flujo reutilizable; su descripción cubrirá los distintos tipos de pruebas del frontend y las instrucciones elegirán según el alcance solicitado.
- Añadir una excepción específica en `.gitignore` para versionar esta skill y mantener ignoradas las demás cachés locales de agentes.
- Para pruebas unitarias focalizadas, invocar el comando Vitest existente del frontend con la ruta de la prueba afectada. Para una verificación local completa, usar `npm --prefix frontend run check`, que cubre lint, TypeScript, pruebas unitarias y arquitectura.
- Para pruebas de navegador, preferir `npm --prefix frontend run test:e2e:prepared`; este comando administra sus servidores y selecciona puertos libres. Respetar `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` si se configuró explícitamente; si no hay un navegador utilizable, informar el requisito pendiente en vez de instalar uno automáticamente.
- Para flujos con configuración E2E propia, dirigir la solicitud a `test:e2e:offline-invoice-sync` o `test:e2e:offline-shell` según el alcance, consultando sus prerrequisitos específicos antes de ejecutarlos.
- Mantener proporcionales las solicitudes habituales: la skill admite todas las capas de validación existentes del frontend, pero no ejecuta siempre la suite completa ante un cambio focalizado.

## Risks / Trade-offs

- El lanzador E2E preparado depende del artefacto autónomo del backend. Si no existe o no puede iniciarse, la skill debe informar el requisito pendiente y no sustituirlo por una verificación más débil como si fuera evidencia E2E.
- Una descripción demasiado amplia podría activar la skill para solicitudes ajenas; sus instrucciones deben limitarla a tareas de validación del frontend.
