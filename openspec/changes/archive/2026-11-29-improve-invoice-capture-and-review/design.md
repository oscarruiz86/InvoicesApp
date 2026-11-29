# Design

## Context

See `proposal.md` - Why. Las facturas persisten `driverId`, `assignmentId` y `vehicleId`, pero su DTO solo expone el identificador del conductor. La presentación ya transforma errores estructurales de Zod en `INVALID_REQUEST.fields`; los errores del dominio (`INVALID_INVOICE`, `INVOICE_TOTAL_MISMATCH`) pierden esa precisión al convertirse en un `InvoiceUseCaseError` genérico. En el frontend, `RequestError` ya transporta `fields`, aunque el formulario únicamente genera un mensaje global.

La cámara QR se gestiona con sesión, `AbortController` y un serial de solicitudes, pero detenerla no invalida por sí solo toda inicialización pendiente ni normaliza siempre `busy`. El formulario manual se elimina al cambiar a QR. Los visores actuales son diálogos limitados a `70vh`, sin escala, y las URLs de objeto se administran localmente en la página.

## Goals / Non-Goals

**Goals:**

- Mantener una única fuente de verdad para conductor y asignación sin reescribir facturas existentes.
- Hacer determinista el cierre de cámara frente a promesas y resultados tardíos.
- Reutilizar un estado de errores por campo tanto en alta como en edición.
- Crear un visor de imágenes reutilizable, accesible y apto para móvil.
- Mantener aditivos y compatibles los cambios de API.

**Non-Goals:**

- Permitir reasignar una factura a otro conductor, vehículo o asignación.
- Validar autenticidad tributaria del NIT, QR o factura contra un servicio externo.
- Cambiar formatos, tamaño máximo, normalización o almacenamiento de imágenes.
- Sustituir el decodificador QR ni incorporar una dependencia externa de zoom.

## Decisions

### 1. Enriquecer las lecturas con un resumen de conductor, sin duplicarlo en Invoice

Se añadirá un puerto de lectura por lote que reciba `thirdPartyId` y los `driverId` distintos de una página o detalle, y devuelva `{ id, name }` desde las colecciones de conductores e identidad/membresía ya usadas por Fleet. La capa de aplicación/presentación compondrá `driver: { id, name: string | null }` después de autorizar y obtener las facturas. La lista hará una consulta agrupada, no una consulta por fila; el detalle reutilizará el mismo puerto con un solo ID.

El `driverId` persistido en la factura seguirá siendo la referencia histórica y el DTO usará `name: null` cuando la identidad no sea resoluble. Esto cubre registros existentes sin migración y evita depender de las asignaciones activas del frontend.

Alternativas consideradas:

- Persistir un snapshot del nombre en cada factura: mejora la independencia histórica, pero obliga a migrar registros y duplica datos personales que hoy no forman parte del agregado.
- Resolver nombres desde el frontend mediante `listAssignments`: no cubre de forma fiable asignaciones cerradas y puede producir paginación incompleta o múltiples solicitudes.
- Usar `$lookup` dentro del repositorio de facturas: es eficiente, pero acopla el agregado y su almacenamiento al modelo interno de Fleet; el puerto por lote mantiene el límite explícito.

### 2. Conservar campos en los errores desde el dominio hasta HTTP

`InvoiceDomainError` e `InvoiceUseCaseError` transportarán un arreglo opcional y deduplicado de nombres públicos de campo. Cada validación de dominio asignará sus campos concretos: `issuerNit` para formato de NIT y los cuatro campos monetarios para `INVOICE_TOTAL_MISMATCH`. El mapeo de aplicación preservará esa información y la presentación emitirá `{ error: { code, message, fields } }` únicamente para `INVALID_REQUEST` corregibles.

Los campos seguirán una lista permitida del contrato; no se expondrán rutas internas de Zod, valores enviados ni detalles de persistencia. Los errores de autorización, conflicto y servicio conservarán sus contratos actuales sin campos.

Alternativa considerada: inferir campos a partir del código en la ruta HTTP. Se descarta porque `INVALID_INVOICE` agrupa validaciones distintas y la presentación ya no conoce qué regla falló.

### 3. Mantener errores de formulario como estado estructurado

El formulario guardará `fieldErrors` por clave de `FormValues`, además del aviso general. Al recibir `RequestError.fields`, mapeará solo claves conocidas, asignará mensajes específicos, renderizará `error`/`helperText` en cada control y enfocará mediante refs el primer campo según un orden fijo del formulario. Editar un campo limpiará su error; un nuevo envío limpiará errores obsoletos y podrá recibir todos los errores nuevamente.

La suma inconsistente marcará valor, IVA, otros impuestos y total para mostrar la relación completa. El foco irá a valor por ser el primero visualmente. Este mecanismo se compartirá entre alta y edición, sin reemplazar la validación autoritativa del servidor.

### 4. Elegir el origen de una sola acción para la imagen

El formulario presenta una sola acción `Adjuntar imagen`. En viewport móvil con puntero táctil, esta abre un diálogo breve para elegir `Tomar foto` (input con `capture="environment"`) o `Seleccionar archivo` (input sin `capture`). Con puntero de escritorio abre directamente el selector de archivos, incluso si la ventana es estrecha, porque los navegadores de escritorio suelen tratar `capture` como selección de archivo y no iniciar una cámara. Ambos inputs aceptan JPEG o PNG y comparten la selección, previsualización y validación existentes.

La elección explícita en móvil evita que dos acciones visibles parezcan requisitos simultáneos, y mantiene separadas las rutas de cámara y galería porque algunos navegadores fuerzan la cámara cuando se usa `capture`.

