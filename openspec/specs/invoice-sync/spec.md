# invoice-sync Specification

## Purpose

Permite a los conductores capturar facturas sin cobertura, sincronizarlas posteriormente y conocer el resultado, mientras reserva la resolución de conflictos al administrador autorizado del tercero.

## Requirements

### Requirement: Credencial offline limitada y firmada por el servidor
El servidor MUST emitir una credencial offline solo después de autenticar en línea a un DRIVER y validar su tercero y asignaciones. MUST firmarla asimétricamente y limitarla al alcance `invoice:offline-capture`, sujeto, tercero y asignaciones. Su vigencia MUST ser como máximo 72 horas. El cliente MUST verificar firma, emisor, expiración y contexto antes de habilitar captura.

#### Scenario: Emisión después de autenticación
- **WHEN** un DRIVER autenticado en línea solicita habilitar captura offline
- **THEN** el servidor emite una credencial firmada y acotada a su sujeto, tercero y asignaciones vigentes, con expiración no mayor a 72 horas

#### Scenario: Verificación local válida
- **WHEN** el conductor abre la aplicación sin conexión con una credencial válida y contexto coincidente
- **THEN** el cliente verifica la firma localmente y habilita solo captura local para las asignaciones incluidas

#### Scenario: Credencial expirada o alterada
- **WHEN** el cliente detecta que la credencial expiró, su firma no es válida o su contexto no coincide
- **THEN** bloquea nuevas capturas offline e informa que se requiere conexión para reautenticarse

#### Scenario: Sincronización con credencial offline
- **WHEN** el conductor intenta usar la credencial offline como autorización de una solicitud al backend
- **THEN** el servidor la rechaza y exige autenticación normal; el registro local se conserva para reintentar tras reautenticación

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

### Requirement: La credencial offline no autoriza operaciones de API
La credencial offline MUST NOT autorizar llamadas al backend. La sincronización y consulta requieren autenticación normal en línea. Al vencer el ticket, el cliente MUST impedir nuevas capturas, conservar la cola y permitir su envío tras reautenticación del mismo sujeto y tercero.

#### Scenario: Sincronización tras vencer la credencial
- **WHEN** una credencial offline expira mientras existen capturas pendientes
- **THEN** la aplicación conserva la cola, solicita conexión y reautenticación, y luego sincroniza con la sesión normal del mismo sujeto y tercero

### Requirement: Disponibilidad offline de captura de factura
La aplicación MUST permitir abrir la experiencia de captura MANUAL y QR sin red después de haber cargado su aplicación, sesión y contexto del conductor con conexión. MUST conservar localmente las asignaciones disponibles en el último contexto válido y no permitir iniciar una sesión nueva sin conexión.

#### Scenario: Aplicación previamente preparada sin red
- **WHEN** un DRIVER con sesión y contexto previamente validados abre la aplicación sin conexión
- **THEN** puede abrir la captura manual o QR y seleccionar solo asignaciones conservadas de ese contexto

#### Scenario: Se pierde la conexión con la aplicación abierta
- **WHEN** el navegador detecta que se perdió la conexión mientras el DRIVER usa la aplicación
- **THEN** la aplicación muestra la captura offline con la credencial y asignaciones previamente verificadas, conserva la cola local y no presenta un fallo de permisos o una sesión expirada solo por falta de red

#### Scenario: Se recupera la conexión después de la captura offline
- **WHEN** el navegador detecta que regresó la conexión
- **THEN** la aplicación vuelve a cargar la experiencia autenticada y sus permisos para sincronizar los registros pendientes

#### Scenario: Sin datos previos de contexto
- **WHEN** un DRIVER abre la aplicación sin conexión sin una credencial válida o asignaciones previamente disponibles
- **THEN** la aplicación informa que requiere conexión antes de iniciar una captura

#### Scenario: Aviso de preparación según rol
- **WHEN** un usuario que no tiene rol DRIVER consulta Facturas
- **THEN** no ve avisos de preparación offline ni secciones de cola o historial de captura del conductor

