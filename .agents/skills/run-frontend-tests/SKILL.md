---
name: run-frontend-tests
description: Selecciona y ejecuta pruebas y verificaciones del frontend de este repositorio, desde pruebas unitarias focalizadas hasta el chequeo completo y E2E en navegador.
---

# Validar el frontend

Usa esta skill cuando se solicite ejecutar pruebas o verificaciones del frontend, o cuando una tarea aprobada requiera validarlas. Elige las verificaciones según el alcance; que la skill admita todos los niveles no significa que debas ejecutar la suite completa en cada cambio.

## Selección de verificaciones

- **Prueba unitaria focalizada:** identifica la prueba relacionada con los archivos modificados y ejecuta solo esa prueba. Desde la raíz del repositorio:

  ```sh
  npm --prefix frontend test -- tests/unit/<archivo>.test.tsx
  ```

  Usa `rg` para encontrar pruebas relacionadas si no se conoce la ruta. No reemplaces la prueba focalizada por toda la suite salvo que se solicite o lo exija el plan aprobado.

- **Chequeo completo del frontend:** ejecuta `npm --prefix frontend run check` cuando se solicite una verificación completa o el plan aprobado la requiera. Este comando agrupa lint, TypeScript, todas las pruebas Vitest y arquitectura; informa cada resultado observable y no lo presentes como evidencia E2E.

- **Pruebas E2E:** prefiere `npm --prefix frontend run test:e2e:prepared`. Reutiliza el arnés existente `scripts/test-vehicle-management-e2e.mjs`, que inicia los servidores de prueba con puertos libres y detiene los procesos que él mismo creó. Antes de lanzarlo, confirma que exista el servidor autónomo requerido del backend (`backend/.next/standalone/server.js`). Si falta, revisa los scripts de build existentes y reporta el prerrequisito; no improvises ni afirmes que E2E pasó.

- **Suites E2E específicas:** si la tarea afecta sincronización de facturas sin conexión, usa `npm --prefix frontend run test:e2e:offline-invoice-sync`; para el shell sin conexión, usa `npm --prefix frontend run test:e2e:offline-shell`, que construye su modo de prueba y levanta la vista previa. Revisa el script y la configuración específicos, incluidos sus requisitos de navegador y puerto. Si el modo específico no puede iniciarse, informa el bloqueo; usa la suite preparada completa solo cuando sea una alternativa proporcional.

- **E2E con entorno ya preparado:** `npm --prefix frontend run test:e2e` usa el puerto configurado por `OFFLINE_INVOICE_E2E_PORT` o, por defecto, el 5198. Úsalo cuando el entorno requerido esté listo. Si el puerto está ocupado, no detengas el proceso ajeno; selecciona el arnés preparado o informa el bloqueo.

## Navegador y entorno

- Playwright usa Chromium. Si el Chromium administrado por Playwright no está disponible y se conoce un navegador instalado, se puede indicar mediante `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. En PowerShell, por ejemplo:

  ```powershell
  $env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
  npm --prefix frontend run test:e2e:prepared
  ```

- No descargues navegadores automáticamente ni termines procesos que esta ejecución no haya iniciado. Si faltan navegador, servicio, artefacto o puerto, registra la prueba como bloqueada o fallida por el entorno y explica la causa observada.
- No agregues un lanzador de pruebas nuevo mientras el arnés existente cubra la necesidad. Consulta `frontend/package.json`, `frontend/playwright.config.ts` y el script preparado si sus contratos o rutas cambian.

## Registro de resultados

Informa el comando exacto, directorio de trabajo, configuración ambiental relevante, código de salida, cantidad de pruebas aprobadas/fallidas/omitidas cuando la herramienta la entregue, advertencias y límites. Separa fallos de preparación del entorno de fallos de la aplicación. No infieras un resultado final cuando una ejecución quede interrumpida o no produzca resumen.
