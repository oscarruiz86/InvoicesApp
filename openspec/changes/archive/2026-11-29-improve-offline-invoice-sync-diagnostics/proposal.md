# Proposal

## Why

La sincronización de facturas offline puede fallar con un `SUBMISSION_STORAGE_UNAVAILABLE` genérico, sin identificar el registro afectado ni explicar qué acción puede tomar el conductor. Además, un fallo temporal puede interrumpir el procesamiento de la cola y la pantalla no ofrece una acción única y clara para enviar los pendientes.

## What Changes

- Reemplazar los reintentos distribuidos por factura por una acción única para sincronizar los registros pendientes; mantener las acciones de consulta y corrección que correspondan a cada registro.
- Procesar cada envío como una unidad independiente: reflejar qué factura se está procesando y continuar con los demás registros elegibles después de un error temporal.
- Clasificar los errores por etapa y causa operativa en backend, registrar una referencia de diagnóstico sin incluir credenciales ni datos sensibles, y conservar respuestas seguras y accionables para el conductor.
- Mostrar el estado y el mensaje asociado a cada registro, incluyendo cuál falló, si puede reintentarse y qué debe corregirse, sin atribuir el error a otra factura.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `invoice-sync`: definir el envío por lote con progreso por registro, continuidad ante fallos independientes y mensajes de error con contexto seguro y útil.

## Impact

- Frontend: cola offline, acciones de pendientes y mensajes de estado por factura.
- Backend: recepción y procesamiento de envíos, persistencia de submissions e imágenes, clasificación de errores y registro diagnóstico.
- API: respuestas temporales con código estable y referencia de diagnóstico; sin exponer detalles internos, tokens, contenido QR ni imágenes.