### Requirement: Sincronización idempotente y estados de envío
La aplicación MUST enviar registros pendientes al recuperar conexión usando una identidad estable por registro y MUST conservarlos localmente hasta recibir un resultado definitivo. Los reintentos MUST NOT crear facturas duplicadas. Un registro MUST transitar solo entre `PENDING`, `SENDING`, `RETRYABLE_FAILURE`, `REQUIRES_CORRECTION`, `CONFLICT`, `SYNCHRONIZED`, `LINKED` o `REJECTED`.

#### Scenario: Sincronización después de recuperar conexión
- **WHEN** la aplicación detecta conexión y existen facturas pendientes
- **THEN** intenta enviarlas y muestra el estado de envío correspondiente

#### Scenario: Reintento tras respuesta incierta
- **WHEN** se pierde la conexión antes de conocer el resultado de un envío
- **THEN** la aplicación reintenta con la misma identidad y el servidor devuelve el resultado original sin duplicar la factura

#### Scenario: Confirmación del servidor
- **WHEN** el servidor confirma la creación de la factura
- **THEN** la aplicación marca el registro como sincronizado y registra la confirmación recibida

#### Scenario: Error temporal
- **WHEN** el servidor no está disponible o el envío falla por una causa temporal
- **THEN** el registro permanece pendiente de reintento y el conductor puede ver el error

#### Scenario: Resultado terminal
- **WHEN** un envío queda sincronizado, vinculado o rechazado
- **THEN** no vuelve a enviarse automáticamente ni permite cambiar su resultado local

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

### Requirement: Conflicto de sincronización visible
El servidor MUST identificar los envíos que no puede aceptar automáticamente por conflicto de negocio y MUST conservarlos en un estado revisable, sin convertirlos en facturas confirmadas ni descartar la información presentada.

#### Scenario: Factura duplicada en el servidor
- **WHEN** una factura sincronizada colisiona con una factura existente del mismo tercero según la clave de negocio
- **THEN** el servidor marca el envío como conflicto revisable y no crea una segunda factura

#### Scenario: Asignación ya no elegible
- **WHEN** una factura sincronizada referencia una asignación que dejó de ser elegible antes de su confirmación
- **THEN** el servidor registra el conflicto para revisión y no cambia la asignación ni confirma automáticamente la factura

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

### Requirement: Resolución de conflictos por administrador tercero
Solo un THIRD_PARTY_ADMIN con permiso vigente sobre el tercero del registro MUST poder resolver un conflicto. Cada decisión MUST ser explícita, versionada y auditable; el DRIVER propietario MUST poder consultar el estado y resultado sin poder resolverlo. Una decisión de excepción MUST basarse en la factura, su imagen, el intervalo histórico de la asignación y un motivo del administrador; la hora del dispositivo no prueba por sí sola la captura.

#### Scenario: Administrador vincula duplicado
- **WHEN** un THIRD_PARTY_ADMIN autorizado confirma que un conflicto corresponde a una factura ya existente
- **THEN** puede vincular la captura offline a la factura existente o rechazarla, registra el motivo y deja una sola factura comercial

#### Scenario: Administrador aprueba asignación vencida excepcionalmente
- **WHEN** un THIRD_PARTY_ADMIN autorizado revisa la factura, imagen e historial de una asignación cerrada y aprueba una excepción con motivo
- **THEN** el sistema registra la factura conservando la asignación histórica, la decisión excepcional, su motivo, actor y fecha en auditoría

#### Scenario: Administrador rechaza conflicto de asignación
- **WHEN** un THIRD_PARTY_ADMIN autorizado determina que no procede aceptar una captura con asignación vencida
- **THEN** rechaza el envío con un motivo visible para el conductor y no crea una factura

#### Scenario: Conductor intenta resolver conflicto
- **WHEN** el DRIVER propietario solicita aceptar, asociar o rechazar el conflicto
- **THEN** el sistema deniega la operación y conserva el conflicto sin cambios

#### Scenario: Administrador de otro tercero
- **WHEN** un THIRD_PARTY_ADMIN intenta consultar o resolver un conflicto de un tercero no autorizado
- **THEN** el sistema deniega el acceso sin revelar los datos del registro

#### Scenario: Decisión concurrente
- **WHEN** un administrador resuelve un conflicto usando una versión que ya cambió
- **THEN** el sistema devuelve conflicto de versión y conserva la decisión vigente

