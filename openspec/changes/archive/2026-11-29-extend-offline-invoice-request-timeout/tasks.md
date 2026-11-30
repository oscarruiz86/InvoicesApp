# Tasks

## 1. Timeout de sincronización offline

- [x] 1.1 Aplicar un timeout de 30 segundos a las rutas `invoice-sync/` y conservar el límite de cinco segundos para las demás rutas; verificado revisando el diff de `protected-http.ts`.
- [x] 1.2 Conservar el comportamiento de reintento idempotente existente y comprobar que no se modificaron las claves ni los payloads.
- [x] 1.3 Ejecutar `git diff --check` para verificar el formato de los cambios.

## Workflow follow-up

- Sincronizar el delta `invoice-sync` con las especificaciones principales y verificar que no queden diferencias pendientes.
- Archivar esta propuesta una vez sincronizada.
- Crear un commit local con el cambio documentado y archivado.
