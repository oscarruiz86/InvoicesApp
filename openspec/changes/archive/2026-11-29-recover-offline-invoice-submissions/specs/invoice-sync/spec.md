# Spec Delta

## MODIFIED Requirements

### Requirement: Clasificación de resultados de sincronización
El servidor MUST clasificar indisponibilidad y respuesta incierta como reintentables; campos, imagen o QR inválido, incompleto o no soportado como `REQUIRES_CORRECTION`; pérdida de autorización o tercero inactivo como rechazo; duplicidad comercial o asignación cerrada como conflicto administrativo; y reutilización de una clave idempotente con datos distintos como conflicto no reintentable que requiere corrección o revisión. Un envío con varias causas MUST conservar todas las causas vigentes. Un reintento con la misma clave y los mismos datos MUST reconciliar el resultado existente en lugar de crear otra factura.

#### Scenario: Datos corregibles
- **WHEN** el servidor rechaza un campo, imagen o contenido QR que el conductor puede corregir
- **THEN** marca el envío como `REQUIRES_CORRECTION` y permite crear una nueva presentación con una identidad idempotente distinta

#### Scenario: Duplicidad y asignación cerrada simultáneas
- **WHEN** un envío tiene duplicidad comercial y asignación cerrada
- **THEN** conserva ambas causas en el mismo conflicto y exige una resolución compatible con todas las causas vigentes

#### Scenario: Reintento de una creación ya confirmada
- **WHEN** el cliente reintenta con la misma clave idempotente y los mismos datos después de perder la respuesta
- **THEN** el servidor reconcilia la factura existente y marca la submission sincronizada sin crear una segunda factura

#### Scenario: Clave idempotente reutilizada con datos distintos
- **WHEN** una submission usa una clave idempotente ya asociada a datos distintos y no puede reconciliarse con una factura existente
- **THEN** el servidor devuelve un error no reintentable con mensaje y referencia de soporte, conserva el borrador y evita que la cola vuelva a enviarlo automáticamente

### Requirement: Adjuntos temporales de envíos no resueltos
El servidor MUST conservar la imagen normalizada, si el envío la incluye, en el almacenamiento local configurado para la instancia mientras la submission esté pendiente, sea corregible o esté en conflicto. MUST verificar tipo, tamaño y hash al leer. MUST eliminar el adjunto temporal al resultado terminal o al vencer 30 días desde que el envío entra en corrección o conflicto. Un worker MUST reintentar borrados fallidos y MUST rechazar envíos corregibles o conflictos vencidos.

#### Scenario: Imagen disponible durante revisión
- **WHEN** un envío con imagen válida entra en conflicto
- **THEN** el administrador autorizado puede revisar la imagen temporal sin exponer su ubicación física

#### Scenario: Conflicto vencido
- **WHEN** transcurren 30 días desde que se creó un conflicto sin resolución
- **THEN** el sistema lo marca rechazado y elimina su imagen temporal

#### Scenario: Corrección vencida
- **WHEN** transcurren 30 días desde que un envío entra en corrección requerida sin nueva presentación
- **THEN** el sistema lo marca rechazado y elimina su imagen temporal

#### Scenario: Reintento conserva imagen recibida
- **WHEN** la imagen temporal se guarda y la submission queda persistida, pero falla el procesamiento de la factura
- **THEN** el servidor conserva el adjunto mientras la submission esté pendiente para que el reintento pueda volver a leerlo

#### Scenario: Compensación antes de persistir la submission
- **WHEN** falla la creación de una submission después de preparar su imagen, sin que exista una submission que la referencie
- **THEN** el servidor elimina el archivo temporal no referenciado

#### Scenario: Adjunto QR opcional ausente
- **WHEN** no se puede leer un adjunto temporal opcional de una submission QR porque ya no existe
- **THEN** el servidor procesa el QR sin imagen, elimina la referencia huérfana y no deja la submission pendiente por ese adjunto

#### Scenario: Adjunto manual obligatorio ausente
- **WHEN** no se puede leer la imagen obligatoria de una submission MANUAL porque ya no existe
- **THEN** el servidor marca la submission `REQUIRES_CORRECTION`, elimina la referencia huérfana y solicita adjuntar nuevamente la imagen