### Requirement: Protección de la cola local
La aplicación MUST aislar cada captura local por sujeto y tercero. Al cerrar sesión, expirar la sesión o cambiar de sujeto, MUST impedir mostrar o sincronizar las capturas del sujeto anterior y eliminar sus imágenes y registros locales pendientes después de advertir que no están respaldados en el servidor.

#### Scenario: Cierre de sesión con capturas pendientes
- **WHEN** un DRIVER cierra sesión con facturas sin resultado de servidor
- **THEN** la aplicación advierte que se eliminarán del dispositivo y, tras confirmar el cierre, elimina sus datos locales

### Requirement: Historial paginado de sincronización para conductor y administrador tercero
El servidor MUST ofrecer al DRIVER un historial paginado de sus envíos del tercero activo, aislado por sujeto y tercero. El THIRD_PARTY_ADMIN autorizado MUST poder consultar los envíos del tercero activo. MUST incluir estados pendientes y terminales recibidos por el servidor, con un resumen para reconocer la factura. Si hubo resolución, MUST incluir acción, fecha, motivo y resultado asociado. MUST NOT incluir imágenes, QR completo ni identidad del administrador.

#### Scenario: Conductor consulta su historial
- **WHEN** un DRIVER consulta el historial de sincronización de su tercero
- **THEN** recibe únicamente sus envíos, paginados y ordenados, incluidos los rechazados y resueltos

#### Scenario: Consulta de otro conductor o tercero
- **WHEN** un DRIVER altera el tercero, sujeto, página o identificador para consultar envíos ajenos
- **THEN** el servidor limita la consulta a su identidad autorizada o la deniega sin revelar registros ajenos

#### Scenario: Conflicto resuelto por administrador
- **WHEN** un THIRD_PARTY_ADMIN resuelve un conflicto del conductor
- **THEN** el historial del conductor muestra el estado final, la acción administrativa, su fecha y motivo, y la factura resultante cuando exista

#### Scenario: Administrador consulta historial del tercero
- **WHEN** un THIRD_PARTY_ADMIN con permiso de lectura consulta el historial desde la página de facturas
- **THEN** recibe el historial paginado de envíos de su tercero activo y no recibe registros de otros terceros ni el sujeto interno del conductor

#### Scenario: Error recuperable del historial
- **WHEN** falla la conexión o el servicio al consultar el historial
- **THEN** la página explica que el historial no pudo cargarse y ofrece reintentar sin ocultar el motivo operativo general

### Requirement: Separación entre cola de trabajo e historial
La cola local de sincronización MUST mostrar solo capturas que requieren envío, reintento, corrección o revisión. Un registro `SYNCHRONIZED`, `LINKED` o `REJECTED` MUST dejar de aparecer en esa cola al recibir el resultado definitivo y MUST permanecer consultable en el historial del servidor si este recibió el envío. Las capturas rechazadas localmente sin recibo del servidor MUST identificarse como historial local, no como pendientes.

#### Scenario: Envío rechazado
- **WHEN** el servidor devuelve un rechazo definitivo para una factura offline
- **THEN** la factura desaparece de la cola pendiente y aparece como rechazada en el historial, con el motivo disponible

#### Scenario: Envío sincronizado o vinculado
- **WHEN** el servidor confirma, vincula o resuelve el envío
- **THEN** la factura desaparece de la cola pendiente y el historial conserva el estado y la referencia resultante

#### Scenario: Rechazo local sin registro del servidor
- **WHEN** una captura es rechazada antes de que el servidor cree un envío
- **THEN** se retira de la cola de sincronización y, si se conserva localmente, aparece solo en el historial de este dispositivo

### Requirement: Bandeja administrativa de conflictos contextual
La interfaz MUST mostrar el acceso a la bandeja administrativa solo cuando el actor tenga permisos de `THIRD_PARTY_ADMIN` para facturas y existan conflictos pendientes para el tercero activo. El contenido de revisión MUST abrirse en un modal paginado que preserve la comparación y las acciones de resolución autorizadas.

