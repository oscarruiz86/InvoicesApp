# Proposal

## Why

La cola de facturas por sincronizar identifica las capturas QR con el texto genérico `Factura QR`, aunque el contenido guardado ya incluye un número de factura interpretable. Al pasar a `En revisión`, además minimiza el registro como si fuera terminal y pierde los datos necesarios para mostrar su detalle. La captura online y offline debe mantener una experiencia QR coherente sin cambiar el formulario inline Manual existente.

## What Changes

- Mostrar el número de factura interpretado en cada registro de la cola pendiente, tanto para capturas QR como manuales.
- Usar la misma identificación legible en la tarjeta móvil, la tabla de escritorio, el aviso del registro en procesamiento y los rechazos locales relacionados con la cola.
- Conservar un rótulo genérico seguro cuando una captura QR heredada o dañada no pueda interpretarse, sin exponer el contenido QR original.
- Conservar intacto el formulario inline Manual de la captura online y abrir el flujo QR existente en un diálogo separado desde `Registrar desde QR`.
- Reutilizar entre captura ordinaria y offline los componentes presentacionales de selección de asignación, campos manuales, lectura QR, vista previa y adjuntos, manteniendo estrategias de guardado distintas.
- Preservar el borrador manual al volver o cancelar QR, liberar los recursos de cámara al salir y mantener la edición de facturas separada.
- En los adjuntos online y offline, ofrecer `Tomar foto` y `Seleccionar archivo` mediante un diálogo solo en dispositivos móviles; en escritorio, abrir directamente el selector de archivos.
- Reducir el espacio vertical de los avisos offline, mostrar el éxito de guardado como notificación temporal, expandir los botones de adjunto al ancho disponible y mantener legible la instrucción de lectura QR móvil.
- En la revisión de una lectura QR offline, conservar el resumen rellenado y ofrecer la asignación compartida antes de guardar el registro QR.
- Permitir abrir la imagen local desde el detalle de un registro pendiente cuando exista un adjunto, reutilizando el visor accesible de facturas y sin mostrar una acción vacía para capturas sin imagen.
- Tratar `En revisión` como un estado no terminal: conservar localmente campos, contenido QR e imagen para consultar el detalle, excluir el registro de reintentos de envío y retirarlo solo después de una resolución definitiva.
- Recuperar los conflictos ya minimizados desde el detalle autenticado del envío mediante campos permitidos e indicador de imagen, sin devolver contenido QR, candidatos ni datos de otros propietarios.
- Permitir que el DRIVER consulte bajo demanda la imagen temporal de su propio envío en revisión, conservando el acceso administrativo existente y las respuestas privadas sin caché.
- Cubrir la presentación con pruebas unitarias y E2E para evitar que vuelva a aparecer `Factura QR` cuando el número está disponible.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `invoice-sync`: la cola offline identificará cada captura, conservará el detalle de conflictos nuevos y recuperará de forma segura los conflictos ya minimizados.
- `invoice-management`: el formulario inline Manual existente conservará su interacción y dará acceso al flujo QR separado, sin alterar las reglas de creación de cada origen.
- `invoice-qr-scanning`: la acción `Registrar desde QR` abrirá el diálogo QR separado, preservando el borrador Manual, liberando recursos y adaptando el selector de imagen al dispositivo.

## Impact

- Frontend de facturas: presentación de la cola, cálculo del nombre legible, visor de imagen local del registro pendiente y composición de la captura ordinaria/offline.
- Backend de sincronización: detalle propio del envío con `reviewFields` permitidos e `imageAvailable`, más lectura de imagen autorizada para el DRIVER propietario.
- Contratos frontend y OpenAPI del detalle e imagen de envíos offline.
- Componentes presentacionales compartidos para captura manual y QR; los adaptadores de guardado online y offline conservan sus responsabilidades actuales.
- Pruebas unitarias, de autorización, contrato, responsive y E2E de alta y sincronización offline.
- Sin migraciones de MongoDB o IndexedDB, cambios de dependencias ni exposición del QR original.
