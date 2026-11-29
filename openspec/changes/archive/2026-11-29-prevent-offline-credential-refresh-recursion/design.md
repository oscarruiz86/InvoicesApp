# Design

## Context

Ver `proposal.md` para el incidente. Las restricciones técnicas relevantes son las especificaciones `frontend-shell` y `invoice-sync`: la primera ya exige una renovación concurrente acotada; la segunda ya exige preparación idempotente y cancelable. El comportamiento observado viola ambas. La emisión actual entrega `201` por solicitud y el cliente no aporta una clave idempotente al endpoint.

## Goals / Non-Goals

**Goals:**

- Alinear los disparadores de preparación con cambios semánticos del contexto, no con cada emisión de los stores.
- Hacer segura la renovación incluso si suscriptores reaccionan de forma sincrónica a `refreshing`.
- Preservar la distinción entre rechazo de autenticación confirmado y fallo temporal de transporte.
- Reducir emisiones verificablemente a una por contexto vigente y permitir recuperación explícita.

**Non-Goals:**

- Cambiar expiraciones de Keycloak, el flujo SSO o forzar `prompt=login`.
- Cambiar firma, alcance o TTL máximo de credenciales offline.
- Cambiar el formato, alcance o TTL de la credencial.
- Evitar que lleguen solicitudes concurrentes al endpoint; la idempotencia garantiza que reciban una sola credencial vigente común.

## Decisions

1. **Instalar la promesa de renovación antes de publicar estado.** En `keycloak-session.ts`, crear y asignar la promesa single-flight antes de emitir `refreshing` o invocar callbacks que puedan llamar de nuevo a `getAccessToken()`. Limpiar la referencia en `finally` solo si sigue apuntando a esa misma operación. Conservar el control de generación/logout existente para ignorar resultados tardíos. Se elige este orden sobre bloquear listeners porque evita una ventana de reentrada sin silenciar cambios legítimos de UI.

2. **Separar eventos de store de la clave de preparación.** En `app.tsx`, suscripciones pueden seguir observando auth, autorización y contexto, pero `OfflinePreparationLifecycle` debe comparar una clave normalizada derivada del sujeto, tercero, generación del contexto y grants de conductor. Cambios de token, status `refreshing` y emisiones periódicas sin diferencias en esa clave no disparan la preparación. Cambios materiales cancelan o invalidan la ejecución previa. Para detectar cambios de asignación externa, reconciliar al recuperar conexión, al volver al foco y cada cinco minutos con la aplicación visible.

3. **Un único trabajo por clave y reutilización validada antes de POST.** En `offline-preparation.ts`, compartir la promesa para llamadas concurrentes con la misma clave. Antes de solicitar asignaciones/emitir, leer la credencial persistida y verificar firma, sujeto, tercero, expiración y conjunto de asignaciones; reutilizarla si coincide. Si la política de asignaciones no permite comparación segura, refrescar asignaciones primero y emitir solo tras detectar diferencia. El estado `ready` debe seguir derivándose de una credencial verificada, nunca de una coincidencia de metadatos sin verificar.

4. **Idempotencia compartida en el servidor.** Derivar una huella SHA-256 de sujeto, tercero, TTL efectivo y pares de asignación/vehículo canonizados; no aceptar la huella del cliente como autoridad. Persistir resultado y expiración en MongoDB con índice único por huella e índice TTL. Leer solo resultados no expirados, y para carreras de inserción devolver a todos el documento ganador tras conflicto de unicidad. Validar autorización y elegibilidad antes de servir una credencial almacenada. Esto funciona entre pestañas e instancias conectadas a la misma base, sin agregar una clave enviada por el cliente. No almacena tokens de acceso ni entradas crudas; el JWT offline queda guardado como el resultado idempotente y requiere controles de acceso/cifrado en reposo del clúster.

5. **Reintentos explícitos y acotados.** Los fallos temporales dejan preparación reintentable; no crear un ciclo de retry automático por cada emisión de store. Reintentar con backoff limitado y ante recuperación de conexión/acción explícita, cancelando timers al cambiar contexto o cerrar sesión. Registrar causa y contador/tiempo de retry sin registrar tokens, QR ni contenido sensible.

6. **Clasificar errores por evidencia del proveedor.** Mantener `SESSION_EXPIRED` solo para respuestas que el adaptador de Keycloak identifique como rechazo definitivo (por ejemplo `invalid_grant`) y para 401 de recurso protegido tras la política de renovación definida. `ERR_CONNECTION_CLOSED`, timeout y errores sin respuesta se clasifican como transitorios: bloquear llamadas protegidas hasta verificación, mantener datos de identidad solo en memoria y ofrecer recuperar/reintentar. No borrar datos persistidos de captura offline ni cambiar login SSO silencioso. La implementación debe confirmar las formas concretas de error que expone la versión instalada del SDK y probarlas; no inferir expiración a partir de “online” solamente.

## Risks / Trade-offs

- [La comparación de asignaciones puede ser costosa o depender de datos que cambian de forma asíncrona] → Canonicalizar IDs estables y generación/contexto; probar altas, bajas, reordenamiento y respuesta fuera de orden.
- [Una credencial persistida puede parecer vigente pero tener firma o contexto inválido] → Verificar firma, expiración y claims antes de reutilizar; ante incertidumbre no habilitar captura y volver a preparar una vez.
- [La versión de Keycloak puede exponer errores de refresh con formas distintas] → Añadir pruebas con errores reales/representativos del adaptador y tratar errores desconocidos como transitorios, no como logout confirmado.
- [La disponibilidad de MongoDB afecta la idempotencia compartida] → Si no se puede consultar o persistir el resultado, responder error temporal sin emitir una credencial que no pueda registrarse; permitir reintento.
- [El documento cacheado contiene el JWT offline] → Limitar lectura al endpoint autenticado, evitar logs y auditorías con el payload, establecer TTL a su expiración y exigir cifrado en reposo y controles de acceso de MongoDB.
- [Carrera entre expiración y nueva emisión puede producir conflictos de índice] → Recuperar el documento vigente ganador o reintentar la sustitución vencida de manera acotada; probar en Mongo real con dos procesos concurrentes.
- [Conservar identidad en memoria durante una caída puede dejar la pantalla temporalmente bloqueada] → Mostrar estado recuperable con reintento y no permitir llamadas protegidas con token cuya validez no fue confirmada.

## Migration Plan

1. Implementar la promesa single-flight y clasificación de error con pruebas unitarias antes de cambiar el lifecycle offline.
2. Crear índice Mongo idempotente/TLL de forma perezosa como los otros repositorios; verificar su compatibilidad con el clúster y probar carreras entre procesos.
3. Cambiar el disparador y la preparación; probar con mocks que múltiples emisiones de stores producen una sola emisión, que cambio de contexto invalida trabajo anterior y que ticket vigente se reutiliza.
4. Desplegar a `development` y observar en Network que las emisiones no generan credenciales distintas por pestaña ni se repiten por cada ciclo de permisos/token; observar recuperación con Mongo no disponible.
5. Promover por el flujo de PR existente. El rollback es revertir el código; la colección con TTL puede permanecer y autocaducar sin migración destructiva ni cambios a Keycloak.