#### Scenario: No hay facturas por revisar
- **WHEN** el administrador carga facturas y el servidor devuelve cero conflictos
- **THEN** la pantalla no muestra una bandeja vacía ni un contador de conflictos en cero

#### Scenario: Hay facturas por revisar
- **WHEN** el servidor devuelve uno o más conflictos vigentes
- **THEN** la pantalla muestra un acceso con la cantidad y permite revisar el listado paginado en un modal

### Requirement: Validación precisa de hora y campos de factura
Los formularios MUST enviar la hora en formato `HH:mm:ss`, normalizando la entrada `HH:mm`. Las validaciones MUST preservar `INVALID_REQUEST`, identificar campos permitidos y describir el campo con un mensaje seguro sin reflejar valores enviados ni errores internos. Los mensajes MUST distinguir datos manuales de QR.

#### Scenario: Captura manual con hora válida
- **WHEN** el conductor guarda una hora `HH:mm` en alta o edición
- **THEN** el cliente envía la misma hora con segundos `:00`

#### Scenario: Hora inválida en API
- **WHEN** una petición manual contiene una hora distinta a `HH:mm:ss`
- **THEN** responde `INVALID_REQUEST`, el campo `invoiceTime` y un mensaje que indica el formato requerido

#### Scenario: QR inválido en envío offline
- **WHEN** la validación del envío QR falla por su contenido
- **THEN** el error identifica `qrContent` y usa un mensaje de QR, sin etiquetar la operación como factura manual

### Requirement: Vista compacta de facturas del conductor
La vista del DRIVER MUST separar facturas registradas, pendientes e historial en pestañas, ocultar Pendientes si no hay registros, diferir la carga del historial y mostrar el detalle pendiente en un modal sin identificadores internos. La cola MUST usar tarjetas en móvil y tabla paginada en pantallas amplias, conservar estados críticos y acciones, identificar cada captura mediante su número cuando esté disponible y permitir ver su imagen local desde el detalle cuando exista.

#### Scenario: Cola vacía
- **WHEN** el DRIVER no tiene registros que requieran trabajo
- **THEN** la pantalla no muestra la pestaña Pendientes

#### Scenario: Consulta de pendientes
- **WHEN** el DRIVER abre Pendientes y selecciona el detalle de un registro
- **THEN** ve el resumen de factura y el estado en un modal con sus acciones de corregir, reintentar o consultar conflicto

#### Scenario: Historial bajo demanda
- **WHEN** el DRIVER abre Facturas sin seleccionar Historial
- **THEN** la aplicación no solicita el historial al servidor hasta que se seleccione esa pestaña

#### Scenario: Avisos offline por rol
- **WHEN** un usuario sin rol DRIVER consulta facturas
- **THEN** no ve avisos de preparación offline ni navegación de captura local

#### Scenario: Captura pendiente con número disponible
- **WHEN** una captura manual o QR pendiente contiene un número de factura interpretable
- **THEN** su fila o tarjeta y el aviso de procesamiento muestran ese número en lugar de un rótulo genérico

#### Scenario: Captura QR pendiente no interpretable
- **WHEN** una captura QR heredada o dañada no permite obtener un número de factura
- **THEN** la cola muestra un rótulo genérico seguro y no revela el contenido QR original

#### Scenario: Consulta de imagen del registro pendiente
- **WHEN** el DRIVER abre el detalle de un registro pendiente que conserva una imagen local
- **THEN** puede abrirla en el visor de facturas y cerrarla sin abandonar el detalle ni exponer una ruta del dispositivo

