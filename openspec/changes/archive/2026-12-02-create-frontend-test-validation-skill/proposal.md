# Proposal

## Why

Las verificaciones del frontend se ejecutan con varios comandos y tienen coberturas y requisitos de entorno distintos. Las pruebas de navegador pueden fallar antes de probar la aplicación si falta el navegador de Playwright, el puerto está ocupado o no están disponibles los servicios; repetir la preparación consume tiempo y puede confundir fallos del entorno con fallos del código.

## What Changes

- Crear una skill del repositorio que seleccione pruebas focalizadas, la verificación completa del frontend o pruebas E2E de navegador según el alcance solicitado.
- Reutilizar los scripts del frontend y el arnés E2E preparado que ya existen; no añadir otro lanzador de pruebas.
- Documentar los requisitos de navegador y servicios, el manejo seguro de puertos y procesos, y cómo informar resultados y limitaciones exactos.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `testing-quality`: definir un flujo reutilizable de validación del frontend que se ajuste al alcance solicitado.

## Impact

- Añadir `.agents/skills/run-frontend-tests/SKILL.md` y sus metadatos de interfaz; permitir que esta skill se versione sin dejar de ignorar las demás cachés locales de agentes.
- Añadir un delta a `openspec/specs/testing-quality/spec.md`.
- Reutilizar `frontend/package.json`, `frontend/playwright.config.ts` y `scripts/test-vehicle-management-e2e.mjs` sin cambiar código de la aplicación, dependencias ni lanzadores de pruebas existentes.
