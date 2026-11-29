# Spec Delta

## ADDED Requirements

### Requirement: Emisión idempotente de credencial offline entre instancias
El servidor MUST devolver la misma credencial offline firmada y vigente para solicitudes autenticadas del mismo sujeto, tercero, conjunto canonizado de asignaciones/vehículos activos y política efectiva de vigencia. MUST coordinar el resultado en almacenamiento compartido entre instancias, limitarlo a su expiración y validar autorización y elegibilidad antes de devolverlo. MUST NOT guardar tokens de acceso ni exponer credenciales en logs.

#### Scenario: Solicitudes simultáneas desde pestañas distintas
- **WHEN** dos pestañas solicitan simultáneamente una credencial para el mismo sujeto, tercero y asignaciones activas
- **THEN** ambas reciben la misma credencial y expiración, aunque las solicitudes lleguen a instancias distintas del servidor

#### Scenario: Mismo contexto con orden diferente
- **WHEN** las mismas asignaciones se envían en diferente orden
- **THEN** el servidor reconoce el mismo contexto idempotente y devuelve la credencial vigente ya emitida

#### Scenario: Asignaciones distintas
- **WHEN** cambia el conjunto o la relación asignación/vehículo
- **THEN** el servidor valida la nueva elegibilidad y emite una credencial distinta vinculada al nuevo contexto

#### Scenario: Política de vigencia distinta
- **WHEN** la vigencia configurada del emisor cambia
- **THEN** el servidor no reutiliza una credencial emitida bajo una política de vigencia diferente

#### Scenario: Resultado persistido expirado
- **WHEN** el resultado almacenado ya expiró
- **THEN** no se devuelve y el servidor crea una nueva credencial solo después de validar el contexto actual

#### Scenario: Almacenamiento idempotente indisponible
- **WHEN** el servidor no puede leer o persistir el resultado compartido
- **THEN** responde un error temporal y no devuelve una credencial nueva que no pueda registrar

## MODIFIED Requirements

### Requirement: Preparación idempotente y cancelable
La preparación offline MUST ejecutarse como máximo una vez simultáneamente por combinación de sujeto, tercero y generación material de contexto; los cambios de estado de autenticación o autorización que no alteren esa combinación MUST NOT reiniciarla. MUST cancelar o invalidar solicitudes de una generación anterior y descartar sus resultados tardíos. Antes de emitir una credencial MUST reutilizar una credencial firmada aún válida cuyo sujeto, tercero y asignaciones coincidan con el contexto activo. MUST poder reintentarse desde el estado de la aplicación después de un fallo temporal, con backoff limitado y sin emitir credenciales activas duplicadas dentro de la misma instancia de aplicación.

#### Scenario: Renovación de token sin cambio de contexto
- **WHEN** se renueva el token o se publica un estado de autenticación/autorización sin cambiar sujeto, tercero, generación ni asignaciones elegibles
- **THEN** la preparación en curso continúa o la credencial coincidente se reutiliza y no se solicita otra credencial offline

#### Scenario: Cambio de tercero durante la preparación
- **WHEN** el conductor cambia de tercero mientras se emite la credencial
- **THEN** se cancela o invalida la preparación anterior y solo se conserva la credencial del nuevo contexto

#### Scenario: Credencial vigente para el contexto activo
- **WHEN** existe una credencial verificada cuya vigencia, sujeto, tercero y asignaciones coinciden con el contexto activo
- **THEN** la aplicación reutiliza esa credencial y no realiza una nueva emisión

#### Scenario: Reintento tras error temporal
- **WHEN** falla la preparación por red o por una respuesta temporal
- **THEN** el estado queda como no disponible o reintentable y una nueva conexión permite reintentar sin duplicar credenciales activas

#### Scenario: Resultado de generación obsoleta
- **WHEN** una respuesta de preparación llega después de que cambió el contexto que la inició
- **THEN** la aplicación descarta la respuesta y no persiste ni publica la credencial obsoleta

#### Scenario: Reconciliación de asignaciones activas
- **WHEN** el conductor recupera conexión, vuelve al foco o vence el intervalo de reconciliación mientras la aplicación está visible
- **THEN** la aplicación consulta asignaciones activas, reutiliza la credencial si el conjunto y vehículos coinciden y solo solicita una nueva emisión si el contexto firmado cambió