El pie del formulario usa botones de ancho completo en móvil para facilitar su accionamiento táctil; en escritorio conservan ancho automático.

### 8. Hacer reconocibles las acciones móviles de factura

En las tarjetas móviles, `Consultar factura` ocupa el ancho interior disponible. Cuando la factura tenga permiso y elegibilidad para edición, la tarjeta muestra un chip `Editable` junto al número; el distintivo reutiliza la misma regla de autorización y disponibilidad que habilita la acción de edición en escritorio. El selector móvil de origen de imagen usa botones de ancho completo sin el margen horizontal predeterminado de `DialogActions`, para mantenerlos alineados.

El diálogo QR no muestra el aviso informativo general señalado; conserva las instrucciones de captura, los datos de revisión y los mensajes de error operativos. La regla de que QR no certifica autenticidad fiscal y la prohibición de navegar URL continúan documentadas y se aplican en el sistema.

### 5. Tratar la cámara QR como una sesión con generación propia

La captura mantendrá una generación monotónica para la sesión de cámara, separada de las operaciones de imagen y guardado. Abrir crea una generación y controlador; detener, cerrar, volver a manual, cambiar contexto o aceptar una lectura incrementa la generación, aborta el controlador, destruye la sesión actual, desactiva tracks y pone `cameraRequested=false` y `busy=false`. Si `openCamera` resuelve tarde, compara generación y destruye inmediatamente la sesión devuelta.

En móvil, el mismo diálogo usará modo `fullScreen` solo mientras la cámara esté activa y el video ocupará el contenido disponible con acciones fijas que respeten `env(safe-area-inset-*)`. Al detener o leer, el diálogo vuelve a la revisión QR. Así se evita mantener dos árboles de video o transferir streams entre diálogos.

Alternativa considerada: solicitar Fullscreen API al elemento de video. Se descarta por permisos y diferencias entre Safari/Chromium; un diálogo responsivo de viewport ofrece comportamiento consistente sin una segunda autorización del usuario.

### 6. Preservar el borrador al cambiar entre manual y QR

`InvoicesPage` conservará el borrador manual en estado mientras el diálogo se oculta y abrirá QR sin poner `form` en `null`. Solo uno de los dos diálogos estará visible. `InvoiceQrCapture` expondrá un callback específico `onBackToManual`; antes de invocarlo ejecutará el cierre idempotente de cámara y lectura. El padre reabrirá el borrador únicamente si su `generation` coincide con el contexto vigente; los cambios de contexto seguirán limpiando ambos flujos.

Cancelar QR desde su acción general cerrará la captura según el comportamiento actual; `Volver al registro manual` será una intención distinta y visible.

### 7. Extraer un visor de imagen de pantalla completa

Se creará un componente compartido para las imágenes de factura y de revisión que reciba URL, texto alternativo, estado de carga y control de apertura. Usará diálogo de pantalla completa, escala acotada, botones acercar/alejar/restablecer, rueda con modificador, teclado y gestos de puntero para pinch cuando estén disponibles. La transformación será visual y nunca modificará el archivo.

Al abrir se conservará el elemento invocador; al cerrar se restaurará el foco. El visor registrará una entrada transitoria de historial en navegadores compatibles para que `popstate`/gesto de retorno lo cierre antes de abandonar la factura. La página seguirá siendo propietaria de crear y revocar URLs de objeto, revocándolas al reemplazar imagen, cerrar el detalle/contexto o desmontarse.

Se implementará con eventos y transformaciones del navegador para evitar añadir una dependencia de gestos a toda la aplicación.

## Risks / Trade-offs

- [La resolución de nombres agrega una lectura a lista y detalle] → Consultar IDs únicos en lote, proyectar solo nombre e ID y mantener `name: null` como degradación segura.
- [Un conductor eliminado o una identidad incompleta no tendrá nombre] → Conservar siempre `driverId` y mostrar un estado neutro; no bloquear la lectura de la factura.
- [Safari y Chromium difieren en `capture` y gestos de puntero] → Ofrecer controles explícitos además de gestos y cubrir viewport móvil real en E2E.
- [Una promesa del decodificador no siempre es cancelable] → Invalidarla por generación y destruir cualquier sesión que resuelva después del cierre.
- [El historial del visor puede desincronizarse con cierres programáticos] → Marcar la entrada transitoria, retirar listeners de forma idempotente y probar cierre visible, Escape y `popstate`.
- [Marcar cuatro importes puede parecer redundante] → Explicar que su suma no coincide, conservar un único resumen y enfocar el primer importe para corrección secuencial.

## Migration Plan

1. Añadir campos internos a errores y el lector agrupado de conductores, con pruebas de dominio, aplicación y presentación.
2. Publicar el DTO aditivo `driver` y actualizar el parser/contrato frontend manteniendo `driverId` durante la transición.
3. Incorporar estado de errores por campo, las dos entradas de imagen, navegación manual/QR y ciclo de cámara.
4. Incorporar el visor compartido y sustituir los diálogos de imagen actuales.
5. Ejecutar pruebas unitarias, integración y E2E responsivas a 360 y 1280 px antes del PR desde `openspec/improve-invoice-capture-and-review` hacia `development`.

No se requiere migración de MongoDB. El rollback puede retirar el enriquecimiento y los componentes frontend porque no se modifica el esquema persistido; durante un despliegue escalonado, el frontend deberá aceptar temporalmente respuestas sin `driver` y usar `driverId` como respaldo.
