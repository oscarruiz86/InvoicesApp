# Design

## Context

Ver `proposal.md` para el problema y alcance. La especificación delta está en `specs/invoice-sync/spec.md`. Actualmente, la sincronización recorre registros en secuencia pero abandona el lote en el primer error reintentable; los errores backend de varias etapas se convierten en `SUBMISSION_STORAGE_UNAVAILABLE` sin referencia diagnóstica.

## Goals / Non-Goals

**Goals:**
- Una sola acción visible para iniciar o reintentar el lote; progreso explícito del registro en curso y resultado propio para cada registro.
- Aislar los fallos temporales o corregibles por factura para que el resto del lote continúe.
- Correlacionar cada error temporal de API con logs internos seguros y mostrar al conductor un mensaje accionable.

**Non-Goals:**
- Cambiar los formatos QR admitidos, las reglas fiscales ni la identidad idempotente de los envíos existentes.
- Exponer excepciones, trazas, contenido QR, imágenes, documentos fiscales o tokens en la interfaz o respuesta pública.
- Reintentar indefinidamente dentro de un lote o cambiar los límites de reintento automático del navegador.

## Decisions

1. **El botón inicia el lote, no una factura individual.** La pantalla de pendientes tendrá una acción principal para sincronizar/reintentar los registros elegibles. Las tarjetas conservarán consulta y corrección cuando apliquen, pero no un botón de envío individual. La cola mantiene el orden estable existente por fecha de captura y la misma clave idempotente por registro.
   - Alternativa considerada: conservar reintentos individuales además del botón global. Se descarta porque duplica acciones y permite interpretar mal qué operación está activa.

2. **Aislar cada operación del lote.** El sincronizador marcará `SENDING` justo antes de enviar el registro, capturará y persistirá su resultado o error individual, y continuará con el siguiente elegible después de un fallo de red, servidor o validación. Solo cancelación, cambio de contexto, pérdida de conectividad o fallo de la propia cola local detendrán el lote. Mantener una única ejecución concurrente por contexto y la identidad idempotente existente evita carreras y duplicados.
   - Alternativa considerada: abortar toda la secuencia al primer error. Se descarta porque un fallo temporal aislado bloquea registros independientes.

3. **Progreso ligado al registro real.** El sincronizador publicará el identificador local opaco del registro activo y resultado por registro; la UI derivará etiqueta, chip y resumen de esos eventos/estados, no del botón pulsado. El estado del backend se consultará mediante el identificador de submission de ese mismo registro cuando exista.
   - Alternativa considerada: inferir el registro en curso desde una variable global de interfaz. Se descarta porque el auto-sync y el reintento manual pueden compartir una ejecución.

4. **Error público seguro, log interno correlacionado.** El backend generará una referencia opaca por operación y registrará el paso fallido y una clasificación/código técnico saneado. Las etapas deben distinguir al menos parsing/validación, almacenamiento temporal de imagen, repositorio de submissions, procesamiento/guardado de factura y lectura de confirmación. La respuesta conservará códigos funcionales, añadirá `reference` y `retryable` donde aplique, y mapeará cada categoría a un mensaje claro en español. La respuesta nunca incluirá causa/stack crudo.
   - Alternativa considerada: devolver `error.message` del proveedor. Se descarta porque puede revelar infraestructura o datos sensibles, y no es estable ni accionable.

5. **No convertir fallos inesperados de negocio en errores de almacenamiento.** Se conservarán las clasificaciones conocidas (`INVALID_REQUEST`, errores QR/imagen, autorización, conflicto) y las excepciones inesperadas se registrarán con su etapa y referencia. El contrato seguirá evitando confirmar el registro cuando la persistencia no se haya verificado.
   - Alternativa considerada: mantener el mapeo genérico actual. Se descarta porque impide separar indisponibilidad real de fallos de integración y dificulta diagnosticar `SUBMISSION_STORAGE_UNAVAILABLE`.

## Risks / Trade-offs

- [La respuesta puede perderse después de que backend guarde la factura] → Reusar la clave idempotente y consultar/reconciliar el submission antes de crear otra factura.
- [Continuar el lote podría multiplicar tráfico cuando el servicio está caído] → Procesar secuencialmente, registrar por factura y aplicar espera limitada/backoff del siguiente ciclo, sin bucles inmediatos.
- [Logs pueden contener información identificable si se registran objetos de error completos] → Log estructurado con referencia, etapa y códigos allow-listed; prohibir payload, headers de autorización, QR, archivos y datos fiscales.
- [Auto-sync, evento de foco y botón podrían iniciar simultáneamente el lote] → Un bloqueo de ejecución compartido por contexto mantiene un solo procesador; la UI observa su progreso en vez de crear otro.

## Migration Plan

1. Añadir el contrato aditivo de respuesta de error con referencia y clasificación, manteniendo los códigos actuales para clientes compatibles.
2. Desplegar backend con trazabilidad y clasificación por etapa; confirmar el origen del `SUBMISSION_STORAGE_UNAVAILABLE` con la referencia de una reproducción controlada.
3. Desplegar cliente con una acción de lote, progreso por factura, mensajes de error y continuidad tras fallo individual.
4. Reconciliar registros con respuesta incierta mediante su clave idempotente; no eliminar datos locales ni cambiar sus identidades durante la migración.
5. Si la respuesta aditiva genera incompatibilidad, revertir el cliente manteniendo el backend con el contrato antiguo y las mismas referencias en logs.

## Open Questions

Ninguna que cambie el contrato o la estrategia. En implementación se debe verificar la forma final de los logs en el runtime de producción y la disponibilidad de su visor para soporte.