#### Scenario: Registro pendiente sin imagen
- **WHEN** el DRIVER abre el detalle de una captura pendiente sin adjunto
- **THEN** la interfaz no muestra la acción `Ver imagen` ni un visor vacío
### Requirement: Formulario offline de captura QR
La captura offline MUST presentar un formulario Manual con asignación y campos compartidos, sin pestañas Manual/Código QR. MUST ofrecer `Registrar desde QR` como acción que abre el diálogo QR separado. El lector MUST reutilizar los componentes de lectura de imagen y cámara del alta ordinaria; en móviles MUST abrir cámara a pantalla completa y ofrecer la linterna cuando el dispositivo la soporte. Tras leer un QR, MUST mostrar un resumen legible en un formulario de revisión del diálogo QR, conservar oculto el contenido original y ofrecer la asignación compartida para guardarlo; MUST permitir regresar al formulario Manual sin perder su borrador ni imagen. Los avisos permanentes MUST usar mensajes compactos y el resultado de guardado MUST mostrarse como una notificación temporal. El QR y su adjunto opcional MUST guardarse como captura QR local; la captura Manual MUST conservar su imagen obligatoria. Los botones de adjunto MUST ocupar todo el ancho disponible. La selección de fuente `Tomar foto`/`Seleccionar archivo` MUST presentarse solo en móviles; en escritorio el selector de archivo se abrirá directamente. La validación de credenciales offline y el guardado local MUST mantenerse.

#### Scenario: Captura manual y QR en una superficie
- **WHEN** el DRIVER abre la captura offline
- **THEN** ve un solo formulario manual con una acción para leer código QR, asignación compartida y sus campos e imagen requeridos

#### Scenario: Captura offline con dos modos
- **WHEN** el DRIVER captura una factura manualmente o mediante `Registrar desde QR`
- **THEN** conserva el formulario Manual y su imagen aparte del diálogo QR, ve los datos interpretados en una vista previa legible y no puede revelar el contenido QR original

#### Scenario: Cámara QR a pantalla completa y linterna
- **WHEN** el DRIVER inicia la lectura QR desde un móvil
- **THEN** la cámara ocupa la pantalla y muestra los controles para detenerla y, cuando sea compatible, encender o apagar la linterna

#### Scenario: Revisión QR y regreso al borrador
- **WHEN** el DRIVER lee un QR desde la captura offline
- **THEN** ve una vista previa legible, puede guardar localmente con adjunto opcional o volver a la captura manual conservando sus datos e imagen, sin revelar el contenido original

#### Scenario: Experiencia compartida con el alta ordinaria
- **WHEN** el DRIVER alterna entre captura ordinaria y captura offline
- **THEN** encuentra los componentes compartidos de asignación, campos, lectura QR y resumen, mientras conserva el formulario Manual inline y cada flujo mantiene validación y guardado propios

#### Scenario: Fuente de imagen según dispositivo
- **WHEN** el DRIVER adjunta una imagen manual o una imagen aparte al QR desde móvil o escritorio
- **THEN** en móvil puede elegir `Tomar foto` o `Seleccionar archivo` y en escritorio se abre directamente el selector de archivos

### Requirement: Separadores de miles en importes offline
Los campos numéricos de captura offline MUST agrupar miles para facilitar la lectura y MUST normalizar el valor al guardarlo en la cola local.

#### Scenario: Valores de captura manual
- **WHEN** el DRIVER escribe un importe de cuatro o más dígitos
- **THEN** ve separadores de miles en el campo y el dispositivo conserva el valor numérico normalizado para sincronizar

### Requirement: Acceso administrativo y presentación de facturas
La página MUST ofrecer a THIRD_PARTY_ADMIN con permiso `invoices:read` una acción de barra para abrir el historial del tercero activo bajo demanda y volver a facturas. La acción Capturar factura del DRIVER MUST aparecer en esa barra antes del filtro.

#### Scenario: Acceso al historial de administrador tercero
- **WHEN** un THIRD_PARTY_ADMIN abre Facturas
- **THEN** puede abrir Consultar historial desde la barra y consultar páginas sin que se solicite hasta que use la acción

#### Scenario: Captura desde la barra de herramientas
- **WHEN** un DRIVER abre la lista de facturas
- **THEN** encuentra Capturar factura en la barra, antes del filtro, y no ve una acción duplicada fuera de ella

### Requirement: Presentación consistente de tablas
Las tablas reutilizadas por la aplicación MUST permitir desplazamiento horizontal sin recortar columnas, mantener encabezados claros y facilitar la lectura de filas.

#### Scenario: Tabla más ancha que el móvil
- **WHEN** una tabla contiene más columnas que el ancho disponible
- **THEN** el usuario puede desplazarse horizontalmente y consultar todas sus columnas

