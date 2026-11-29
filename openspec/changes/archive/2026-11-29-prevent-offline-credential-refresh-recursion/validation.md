# Validation

## 2026-11-29 — entorno integrado de desarrollo

- Se abrió la WebApp montada desde la rama `openspec/prevent-offline-credential-refresh-recursion` contra los contenedores locales de frontend, backend, Keycloak y MongoDB.
- La primera observación detectó el ciclo residual: en un minuto hubo 0 `POST offline-credential`, 15 consultas de `assignments` y 101 de `permissions`. La lectura de permisos que provocaba una renovación era abortada por la propia revisión nueva del token, iniciando otra lectura.
- Después de conservar la lectura de permisos activa durante esa renovación, la medición de dos minutos mostró 0 `POST offline-credential`, 1 reconciliación de `assignments` y 4 revisiones de `permissions`, correspondientes al intervalo configurado de 30 segundos y no a un ciclo recursivo.
- La captura offline permaneció lista con una credencial verificada y no hubo errores ni advertencias en la consola durante la observación estable de un minuto.
- Los fallos de renovación de red, timeout y respuestas no definitivas quedan en `SESSION_UNAVAILABLE`; las pruebas verifican que solo el rechazo definitivo del adaptador o un 401 protegido invalidan la sesión. La UI observada no presentó “Sesión expirada” ante el estado recuperable.
- MongoDB real confirmó carrera entre repositorios, reemplazo tras expiración, índices único/TTL y respuesta temporal `503 STORAGE_UNAVAILABLE` sin firmar ni devolver una credencial cuando el almacenamiento no está disponible.
