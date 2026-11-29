# Tasks

## 1. Diagnóstico y clasificación backend

- [x] 1.1 Reproducir de forma controlada los errores con un QR y una factura manual representativos; verificar el parser, la etapa que falla y el estado/idempotencia que conserva cada submission, documentando el resultado sin guardar payloads sensibles. La causa concreta del 503 de producción requiere consultar el nuevo log desplegado por referencia.
- [x] 1.2 Añadir referencia correlacionable y logs estructurados con etapa y causa técnica saneada para recepción, imagen temporal, repositorio, creación de factura y verificación de confirmación; verificar que una prueba no registra tokens, imagen, QR ni datos fiscales.
- [x] 1.3 Clasificar los errores conocidos y los inesperados sin convertir cualquier excepción en error de almacenamiento; responder con código estable, referencia y marca de reintentable; verificar contrato y compatibilidad con clientes existentes.
- [x] 1.4 Añadir pruebas backend para persistencia/imagen indisponible, fallo inesperado, error corregible y error funcional; verificar código HTTP, estado del registro, referencia y ausencia de información sensible en respuesta y logs.

## 2. Procesamiento completo del lote offline

- [x] 2.1 Ajustar el sincronizador para persistir el resultado de cada registro y continuar con el siguiente ante fallos individuales; verificar que solo cancelación, pérdida de red/contexto o fallo de almacenamiento local detienen el lote.
- [x] 2.2 Mantener exclusión de ejecuciones simultáneas por contexto y las claves idempotentes existentes; verificar reintentos y recuperación de estados `SENDING` sin duplicar facturas.
- [x] 2.3 Añadir pruebas frontend para lote mixto (éxito, `503`, corrección y siguiente registro), verificando estados individuales, orden y continuidad tras cada error.

## 3. Acción y mensajes de usuario

- [x] 3.1 Reemplazar los botones de envío por factura con una única acción para sincronizar pendientes; conservar ver detalle/corregir y verificar estados deshabilitado, sin pendientes y en ejecución.
- [x] 3.2 Conectar el progreso a los eventos/resultados del registro realmente activo y mostrar resumen del lote; verificar que ni el chip ni el mensaje cambien de factura durante envíos consecutivos o una sincronización ya iniciada.
- [x] 3.3 Mapear códigos y referencias backend a mensajes claros por factura que indiquen qué ocurrió, si se reintentará o qué corregir; verificar que no se expongan detalles internos ni payloads.
- [x] 3.4 Documentar el contrato de error y la guía de diagnóstico para soporte; verificar ejemplos de respuesta, búsqueda por referencia y datos explícitamente excluidos de los logs.

## 4. Integración

- [x] 4.1 Verificar el flujo de dos facturas donde la primera devuelve `503` y la siguiente se confirma; comprobar que el lote termina, los estados/mensajes corresponden a cada factura y el resumen es correcto.
- [x] 4.2 Verificar el flujo QR compartido: payload válido, referencia diagnóstica ante un fallo reproducible y reintento con la misma identidad sin duplicación.
