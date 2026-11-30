# Proposal

## Why

Hay submissions offline que permanecen pendientes: después de recibir y guardar la imagen temporal, un fallo al procesar la factura podía eliminar el archivo aunque la submission persistida todavía lo referenciara. El reintento encontraba `ENOENT`. Además, algunos conflictos de idempotencia se clasificaban como temporales. El despliegue actual usa una sola instancia, por lo que no hace falta añadir un almacén compartido para corregir este flujo.

## What Changes

- Reutilizar el almacenamiento local de imágenes ya configurado y corregir su ciclo de vida: conservar el adjunto mientras la submission persistida siga pendiente, y limpiarlo solo cuando el envío se resuelva o venza su retención.
- Para submissions QR históricas cuyo adjunto opcional ya no existe, sincronizar el QR sin imagen y retirar la referencia huérfana. Para MANUAL, pasar a corrección requerida e indicar que se debe adjuntar otra imagen.
- Reconciliar los conflictos de idempotencia con la factura existente; si la misma clave representa datos distintos y no se puede reconciliar, detener el reintento automático, conservar el borrador y mostrar una acción segura de corrección/revisión con referencia de soporte.
- Añadir recuperación controlada para registros pendientes afectados, sin crear una nueva clave ni duplicar facturas automáticamente.

## Capabilities

### New Capabilities

### Modified Capabilities
- `invoice-sync`: retención y recuperación del adjunto temporal, y finalización accionable de conflictos de idempotencia.

## Impact

Backend: servicio/repositorio de submissions offline, ciclo de vida del almacenamiento local temporal, respuestas HTTP y pruebas. Frontend: clasificación del conflicto de idempotencia y mensajes/estado de corrección de la cola. OpenAPI y guía de soporte: documentar respuestas y recuperación. No se agrega otro proveedor de almacenamiento ni se cambia el formato QR o el almacenamiento permanente de facturas.
