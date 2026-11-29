# Spec Delta

## MODIFIED Requirements

### Requirement: Renovación acotada y concurrente
La WebApp MUST renovar antes de usar un Access Token con menos de 30 segundos de vigencia y al detectar expiración, compartiendo una única renovación en curso sin reentrada. MUST descartar resultados tardíos tras logout. Un rechazo definitivo del refresh token o un 401 protegido MUST limpiar credenciales y perfil e impedir nuevas solicitudes protegidas. Un fallo transitorio de red o timeout MUST NOT presentarse como expiración confirmada: MUST impedir uso protegido hasta verificar la sesión y ofrecer una recuperación reintentable.

#### Scenario: Peticiones concurrentes cerca de expiración
- **WHEN** varias solicitudes protegidas necesitan renovar simultáneamente, incluso cuando la notificación de estado dispara listeners sincrónicos
- **THEN** todas esperan una única renovación y usan el token actualizado sin stack overflow ni envío del token vencido

#### Scenario: Refresh rechazado o proveedor caído
- **WHEN** Keycloak rechaza definitivamente el Refresh Token, una operación protegida recibe 401, o Keycloak no responde por conexión cerrada/indisponibilidad/timeout
- **THEN** ante rechazo definitivo o 401 la aplicación limpia credenciales y perfil, bloquea solicitudes protegidas y ofrece iniciar sesión; ante fallo temporal conserva credenciales solo en memoria, no afirma que la sesión expiró, bloquea operaciones protegidas hasta comprobarla y ofrece reintentar al recuperar conexión, sin ciclos de reintento

#### Scenario: Logout durante renovación
- **WHEN** termina una renovación iniciada antes de cerrar sesión
- **THEN** su resultado no restaura usuario ni tokens
