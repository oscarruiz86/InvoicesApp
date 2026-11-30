# Design

## Context

See `proposal.md` - Why and the deltas for `invoice-sync`, `invoice-management` and `invoice-qr-scanning`. Los registros offline manuales guardan `invoiceNumber` directamente; los QR conservan `qrContent`, que `parseInvoiceQr` ya interpreta. La sincronización actual borra payload e imagen al entrar en `CONFLICT`, mientras el detalle propio del servidor solo devuelve estado. La página principal usa un `FormDialog` manual y un segundo diálogo QR; la pantalla offline ya compone ambos modos, pero repite controles equivalentes.

## Goals / Non-Goals

**Goals:**

- Producir una etiqueta legible y consistente para cualquier registro offline desde los datos locales existentes.
- Conservar el formulario inline Manual online y abrir el flujo QR separado desde una acción explícita; mantener un formulario Manual offline y un diálogo QR separado.
- Compartir componentes presentacionales y reglas de interacción sin acoplar el guardado online con la persistencia local.
- Preservar borradores válidos y garantizar que volver, cancelar o cambiar de contexto libere los recursos QR.
- Mostrar la selección de fuente `Tomar foto`/`Seleccionar archivo` solo en móviles; abrir directamente el selector de archivo en escritorio.
- Reducir la altura de avisos offline, alinear y expandir botones de adjunto, y asegurar que las instrucciones y controles QR se ajusten a la pantalla móvil.
- Presentar los datos QR leídos en su formulario de revisión junto con la asignación compartida, sin sustituir ni perder el borrador Manual.
- Consultar la imagen de un registro pendiente mediante el visor accesible existente, sin transferirla ni revelar su ubicación local.
- Mantener disponible el detalle completo de una captura en revisión hasta que el servidor publique su resolución terminal.
- Recuperar de forma autorizada los conflictos que ya fueron minimizados antes de este cambio.

**Non-Goals:**

- Cambiar rutas HTTP, reglas de creación/resolución, esquema de MongoDB, versión de IndexedDB o el parser QR.
- Unificar la edición de facturas existentes con el alta ni permitir cambiar el origen durante una edición.
- Convertir la imagen usada para leer el QR en adjunto automático o mostrar el contenido QR original.
- Añadir dependencias o migraciones de datos.

## Decisions

### Centralizar la etiqueta de presentación del registro local

La presentación obtendrá el resumen con la interpretación existente y derivará una única etiqueta: `Factura <número>` cuando `invoiceNumber` sea no vacío; `Factura QR` o `Factura manual` como fallback según el origen. Tabla, tarjeta, progreso y rechazo local consumirán la misma función.

Se descarta persistir un número duplicado para QR porque las capturas actuales ya contienen la fuente canónica y una migración podría desincronizar ambos valores.

### Considerar el conflicto como estado no terminal

La minimización local se limitará a resultados terminales. Cuando el servidor devuelva `CONFLICT`, el registro conservará su payload Manual o QR y su imagen, además de `serverSubmissionId`, estado y mensaje. El sincronizador excluirá ese registro del lote de presentación y usará el identificador del servidor únicamente para consultar cambios de estado.

Al recibir `SYNCHRONIZED`, `LINKED` o `REJECTED`, la cola eliminará el registro completo como hasta ahora. Se descarta reconstruir el detalle desde el endpoint administrativo de conflictos: el DRIVER ya posee el borrador, esa API tiene otro límite de autorización y la consulta local debe funcionar sin conexión.

### Recuperar conflictos antiguos desde el contrato propio

`GET /api/invoice-sync/submissions/{id}` conservará los campos actuales y añadirá `reviewFields` e `imageAvailable` para el DRIVER propietario. `reviewFields` se derivará en servidor mediante la misma allowlist usada por revisión administrativa; nunca incluirá `qrContent`, candidatos ni datos de resolución administrativa adicionales. La respuesta seguirá usando `Cache-Control: no-store`.

El endpoint existente de imagen autorizará dos caminos explícitos: `THIRD_PARTY_ADMIN` vigente dentro de su tercero, o DRIVER cuyo sujeto sea propietario del envío en ese tercero. Ambos caminos exigirán un conflicto vigente con referencia de imagen y conservarán validación de tipo, tamaño, hash y respuesta privada sin caché. Se descarta reutilizar la lista administrativa porque expondría un límite de autorización más amplio del necesario.

Al consultar el estado de un conflicto, el cliente conservará el payload original si existe. Si está vacío por la minimización histórica, copiará únicamente `reviewFields` al payload local para permitir detalle posterior; la vista previa QR aceptará esos campos derivados como fallback sin fingir que recuperó el QR original. `imageAvailable` permanecerá como estado remoto de la vista y la imagen se descargará solo al abrir el visor, evitando persistir una segunda copia.

### Reutilizar el visor para imágenes locales pendientes

