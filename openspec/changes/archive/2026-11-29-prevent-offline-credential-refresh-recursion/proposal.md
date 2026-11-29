# Proposal

## Why

En producción, la preparación de captura offline vuelve a emitir credenciales repetidamente y el navegador registra `Maximum call stack size exceeded`; después la aplicación muestra “Sesión expirada” aunque Keycloak puede conservar su sesión SSO. La causa coincide con dos incumplimientos de contratos existentes: la preparación se reinicia ante estados transitorios de autenticación/autorización y la renovación publica `refreshing` antes de registrar su promesa compartida, permitiendo reentrada síncrona.

## What Changes

- Hacer la renovación OIDC genuinamente single-flight antes de notificar cambios de estado, impedir reentrada y descartar resultados tardíos.
- Disparar la preparación offline solo por cambios materiales de sujeto, tercero, generación de contexto o vigencia/asignaciones que requieran actualización; no por transiciones `refreshing`/`authenticated` ni revisiones de token.
- Deduplicar preparaciones simultáneas por clave de contexto, reutilizar la credencial firmada vigente cuando coincida con las asignaciones activas y reintentar de forma explícita tras fallos temporales sin emitir tickets repetidos.
- Hacer idempotente la emisión en el servidor entre pestañas e instancias: para el mismo sujeto, tercero y conjunto de asignaciones activas, responder con la misma credencial firmada vigente, almacenada de forma compartida con expiración acotada.
- Distinguir rechazo definitivo de credenciales de fallos de transporte/timeout al renovar. Solo el rechazo definitivo o un 401 protegido confirmado terminará la sesión local; errores temporales mostrarán recuperación sin afirmar que Keycloak cerró SSO.
- Añadir pruebas de regresión para reentrada, frecuencia de emisión, cambio de contexto, renovación concurrente, fallos temporales y expiración confirmada.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `frontend-shell`: la renovación debe ser reentrante-segura y los fallos temporales no deben presentarse como expiración confirmada.
- `invoice-sync`: la preparación debe cumplir de forma observable su idempotencia por sujeto, tercero y generación de contexto, reutilizando credenciales válidas y limitando reintentos.

## Impact

- Frontend: `keycloak-session.ts`, `app.tsx`, `offline-preparation.ts`, stores de autenticación/autorización y sus pruebas unitarias.
- Contrato de UI de autenticación, estado de preparación offline y persistencia compartida de resultados de emisión; el formato JWT sigue igual. El servidor devolverá la credencial vigente para el mismo contexto.
- No requiere cambios a expiraciones del realm de Keycloak. El login silencioso mediante SSO existente se conserva; pedir credenciales de nuevo con `prompt=login` queda fuera de alcance.
