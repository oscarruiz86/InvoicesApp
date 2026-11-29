# Facturas: reglas comerciales y despliegue

## Reglas comerciales

- Facturas admite alta `MANUAL` y `QR`; el servidor fija el origen. El cliente no puede declarar propietario ni vínculos de organización.
- Las lecturas autorizadas incluyen el resumen histórico del conductor (`driver.id` y `driver.name`) sin guardar el nombre en la factura. El listado y el detalle lo muestran; en edición aparece como una etiqueta estática, no como campo de entrada. Si no se puede resolver el nombre, se muestra el ID conservado. El PATCH no admite cambiar conductor, asignación ni vehículo.
- En tarjetas móviles, **Consultar factura** ocupa todo el ancho interior. Las facturas que el usuario puede editar muestran el distintivo **Editable** junto a su número, solo cuando cuenta con permiso y la factura es elegible.
- Los errores `INVALID_REQUEST` pueden incluir `error.fields` con claves públicas corregibles. El NIT inválido identifica `issuerNit`; una suma inconsistente identifica `amount`, `vatAmount`, `otherTaxesAmount` y `totalAmount`. La interfaz marca y enfoca el primer campo afectado.
- El formulario manual muestra una sola acción **Adjuntar imagen**. En un viewport móvil con puntero táctil, permite elegir entre **Tomar foto** (cámara trasera) y **Seleccionar archivo**; en escritorio abre directamente el selector de archivos, incluso si la ventana es estrecha y se usa mouse. Ambas rutas usan la misma previsualización y validación de imagen.
- Las opciones de tomar foto, seleccionar archivo y cancelar en móvil ocupan el mismo ancho y quedan alineadas.
- Los errores de validación se muestran bajo cada campo y el primer campo inválido recibe el foco; al corregir un campo se limpia su error.
- Fecha, hora, NIT e importes se validan antes de enviar y también en el servicio. Si el servicio devuelve campos inválidos, la interfaz conserva sus claves, marca los controles afectados y enfoca el primero sin reemplazarlos por una alerta genérica.
- Los campos requeridos muestran un asterisco; la imagen es obligatoria en el alta manual.
- El estado de captura offline se presenta como un indicador alineado a la derecha. Su tooltip contiene cantidad de asignaciones, vigencia, pendientes y persistencia del almacenamiento; cuando falta preparación, el chip y su icono de actualizar reintentan sin un botón separado.
- En el pie del alta manual, **Registrar desde QR** aparece antes de **Guardar factura**, que es la última acción.
- En móvil, los botones del pie del formulario ocupan todo el ancho disponible para facilitar su accionamiento.
- Las imágenes de factura y de conflictos se abren en un visor a pantalla completa, con controles de zoom, rueda/pinch, teclado y restablecimiento. Escape, el botón Cerrar y Atrás cierran el visor.
- QR v1 acepta exclusivamente las claves NumFac, FecFac, HorFac, NitFac, DocAdq, ValFac, ValIva, ValOtroIm y ValTolFac; CUFE (96 hexadecimales) y QRCode (HTTPS) son opcionales. Rechaza claves desconocidas, duplicadas, valores ausentes y URL-only. El contenido se analiza de nuevo en servidor, no se guarda en bruto ni se valida fiscalmente.
- QR conserva hash SHA-256 normalizado, versión de parser y CUFE/URL opcionales. La factura QR es inmutable para todos los roles. CUFE es único por tercero mediante índice parcial; la clave NIT+número sigue aplicando entre ambos orígenes.
- Los importes se capturan como cadenas decimales COP no negativas, con hasta 14 dígitos enteros y 2 decimales. No se redondea. El total debe ser exactamente valor + IVA + otros impuestos.
- El NIT emisor conserva ceros iniciales y contiene de 1 a 20 dígitos. El número de factura se normaliza con NFC, trim y mayúsculas para comparar. La clave comercial se limita al tercero.
- Documento adquiriente se conserva como texto NFC y no se contrasta con Keycloak.
- Fecha comercial es `YYYY-MM-DD`; hora, `HH:mm:ss`. El servidor deriva `invoiceAtUtc` interpretando esa hora en `America/Bogota` y registra aparte los instantes UTC de creación y actualización.
- La imagen es opcional; si se adjunta, el contrato admite JPEG o PNG hasta 5 MiB.
- `assignmentId`, `driverId`, `vehicleId`, `thirdPartyId` y propietario son referencias históricas y no se alteran al editar datos comerciales.
- El diseño plantea COP, suma exacta, imagen opcional y unicidad de NIT+número dentro del tercero. Cambiar estas reglas requiere una decisión comercial explícita y la actualización de OpenSpec.

## Límite entre Fleet e Invoices