### Requirement: Mensajes específicos de corrección offline
Los mensajes de corrección offline MUST nombrar los campos o la imagen que se deben corregir mediante etiquetas seguras; los errores QR MUST indicar una acción apropiada para corregir la lectura.

#### Scenario: Corrección de campos o QR
- **WHEN** el servidor rechaza un campo, una imagen o un QR corregible
- **THEN** el conductor recibe una indicación concreta, sin errores internos ni valores privados del QR

### Requirement: Cola offline en pestaña independiente
La captura y la cola de sincronización offline MUST presentarse en pestañas separadas. La pestaña de pendientes MUST mostrar el total de registros que requieren envío, corrección o revisión, MUST abrir el listado paginado al seleccionarla y MUST ocultarse cuando la cola esté vacía.

#### Scenario: Conductor consulta pendientes offline
- **WHEN** un DRIVER abre la captura offline mientras existen registros que requieren acción
- **THEN** ve una pestaña `Pendientes (n)` separada de la captura y consulta la tabla o tarjetas al seleccionarla

#### Scenario: Cola offline vacía
- **WHEN** el dispositivo no tiene registros que requieran envío, corrección o revisión
- **THEN** la interfaz no muestra una pestaña de pendientes vacía y mantiene disponible la captura

### Requirement: Datos legibles de asignación en historial administrativo
El historial consultado por un `THIRD_PARTY_ADMIN` MUST mostrar el nombre del conductor y la placa del vehículo asociados a cada envío. MUST obtenerlos de la asignación y vehículo del tercero activo y MUST NOT exponer el sujeto interno ni identificadores internos del conductor.

#### Scenario: Administrador identifica conductor y vehículo
- **WHEN** un THIRD_PARTY_ADMIN autorizado consulta el historial paginado de su tercero
- **THEN** cada envío muestra el nombre del conductor y la placa asociada a su asignación en escritorio y móvil, sin incluir el sujeto interno del conductor

### Requirement: Preparación offline después de autenticación
Cuando un DRIVER termine de autenticar y tenga un contexto de tercero activo, la aplicación MUST preparar la credencial offline, las asignaciones elegibles y el lector QR sin exigir que abra Facturas.

#### Scenario: Login con un contexto seleccionable
- **WHEN** el conductor completa el login y selecciona un tercero autorizado
- **THEN** la aplicación solicita y verifica la credencial limitada, conserva las asignaciones del contexto y precarga el lector QR en segundo plano

#### Scenario: Login sin contexto válido
- **WHEN** la autenticación termina pero no existe un contexto DRIVER autorizado
- **THEN** la aplicación no solicita credencial offline y deja la captura no disponible con un motivo recuperable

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

### Requirement: Reapertura offline sin visitar Facturas
Un DRIVER que haya completado la preparación online MUST poder abrir la PWA o recargarla sin conexión y acceder a la captura manual o QR con la credencial y asignaciones conservadas.

#### Scenario: PWA reabierta sin conexión
- **WHEN** el conductor cierra y vuelve a abrir la PWA dentro de la vigencia de la credencial
- **THEN** la aplicación muestra la captura offline disponible sin requerir cargar primero la página Facturas

#### Scenario: Credencial vencida al reabrir
- **WHEN** la PWA se abre sin conexión y la credencial local ya expiró
- **THEN** la aplicación conserva la cola existente, bloquea nuevas capturas y solicita reconexión para reautenticarse

### Requirement: Sincronización al recuperar actividad
La cola offline MUST iniciar su sincronización al recuperar conexión, al recibir foco o al abrir la PWA, y MUST actualizar los estados visibles sin depender de que el usuario navegue a Facturas.

#### Scenario: Conexión recuperada con cola pendiente
- **WHEN** el navegador pasa a estar online y existe una cola del sujeto activo
- **THEN** se intenta sincronizar con la sesión normal y cada registro conserva su estado definitivo o reintentable

#### Scenario: Reapertura con cola pendiente
- **WHEN** el conductor abre la PWA con conexión después de haberla cerrado
- **THEN** la aplicación detecta la cola local, intenta sincronizarla y conserva los registros no resueltos para consulta posterior