El detalle pendiente mostrará `Ver imagen` cuando exista `OfflineInvoiceRecord.image` o el detalle propio informe `imageAvailable`. Para una imagen local creará la URL temporal directamente; para una imagen remota la solicitará bajo demanda y mostrará carga/error recuperable. En ambos casos entregará la URL al `ImageViewerDialog` compartido y la revocará al cerrar, cambiar de registro o desmontar la vista.

La página principal y la pantalla offline reutilizarán la misma pieza de presentación o helper de ciclo de vida. Se descarta incorporar la imagen como `data:` URL o volver a persistir la copia remota: ambas opciones duplican memoria o cambian el límite de privacidad del flujo offline.

### Extraer componentes de captura controlados

Se extraerán piezas presentacionales reutilizables para asignación, campos manuales, importes, selección/previsualización de adjunto y resumen QR. Recibirán valores, errores y callbacks; no accederán directamente a API, IndexedDB, contexto ni credenciales. El formulario inline existente no se sustituirá por navegación de pestañas.

El flujo ordinario y la pantalla offline seguirán siendo orquestadores distintos. El primero confirmará mediante `InvoiceApi` o conservará una copia local ante un fallo transitorio; el segundo guardará deliberadamente en `OfflineInvoiceQueuePort`. Se descarta compartir un único componente con toda la lógica porque mezclaría autorización, idempotencia y ciclos de vida diferentes.

### Mantener formulario inline y diálogo QR separado

`Capturar factura` conservará el formulario inline Manual existente con sus campos y acciones. `Registrar desde QR` abrirá el diálogo QR separado existente y `Volver al registro manual` cerrará QR sin perder el formulario ni la imagen manual. El guardado y la imagen de cada origen seguirán siendo independientes. La edición existente seguirá usando su formulario actual.

Se reemplazarán los botones `Registrar desde QR` y `Volver al registro manual`. Esto reduce navegación y evita dos árboles de diálogo, pero conserva acciones de confirmación independientes para no confundir los requisitos de imagen manual y adjunto opcional QR.

### Encapsular el ciclo de vida QR para uso integrado

La lectura QR conservará su diálogo dedicado, la carga diferida del decoder, cámara, linterna, lectura de imagen, vista previa y adjunto opcional. Al volver a Manual, cerrar el diálogo o cambiar contexto cancelará solicitudes, destruirá la sesión y detendrá tracks. Los resultados llevarán una generación o identidad de solicitud para descartar respuestas tardías.

La cámara móvil podrá seguir ocupando el área disponible dentro de la superficie unificada; la extracción no rebaja los requisitos de accesibilidad ni liberación de recursos.

### Probar contrato compartido y adaptadores por separado

Las pruebas de componentes verificarán los controles compartidos y el cambio de modo. Backend cubrirá DTO permitido, propiedad, tercero, roles e imagen; frontend cubrirá contrato, hidratación histórica, carga/error del visor, guardado online, fallback offline, cambio de contexto y edición separada. E2E cubrirá la experiencia responsive y el ciclo real de cámara/imagen con sus harnesses actuales.

## Risks / Trade-offs

- [La extracción puede acoplar detalles online y offline] → Mantener componentes controlados y adaptadores de guardado explícitos; ninguna pieza visual decide dónde persistir.
- [Cambiar de modo puede filtrar resultados QR tardíos] → Invalidar la generación activa y liberar decoder, sesión y tracks antes de mostrar Manual.
- [Compartir asignación puede conservar una opción inválida] → Revalidarla contra las opciones del contexto y limpiar todos los borradores al cambiar de generación.
- [La superficie unificada puede crecer demasiado en móvil] → Mantener renderizado condicional por modo, cámara enfocada y acciones responsive ya verificadas.
- [Interpretar el QR durante cada render puede repetir trabajo] → Mantener una función pura inicialmente; memorizar el resumen solo si las mediciones muestran un costo relevante.
- [Una URL temporal puede sobrevivir al registro que la originó] → Revocarla en cada transición de cierre, cambio y desmontaje, y verificar la limpieza con pruebas unitarias.
- [Conservar payload e imagen durante una revisión aumenta el uso local] → Mantenerlos solo hasta la resolución terminal o la política existente de limpieza de sesión/sujeto; nunca duplicarlos ni reenviarlos automáticamente.
- [El endpoint propio podría filtrar campos o imágenes ajenas] → Autorizar por sujeto y tercero antes de derivar campos o leer el objeto, usar DTO allowlist y probar denegaciones cruzadas.
- [Cliente nuevo frente a backend anterior] → Tratar los campos añadidos como opcionales, conservar el estado En revisión y ofrecer reintento hasta que el contrato actualizado esté disponible.

## Migration Plan

No hay migración de datos. Implementar primero el contrato aditivo y autorización backend con OpenAPI, después la recuperación/visor frontend, luego los componentes compartidos y la superficie unificada. El cliente tolerará respuestas anteriores sin campos de recuperación. El rollback del frontend conserva conflictos; el rollback backend elimina solo la recuperación remota y no altera submissions ni facturas.
