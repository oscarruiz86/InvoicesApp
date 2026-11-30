# Tasks

## 1. Corregir retención de imágenes temporales locales

- [x] 1.1 Reutilizar el almacenamiento local actual y conservar la imagen cuando la submission ya quedó persistida; verificar que un fallo de factura permite reintento con lectura del mismo archivo.
- [x] 1.2 Mantener la limpieza durable para resultados terminales y la compensación previa a persistir la submission; verificar limpieza y referencias retiradas.
- [x] 1.3 Conservar el adjunto después de persistir la submission aunque falle el procesamiento; verificar que el reintento vuelve a leer la imagen temporal.

## 2. Recuperar submissions con adjuntos faltantes

- [x] 2.1 Tratar `ENOENT`/`IMAGE_NOT_FOUND` de QR como adjunto opcional y continuar sincronización; para MANUAL marcar corrección y pedir nueva imagen; verificar ambos caminos y que otros errores de almacenamiento sigan siendo reintentables.
- [x] 2.2 Resolver conflictos de idempotencia sin reintentos infinitos, preservando reconciliación de mismos datos y exponiendo conflictos distintos como no reintentables; verificar respuestas y diagnóstico con referencia.

## 3. Presentar errores accionables al usuario

- [x] 3.1 Clasificar `IDEMPOTENCY_CONFLICT` en el cliente como corrección requerida y preservar el borrador; verificar que el registro no vuelva a entrar al lote automático.
- [x] 3.2 Añadir pruebas de regresión para errores de adjunto e idempotencia, incluida la continuidad del lote con registros posteriores; ejecutar pruebas unitarias enfocadas.
- [x] 3.3 Documentar el comportamiento de recuperación y configuración del almacenamiento local; verificar worker, raíz configurada y procedimiento contra la implementación.

## 4. Integración

- [x] 4.1 Ejecutar validación OpenSpec, typecheck backend/frontend y lint OpenAPI; resolver hallazgos de integración.
