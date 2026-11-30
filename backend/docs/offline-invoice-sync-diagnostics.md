# Diagnóstico de sincronización de facturas offline

## Respuesta temporal

Un fallo temporal de un envío mantiene el mismo código funcional cuando es conocido. El cuerpo puede añadir `retryable: true` y una referencia opaca para buscar el evento backend:

```json
{
  "error": {
    "code": "SUBMISSION_STORAGE_UNAVAILABLE",
    "message": "No se pudo guardar o confirmar la factura. Se conserva para reintento.",
    "retryable": true,
    "reference": "b6b11029-b1a4-4d28-8457-727f9b430707"
  }
}
```

El cliente conserva el registro y debe reintentar con la misma `Idempotency-Key`. Una respuesta incierta no autoriza a crear otra identidad ni a eliminar la factura local.

Las fallas de persistencia usan `SUBMISSION_STORAGE_UNAVAILABLE`; las fallas técnicas inesperadas de procesamiento usan `SUBMISSION_PROCESSING_UNAVAILABLE`; y los problemas temporales de autorización usan `AUTHORIZATION_UNAVAILABLE`. Los tres son reintentables y deben incluir referencia de diagnóstico.

## Adjuntos temporales e idempotencia

Los adjuntos temporales offline usan el almacenamiento local ya configurado por `INVOICE_IMAGE_STORAGE_LOCAL_ROOT`; este cambio no añade almacenamiento de archivos a MongoDB. El worker `npm run invoice-sync:retention` los elimina al resolver el envío o vencer su retención. Como el entorno opera una sola instancia, la ruta local debe permanecer disponible para esa instancia y configurarse sobre un directorio persistente si los reinicios/despliegues reemplazan su disco. Si una referencia devuelve `ENOENT` o `IMAGE_NOT_FOUND`, una factura QR continúa sin imagen porque ese adjunto es opcional. Una factura MANUAL pasa a `REQUIRES_CORRECTION`, conserva los campos y solicita volver a adjuntar la imagen; no debe quedar en reintento automático.

Si el backend ya persistió una submission pendiente que apunta a una imagen temporal, un error posterior al guardar la factura debe conservar ese archivo. La compensación solo elimina la imagen cuando la creación de la submission no llegó a completarse; borrarla después de un fallo de factura deja la referencia pendiente huérfana y provoca `ENOENT` en el siguiente `image_read`.

Una respuesta `409 IDEMPOTENCY_CONFLICT` lleva `retryable: false` y una referencia opaca. Significa que la misma clave se presentó con otros datos; el cliente conserva el borrador, lo aparta del lote automático y requiere corrección explícita. No generar otra clave sin revisar primero si el envío anterior alcanzó a crear una factura. Un reenvío idéntico con la misma clave se reconcilia contra la factura ya persistida y no duplica el registro.

Para investigar incidencias, correlacionar `reference` con `offline_invoice_submission_failure` y revisar `stage`, `origin`, `submissionId` y `errorCode`. No solicitar ni registrar payloads, imágenes ni claves idempotentes completas en tickets.

## Búsqueda de la causa

Buscar el evento `offline_invoice_submission_failure` en los logs del backend usando `reference`. El evento registra `stage`, `origin`, `submissionId` cuando ya existe, `errorName`, `errorCode` y, si está disponible, un `causeCode` saneado. Las etapas actuales incluyen autorización, consulta idempotente, guardado/lectura de imagen, persistencia del submission, validación de asignación/QR, persistencia de factura y confirmación del submission.

Usar `stage`, `errorCode` y `causeCode` para encontrar la dependencia que falló. Si se reproduce el error en producción, correlacionar siempre por la referencia devuelta, no por el número de factura ni por el CUFE.

## Verificación controlada

Las pruebas unitarias reproducen un fallo al persistir una factura manual y un fallo al guardar la imagen de una submission QR. Verifican etapa/origen, referencia, estado `PENDING`, conservación de la clave idempotente y que QR, imagen, NIT y detalles privados no aparezcan en el log. El payload DIAN reportado (formato compacto separado por punto y coma, `ValTotalFac`, zona horaria `-05:00` y CUFE) es aceptado por el parser y conserva los importes esperados. También se verificó que un QR válido reintenta con la misma clave idempotente.

Esto reproduce las categorías de error de manera controlada; no determina cuál dependencia originó el 503 de producción. Para atribuir esa incidencia hace falta desplegar este backend y consultar el evento por la referencia que devuelva una nueva respuesta 503. La captura anterior no incluye esa referencia ni los logs internos del servidor.

## Privacidad

No registrar ni adjuntar a tickets `Authorization`, tokens, cuerpos multipart, bytes de imágenes, contenido QR, NIT, documentos del adquiriente, importes ni el objeto completo de error de una dependencia. Los logs de diagnóstico emiten únicamente etapa, origen, identificador interno del submission, nombre de error y código saneado. La API no devuelve stack ni mensajes crudos de MongoDB o del proveedor de almacenamiento.