### Requirement: Estado de preparación observable
La interfaz MUST exponer un estado de preparación offline asociado al contexto activo, incluyendo última preparación, expiración, cantidad de asignaciones almacenadas y causa de indisponibilidad, sin exponer la credencial ni identificadores internos.

#### Scenario: Preparación lista
- **WHEN** la credencial y las asignaciones se verifican correctamente
- **THEN** el conductor ve que la captura offline está lista y hasta cuándo es válida

#### Scenario: Preparación degradada
- **WHEN** el almacenamiento, la precarga QR o la emisión de credencial falla
- **THEN** el conductor ve una causa operativa segura y una acción para reintentar con conexión

### Requirement: Vigencia offline de 72 horas
La credencial offline MUST ser emitida y validada con una vigencia máxima de 72 horas; la política efectiva MUST provenir del backend y el cliente MUST rechazar credenciales que excedan ese límite.

#### Scenario: Reapertura dentro de la vigencia
- **WHEN** el conductor abre la PWA sin conexión antes de que transcurran 72 horas desde la emisión
- **THEN** puede capturar usando la credencial firmada y las asignaciones conservadas, sujeto a su expiración exacta

#### Scenario: Reapertura después de 72 horas
- **WHEN** el conductor abre la PWA sin conexión después de la expiración de la credencial
- **THEN** se bloquean nuevas capturas, se conservan pendientes y se solicita reconexión para emitir una credencial nueva

#### Scenario: TTL fuera de la política
- **WHEN** el cliente recibe una credencial con una duración superior a 72 horas o inconsistente con su fecha de expiración
- **THEN** la credencial se rechaza y la captura offline queda no disponible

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

### Requirement: Detalle local durante revisión
Un registro `CONFLICT` MUST conservar localmente sus campos o contenido QR y su imagen mientras la revisión siga vigente. MUST quedar excluido de reintentos automáticos de envío, permitir al DRIVER consultar el detalle completo y eliminarse del dispositivo solo cuando el servidor informe un resultado terminal.

#### Scenario: Envío entra en revisión
- **WHEN** el servidor clasifica una captura offline como `CONFLICT`
- **THEN** la cola conserva el payload y la imagen originales, muestra el estado En revisión y no vuelve a presentar el envío automáticamente

#### Scenario: Conductor consulta factura en revisión
- **WHEN** el DRIVER abre el detalle de una captura Manual o QR en revisión
- **THEN** ve los campos interpretables de la factura y puede abrir la imagen si fue adjuntada

#### Scenario: Revisión obtiene resultado terminal
- **WHEN** el servidor informa que el conflicto terminó como `SYNCHRONIZED`, `LINKED` o `REJECTED`
- **THEN** la aplicación retira el registro local y conserva el resultado consultable en el historial correspondiente
### Requirement: Recuperación segura de conflictos minimizados
El detalle propio de un envío en conflicto MUST devolver al DRIVER propietario únicamente los campos de revisión permitidos y si existe imagen. MUST NOT devolver el QR original, candidatos ni datos de otro propietario. La imagen temporal MUST estar disponible bajo demanda para su propietario y administradores autorizados, con respuesta privada sin caché.

#### Scenario: Recuperación de detalle antiguo
- **WHEN** un DRIVER autenticado consulta un conflicto propio cuyo registro local ya no conserva payload
- **THEN** el servidor devuelve los campos de factura permitidos y `imageAvailable`, y el cliente recupera un detalle legible sin reconstruir ni exponer el QR original

#### Scenario: Consulta de imagen propia en revisión
- **WHEN** el DRIVER solicita la imagen disponible de su propio conflicto vigente
- **THEN** el servidor autoriza la propiedad y el tercero, devuelve la imagen validada con caché privada deshabilitada y no expone su ruta física

#### Scenario: Consulta de conflicto ajeno
- **WHEN** un DRIVER intenta consultar el detalle o la imagen de un envío perteneciente a otro sujeto o tercero
- **THEN** el servidor deniega la operación sin revelar si existen campos, imagen o candidatos

#### Scenario: Recuperación temporalmente no disponible
- **WHEN** falla la consulta remota de un conflicto minimizado
- **THEN** la interfaz conserva el registro En revisión, muestra un error seguro con reintento y no presenta campos incompletos como detalle confirmado
