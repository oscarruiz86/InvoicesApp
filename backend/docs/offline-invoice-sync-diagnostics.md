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

## Búsqueda de la causa

Buscar el evento `offline_invoice_submission_failure` en los logs del backend usando `reference`. El evento registra `stage`, `origin`, `submissionId` cuando ya existe, `errorName`, `errorCode` y, si está disponible, un `causeCode` saneado. Las etapas actuales incluyen autorización, consulta idempotente, guardado/lectura de imagen, persistencia del submission, validación de asignación/QR, persistencia de factura y confirmación del submission.

Usar `stage`, `errorCode` y `causeCode` para encontrar la dependencia que falló. Si se reproduce el error en producción, correlacionar siempre por la referencia devuelta, no por el número de factura ni por el CUFE.

## Verificación controlada

Las pruebas unitarias reproducen un fallo al persistir una factura manual y un fallo al guardar la imagen de una submission QR. Verifican etapa/origen, referencia, estado `PENDING`, conservación de la clave idempotente y que QR, imagen, NIT y detalles privados no aparezcan en el log. El payload DIAN reportado (formato compacto separado por punto y coma, `ValTotalFac`, zona horaria `-05:00` y CUFE) es aceptado por el parser y conserva los importes esperados. También se verificó que un QR válido reintenta con la misma clave idempotente.

Esto reproduce las categorías de error de manera controlada; no determina cuál dependencia originó el 503 de producción. Para atribuir esa incidencia hace falta desplegar este backend y consultar el evento por la referencia que devuelva una nueva respuesta 503. La captura anterior no incluye esa referencia ni los logs internos del servidor.

## Privacidad

No registrar ni adjuntar a tickets `Authorization`, tokens, cuerpos multipart, bytes de imágenes, contenido QR, NIT, documentos del adquiriente, importes ni el objeto completo de error de una dependencia. Los logs de diagnóstico emiten únicamente etapa, origen, identificador interno del submission, nombre de error y código saneado. La API no devuelve stack ni mensajes crudos de MongoDB o del proveedor de almacenamiento.
