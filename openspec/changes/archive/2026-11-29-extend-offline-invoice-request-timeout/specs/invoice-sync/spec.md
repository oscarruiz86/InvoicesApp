# Spec Delta

## ADDED Requirements

### Requirement: Plazo de respuesta para peticiones de sincronización offline
El cliente MUST conceder a las peticiones de sincronización offline un plazo de respuesta de al menos 30 segundos antes de cancelarlas por timeout. MUST conservar la identidad idempotente del registro durante reintentos y MUST mantener sin cambios el timeout general de las demás peticiones.

#### Scenario: Procesamiento offline supera cinco segundos
- **WHEN** el servidor continúa procesando una petición de sincronización después de cinco segundos
- **THEN** el cliente mantiene la petición activa hasta recibir respuesta o alcanzar el plazo de sincronización configurado

#### Scenario: Reintento tras una respuesta incierta
- **WHEN** una petición offline vence o pierde conexión y se vuelve a intentar
- **THEN** el cliente conserva la misma clave idempotente para evitar crear una factura duplicada

#### Scenario: Petición ajena a sincronización offline
- **WHEN** una petición de otro módulo no es respondida en cinco segundos
- **THEN** se aplica el timeout general de cinco segundos
