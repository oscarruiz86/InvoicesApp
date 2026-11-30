# Design

## Context

La aplicación recibe el archivo por HTTP tanto en el flujo online como en el offline. Online, la imagen pasa desde el request al guardado de la factura. Offline, el backend primero la prepara en el almacenamiento local ya configurado, persiste una submission con la referencia, y después la vuelve a leer para procesar la factura. El entorno confirmado para este cambio opera una sola instancia.

## Goals / Non-Goals

**Goals:**
- Reutilizar `INVOICE_IMAGE_STORAGE_PROVIDER=local` y `INVOICE_IMAGE_STORAGE_LOCAL_ROOT`.
- Mantener el archivo disponible mientras una submission persistida siga pendiente o en revisión.
- Diferenciar la ausencia de una imagen QR opcional de la imagen MANUAL requerida.
- Evitar reintentos automáticos ante una colisión definitiva de clave idempotente.

**Non-Goals:**
- Añadir almacenamiento de adjuntos en MongoDB, S3 u otro proveedor.
- Cambiar el almacenamiento de imágenes permanentes de factura.
- Modificar el formato QR o generar claves idempotentes nuevas automáticamente.

## Decisions

### Ciclo de vida del archivo temporal local

Se conserva el flujo actual de almacenamiento local y su referencia validada por tamaño y SHA-256. La etapa de compensación solo elimina el archivo si la creación de la submission no quedó completada. Una vez que el repositorio devuelve una submission persistida que apunta al archivo, los fallos posteriores de validación, autorización temporal o persistencia de factura deben dejar el archivo disponible para reintento.

La cola durable `invoice_sync_image_cleanup` sigue retirando archivos de resultados terminales y submissions vencidas. El worker de retención usa el mismo adaptador local. El directorio configurado debe seguir disponible para esa instancia; si el entorno elimina ese directorio al reiniciar o desplegar, se debe configurar como volumen persistente.

La incidencia observada se explica por un error de ciclo de vida: una captura externa eliminaba la imagen tras un fallo de procesamiento aunque la submission ya se había persistido. El siguiente intento encontraba una referencia cuyo archivo había sido borrado (`ENOENT`). El arreglo separa explícitamente la compensación anterior a la persistencia de la limpieza posterior a una resolución.

### Adjuntos ausentes por origen

Solo `ENOENT`/`IMAGE_NOT_FOUND` significa ausencia recuperable. Si falta un adjunto opcional QR, el procesamiento continúa sin imagen; la finalización programa la limpieza de su referencia. Si falta la imagen obligatoria MANUAL, la submission pasa a `REQUIRES_CORRECTION`, limpia la referencia rota y solicita adjuntar nuevamente. Indisponibilidad o corrupción continúan siendo errores reintentables.

### Conflicto de idempotencia

Los reintentos con la misma clave y el mismo hash se reconcilian con la factura existente. Una clave con datos distintos devuelve conflicto no reintentable, referencia de soporte y una acción de corrección/revisión; el borrador local se conserva y no se genera otra clave automáticamente.

## Risks / Trade-offs

- [El directorio local podría no sobrevivir un reinicio o despliegue] → mantener `INVOICE_IMAGE_STORAGE_LOCAL_ROOT` en almacenamiento persistente de la instancia y verificar su disponibilidad operativa.
- [Una imagen QR puede faltar en submissions antiguas] → continuar sin ella, pues es opcional.
- [Una imagen MANUAL puede faltar] → solicitar nueva imagen sin dejar el envío en reintento infinito.
- [Una clave en conflicto puede corresponder a una factura ya creada] → reconciliar datos idénticos antes de reportar conflicto y no crear automáticamente otra identidad.

## Migration Plan

1. Corregir el manejo de errores para conservar archivos referenciados por submissions persistidas.
2. Mantener la limpieza durable para resultados terminales/vencidos y la compensación para imágenes sin submission.
3. Recuperar submissions QR históricas sin imagen y pasar las MANUAL a corrección.
4. Mostrar conflictos idempotentes definitivos como no reintentables.
5. Verificar que la ruta local configurada persiste en el ciclo de vida real de la única instancia.