Invoices solo pide a Fleet hechos de una relación `assignmentId` + `vehicleId` propia del conductor. Fleet confirma de nuevo esa misma asignación dentro de la transacción de escritura, verifica que siga activa junto al vehículo, conductor, tercero y membresía, y aplica fences de mutación a esos registros. La lectura inicial solo guía la solicitud; nunca autoriza por sí sola. No se accede a `vehicle_assignments`, `vehicles` ni `drivers` desde código de Invoices.

## Autorización

| Operación | Conductor (`DRIVER`) | Administrador del tercero (`THIRD_PARTY_ADMIN`) | Otros roles |
| --- | --- | --- | --- |
| Alta | Permitida con asignación propia activa | Denegada | Denegada |
| Listado, detalle e imagen | Solo facturas propias | Facturas del tercero activo | Denegado |
| Edición | Solo facturas propias elegibles | Facturas del tercero activo elegibles | Denegada |

La factura QR rechaza edición, incluidos vínculos e imagen, con `QR_IMMUTABLE` después de autorizar el recurso y antes de consultar Configuration; aplica también a DRIVER y THIRD_PARTY_ADMIN.

La API exige `scope=organization` y `thirdPartyId` explícito. El ámbito se autoriza antes de consultar por ID, imagen o contar/paginar; la consulta de conductor incluye `ownerSubject` en Mongo. Cerrar o invalidar una asignación no elimina facturas históricas ni cambia sus vínculos. Las escrituras vuelven a confirmar permiso y evidencia vigente dentro de la transacción.

Ejemplo de alta, usando valores ficticios:

```http
POST /api/invoices?scope=organization&thirdPartyId=0123456789abcdef01234567
Authorization: Bearer <access-token>
Idempotency-Key: 7e246bc4-5df6-4fe8-9f8d-917ecdd15210
Content-Type: multipart/form-data

payload={"assignmentId":"1123456789abcdef01234567","vehicleId":"2123456789abcdef01234567","invoiceDate":"2026-11-20","invoiceTime":"12:30:00","invoiceNumber":"FAC-001","issuerNit":"900123456","buyerDocument":"900654321","amount":"100.00","vatAmount":"19.00","otherTaxesAmount":"0.00","totalAmount":"119.00"}
image=<archivo JPEG o PNG opcional>
```

Las respuestas JSON nunca incluyen el propietario interno ni bytes de imagen. `imageUrl` apunta a la ruta protegida del mismo tercero; usarla requiere una nueva autorización vigente.

## Almacenamiento de imágenes

El backend usa `sharp` 0.35.5, ya presente en el lockfile de Next, como dependencia directa fijada. Decodifica JPEG/PNG con límite de 40 megapíxeles, corrige orientación, vuelve a codificar para quitar EXIF/GPS y demás metadatos, y rechaza contenido falso, tamaño superior a 5 MiB o dimensiones inválidas. Los bytes se guardan en `invoice_images` en la misma transacción Mongo que la factura y el evento; no hay ruta ni URL pública.

## Estado de despliegue

La ventana procede del parámetro global `invoice.manual-edit-window-seconds` administrado en [parameter-management.md](parameter-management.md). Se inicializa explícitamente con 43.200 segundos y no hay respaldo de ejecución: si falta o no es válido, PATCH devuelve `EDIT_POLICY_UNAVAILABLE` (HTTP 503), mientras altas y lecturas siguen operativas. Cada edición confirma la revisión dentro de la misma transacción y evalúa el límite exclusivo contra `createdAt` con reloj de servidor después de esa confirmación. El cambio afecta también facturas existentes sin reescribir fechas. QR sigue inmutable (`QR_IMMUTABLE`) y se rechaza antes de consultar la política; la captura, el preview y el alta QR se describen en [invoice-qr-scanning.md](invoice-qr-scanning.md).

Antes de instalar índices, ejecutar inventario de solo lectura sobre las colecciones objetivo y bloquear la inicialización si aparecen datos incompatibles. La persistencia requiere replica set para transacciones. El rollback deshabilita rutas y UI y conserva documentos, imágenes y eventos; no elimina datos ni cambia Keycloak.

El comando `npm --prefix backend run invoices:inventory` informa únicamente conteos de filas incompatibles, duplicados comerciales/CUFE/idempotentes y referencias de imagen huérfanas; no imprime documentos personales ni escribe índices. Debe ejecutarse contra la base destino antes del despliegue. El bootstrap de Invoices repite la comprobación completa y no crea índices si `ready` es falso. Antes de habilitar QR, desplegar primero lectores MANUAL|QR y el índice parcial CUFE tras inventario; después habilitar endpoints y captura. En rollback, apagar rutas y UI pero conservar documentos, eventos e índices, manteniendo lectores que reconocen origen QR.
# Facturas capturadas desde QR

El registro desde QR, los campos aceptados, las restricciones de cámara, la asignación elegible, el adjunto separado y la reversión se describen en [invoice-qr-scanning.md](invoice-qr-scanning.md). Las facturas QR comparten la persistencia de Facturas, pero sus datos y su imagen son inmutables. La captura no valida fiscalmente la información ni abre URL del código.
