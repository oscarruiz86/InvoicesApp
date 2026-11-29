# Spec Delta

## ADDED Requirements

### Requirement: Acción única para sincronizar facturas pendientes
La cola de facturas offline MUST ofrecer una acción explícita única para iniciar o reintentar la sincronización del lote. La interfaz MUST identificar el registro que se procesa y su progreso sin atribuir actividad a otra factura.

#### Scenario: Conductor inicia sincronización del lote
- **WHEN** el conductor selecciona la acción de sincronizar y hay registros elegibles
- **THEN** la interfaz inicia la cola, deshabilita la acción mientras el lote está activo y muestra el registro que se está procesando

#### Scenario: Progreso identifica el registro actual
- **WHEN** se procesa un envío del lote
- **THEN** su tarjeta o fila muestra estado de envío y los demás registros conservan su propio estado

#### Scenario: No hay registros elegibles
- **WHEN** el conductor consulta una cola sin registros pendientes de envío
- **THEN** la acción de sincronizar no inicia solicitudes y la interfaz informa que no hay envíos disponibles

### Requirement: Continuidad del lote ante fallos por registro
La sincronización MUST manejar cada factura como una operación independiente y MUST continuar con los siguientes registros elegibles después de registrar un fallo temporal o definitivo de un envío.

#### Scenario: Un envío falla temporalmente
- **WHEN** un registro recibe un error temporal del servidor o de red
- **THEN** el registro conserva su identidad idempotente, queda reintentable con su mensaje y el lote continúa con el siguiente registro

#### Scenario: Un envío requiere corrección
- **WHEN** un registro es rechazado por datos, QR o imagen corregibles
- **THEN** ese registro queda marcado para corrección y el lote continúa con los otros registros elegibles

#### Scenario: Cada registro obtiene su resultado
- **WHEN** el lote termina de procesar todos los registros elegibles
- **THEN** cada registro refleja su resultado individual y la interfaz resume cuántos se sincronizaron, requieren corrección o quedan para reintento

### Requirement: Diagnóstico seguro de errores temporales de envío
El backend MUST distinguir la etapa y causa operativa de un fallo temporal de envío, registrar una referencia de diagnóstico correlacionable y devolver un código estable con instrucciones seguras para el usuario. La respuesta y los logs MUST excluir tokens, imágenes, contenido QR y datos fiscales completos.

#### Scenario: Error de almacenamiento o persistencia
- **WHEN** falla la lectura, escritura o transición del envío o de su imagen
- **THEN** el backend conserva el estado reintentable, registra la etapa, causa técnica y referencia de diagnóstico, y devuelve una respuesta temporal con esa referencia

#### Scenario: Error interno durante el procesamiento
- **WHEN** una dependencia o el procesamiento de factura falla inesperadamente
- **THEN** el backend registra la excepción asociada al envío y la referencia de diagnóstico, y devuelve un mensaje que indique que no hubo confirmación y que el registro se conserva para reintento

#### Scenario: Conductor consulta el error
- **WHEN** el cliente recibe una respuesta temporal de sincronización
- **THEN** muestra el tipo de problema, el nombre o identificador legible de la factura, el estado de reintento y la referencia que soporte puede usar para localizar el log
