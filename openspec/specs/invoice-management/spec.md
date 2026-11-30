# invoice-management Specification

## Purpose

Registrar y consultar facturas manuales vinculadas a una asignación concreta, con adjuntos privados, aislamiento por tercero, edición parametrizada e historial recuperable.

## Requirements

### Requirement: Captura manual con ficha mínima

Cada factura MUST capturar vehículo, fecha, hora, número, NIT emisor, documento adquiriente, valor factura, IVA, otros impuestos y total. El registro MANUAL MUST incluir una imagen adjunta válida. El servidor MUST generar identificador, origen MANUAL, propietario, tercero, asignación, versión y fechas de registro. MUST rechazar metadatos manipulados y propiedades desconocidas.

#### Scenario: Registro válido
- **WHEN** un DRIVER autorizado envía la ficha válida para una asignación propia elegible
- **THEN** se crea una factura MANUAL versionada con metadatos de servidor

#### Scenario: Imagen requerida para registro manual
- **WHEN** un DRIVER autorizado intenta registrar una factura MANUAL sin imagen
- **THEN** responde 400 y no crea la factura

#### Scenario: Origen QR manipulado
- **WHEN** el cliente envía origen QR, CUFE o una URL para simular captura automática
- **THEN** responde 400 sin crear la factura ni consultar servicios externos

### Requirement: Asignación explícita y confirmada

Crear MUST confirmar una asignación ACTIVE propia del conductor para el vehículo y tercero activos en el instante de confirmación. La fecha comercial MUST NOT autorizar una asignación histórica cerrada. MUST conservar assignmentId, driverId, vehicleId y propietario inmutables, respetando las relaciones muchos a muchos.

#### Scenario: Varios conductores para un vehículo
- **WHEN** varios conductores tienen asignaciones activas sobre un vehículo y uno registra una factura
- **THEN** la factura conserva exclusivamente la asignación del conductor autenticado sin escoger otra relación por orden de consulta

#### Scenario: Cierre concurrente
- **WHEN** se cierra la asignación antes de confirmar el alta
- **THEN** el alta se rechaza sin factura ni evento parcial

#### Scenario: Vehículo sin asignación válida
- **WHEN** el conductor intenta crear una factura para un vehículo sin asignación ACTIVE propia en el tercero autorizado al instante de confirmación
- **THEN** se rechaza el alta sin persistir la factura ni un evento parcial

### Requirement: Formulario manual sin aviso de asignación

El formulario de alta manual MUST presentar la asignación como campo requerido y MUST NOT mostrar un aviso informativo separado sobre su selección.

#### Scenario: Abrir alta manual sin asignación seleccionada
- **WHEN** se abre el formulario para registrar una factura manual
- **THEN** el selector requerido de asignación aparece sin el aviso informativo que explica las reglas de asignación

### Requirement: Representación decimal y fechas verificables

Los importes MUST ser decimales no negativos con máximo dos decimales. Para una factura MANUAL, la suma de valor, IVA y otros impuestos MUST coincidir exactamente con el total. Para facturas QR, el sistema MUST conservar los importes válidos interpretados del origen y MUST NOT aplicar una tolerancia monetaria ni exigir que su suma coincida con el total durante una edición autorizada de `THIRD_PARTY_ADMIN`. Fecha y hora comercial MUST conservarse separadas del instante UTC de registro. NIT, documento y número MUST tratarse como texto; MUST NOT validar identidad del adquiriente mediante Keycloak.

#### Scenario: Total inconsistente
- **WHEN** el total de una factura MANUAL no coincide con la suma exacta o algún importe no cumple el formato
- **THEN** responde 400 sin redondear silenciosamente ni persistir la factura

#### Scenario: Diferencia de importes en factura QR
- **WHEN** un `THIRD_PARTY_ADMIN` autorizado edita una factura QR cuyos importes válidos suman una cantidad distinta del total conservado o editado
- **THEN** se guardan los importes decimales válidos sin imponer tolerancia de centavos ni alterar silenciosamente el total

### Requirement: Acceso aislado por rol

DRIVER con permiso vigente MUST crear y consultar solo facturas propias en su tercero autorizado. THIRD_PARTY_ADMIN MUST consultar y editar facturas dentro de su tercero autorizado con invoices:update, sin restricciones por origen MANUAL/QR ni ventana temporal. APP_ADMIN y COMPANY_ADMIN MUST NOT recibir acceso implícito. Los filtros de ámbito MUST preceder conteos y paginación.

#### Scenario: Acceso ajeno
- **WHEN** un actor con permiso consulta un identificador ajeno o inexistente
- **THEN** recibe el mismo 404 neutro, también para la imagen

#### Scenario: Falta de permiso
- **WHEN** un actor sin permiso solicita una operación
- **THEN** responde 403 antes de consultar la existencia del recurso

### Requirement: Edición parametrizada y versionada

Editar MUST exigir origen MANUAL, versión vigente y política temporal válida de Configuration. El plazo MUST partir de createdAt con reloj de servidor y límite exclusivo; la política efectiva al editar MUST determinar la duración. Sin servicio o parámetro válido MUST responder 503 sin edición ni plazo fijo de respaldo. Los vínculos, propietario y origen MUST ser inmutables.

#### Scenario: Servicio de parámetros pendiente
- **WHEN** se solicita editar y Configuration todavía no ofrece una política válida
- **THEN** responde 503 y conserva la factura; alta y consulta siguen disponibles

#### Scenario: Ventana agotada o versión obsoleta
- **WHEN** el instante alcanza el límite de edición o se utiliza una versión obsoleta
- **THEN** rechaza la edición con error distinguible sin cambiar datos ni historial

### Requirement: Adjuntos privados

El sistema MUST aceptar como máximo una imagen JPEG o PNG de hasta 5 MiB después de normalizarla, validar contenido y dimensiones, y servirla únicamente tras autorizar acceso a la factura. MUST NOT exponer la raíz, clave o ruta pública ni aceptar URLs remotas. Agregar o reemplazar una imagen después del alta MUST aplicar la política y versión de edición.

#### Scenario: Imagen inválida
- **WHEN** se envía un archivo con tipo real diferente, tamaño excesivo, dimensiones no admitidas o contenido inválido
- **THEN** se rechaza la operación sin crear referencia rota ni adjunto accesible

#### Scenario: Descarga autorizada sin revelar ubicación
- **WHEN** un actor autorizado solicita la imagen mediante el endpoint privado de la factura
- **THEN** recibe el JPEG o PNG validado y la respuesta no revela proveedor, raíz ni clave de almacenamiento

### Requirement: Duplicidad e idempotencia

El par normalizado NIT emisor y número de factura MUST ser único por tercero. Crear MUST exigir clave de idempotencia por actor y tercero; repetir la misma solicitud MUST recuperar su resultado y reutilizar una clave con otro contenido MUST producir 409. Los conflictos MUST NOT revelar datos ajenos.

#### Scenario: Creación concurrente duplicada
- **WHEN** dos solicitudes intentan registrar la misma clave de negocio en un tercero
- **THEN** se conserva una sola factura y las respuestas distinguen repetición idempotente de conflicto

### Requirement: Historia y trazabilidad durables

Cada mutación MUST confirmar factura, referencia de adjunto y evento durable de forma consistente, revalidando autoridad y revisiones consumidas. Como el objeto no participa en la transacción MongoDB, MUST aplicarse una compensación verificable que evite publicar referencias rotas y retire objetos nuevos no referenciados. El evento MUST registrar actor, instante, recurso, correlación y campos cambiados sin imagen, documento completo ni ubicación física. Cerrar asignaciones o cambiar recursos MUST NOT reescribir facturas históricas.

#### Scenario: Fallo del evento
- **WHEN** falla la captura durable de auditoría
- **THEN** no se confirma la mutación y se conserva el estado anterior

#### Scenario: Fallo al reemplazar imagen
- **WHEN** falla la escritura o verificación de la imagen reemplazante
- **THEN** se conservan la factura, la referencia y la imagen anterior sin publicar el reemplazo

#### Scenario: Confirmación antes de retirar la imagen anterior
- **WHEN** un reemplazo se confirma en MongoDB con la nueva referencia y su auditoría
- **THEN** la imagen anterior se elimina después de la confirmación o queda registrada para limpieza reintentable sin afectar la lectura nueva

### Requirement: REST e interfaz coherentes

El sistema MUST documentar alta, listado, detalle, edición y lectura de imagen con Bearer y contexto explícito en OpenAPI 3.1. La UI MUST reutilizar los patrones compartidos de Invitaciones, ofrecer filtros y paginación, manejar cambios de contexto y funcionar con teclado a 360 y 1280 px.

#### Scenario: Cambio de contexto durante carga
- **WHEN** cambia o se pierde el tercero activo
- **THEN** la interfaz limpia datos y formularios previos y descarta sus respuestas pendientes

### Requirement: Alta QR diferenciada sobre la misma factura

El sistema MUST registrar facturas QR mediante una operación diferenciada, estableciendo origen QR en servidor y reutilizando asignación confirmada, clave comercial, idempotencia, almacenamiento y auditoría de Invoice. La operación manual MUST seguir rechazando origen QR, CUFE y URL declarados. No se creará un agregado paralelo.

#### Scenario: Alta QR autorizada
- **WHEN** un DRIVER con invoices:create confirma un contenido QR completo para su asignación propia elegible
- **THEN** se registra una factura con origen QR y sus referencias históricas en la misma colección de facturas

#### Scenario: Duplicado entre orígenes
- **WHEN** se intenta registrar por QR una factura con NIT y número ya existentes en el tercero por captura manual
- **THEN** responde 409 sin crear otra factura ni revelar información ajena

### Requirement: Proveedor único de imágenes configurable

Las imágenes de factura MUST almacenarse mediante el único proveedor seleccionado por configuración de servidor. La primera implementación MUST admitir `local`; un proveedor ausente, no soportado o incompleto MUST impedir la operación de imagen con un error neutro y MUST NOT activar otro proveedor como respaldo implícito.

#### Scenario: Proveedor local seleccionado
- **GIVEN** configuración válida para el proveedor `local`
- **WHEN** se crea, consulta o reemplaza una imagen de factura autorizada
- **THEN** la operación usa exclusivamente el almacenamiento local configurado

#### Scenario: Proveedor inválido
- **WHEN** una ruta de factura que necesita una imagen se ejecuta con proveedor ausente, desconocido o incompleto
- **THEN** responde un error de configuración neutro sin escribir la factura, la referencia ni el archivo

### Requirement: Clave jerárquica y segura del objeto

Cada imagen local MUST usar la clave `<empresa>/<tercero>/<vehiculo>/<factura>/imagen.<ext>`, formada solo con identificadores internos validados y extensión derivada del contenido normalizado. `empresa` MUST ser el namespace técnico configurado y MUST NOT alterar el ámbito de autorización de la factura. Ningún segmento MUST permitir rutas absolutas ni traversal.

#### Scenario: Imagen PNG normalizada
- **GIVEN** namespace e identificadores internos válidos
- **WHEN** se almacena una imagen cuyo contenido normalizado es PNG
- **THEN** el objeto queda en `<empresa>/<tercero>/<vehiculo>/<factura>/imagen.png` dentro de la raíz configurada

#### Scenario: Segmento inseguro
- **WHEN** cualquier segmento de la clave intenta escapar de la raíz o no cumple el formato interno permitido
- **THEN** la operación se rechaza antes de crear, leer, reemplazar o eliminar archivos

### Requirement: Referencia durable sin binario nuevo en MongoDB

Las nuevas mutaciones MUST guardar en MongoDB proveedor, clave, tipo, tamaño, dimensiones y hash de la imagen, pero MUST NOT guardar su binario. La lectura MUST verificar que el objeto corresponde con la referencia y MUST fallar de forma neutra ante ausencia o discrepancia, sin buscar silenciosamente otro proveedor.

#### Scenario: Alta con imagen persistida
- **WHEN** se confirma una factura nueva con imagen válida
- **THEN** MongoDB conserva la referencia y metadatos del objeto y no contiene una copia nueva del binario

#### Scenario: Objeto ausente o alterado
- **WHEN** la referencia existe pero el objeto no está disponible o no coincide con sus metadatos verificables
- **THEN** la descarga falla de forma neutra sin devolver contenido parcial ni consultar un proveedor alternativo

### Requirement: Restricción de edición de factura QR por rol

Una factura QR MUST NOT permitir edición posterior de datos comerciales, vínculos, origen o imagen por DRIVER ni por roles sin invoices:update. THIRD_PARTY_ADMIN con invoices:update MAY editar los campos comerciales y la imagen en su tercero autorizado, conservando el origen QR y sus metadatos originales. La autorización del tercero y la versión esperada MUST seguir confirmándose transaccionalmente.

#### Scenario: Administrador de tercero edita QR
- **WHEN** un THIRD_PARTY_ADMIN con invoices:update solicita cambiar una factura QR o reemplazar su imagen dentro de su tercero autorizado
- **THEN** se aplican los cambios con control de versión y auditoría, conservando el origen QR y sus metadatos

#### Scenario: Conductor intenta editar QR
- **WHEN** un DRIVER intenta cambiar una factura QR
- **THEN** responde 403 QR_IMMUTABLE sin modificar factura o auditoría

#### Scenario: Administrador de tercero edita factura fuera de ventana
- **WHEN** un THIRD_PARTY_ADMIN con invoices:update edita una factura manual luego de vencida la ventana configurable
- **THEN** se permite el cambio si la autorización de tercero y la versión esperada siguen vigentes

### Requirement: Procedencia QR mínima y estable

La factura QR MUST conservar versión del parser y hash del contenido recibido, CUFE y URL si existen, sin guardar contenido completo en logs o auditoría. CUFE MUST ser único por tercero cuando esté presente; registros MANUAL sin CUFE MUST seguir siendo válidos. Una lectura QR MUST NOT certificar la autenticidad de esos datos.

#### Scenario: CUFE ya registrado
- **WHEN** otra captura del mismo tercero presenta CUFE existente con número diferente
- **THEN** devuelve conflicto neutro y no modifica la factura previa

#### Scenario: Consulta histórica
- **WHEN** se cierra la asignación que sustentó una factura QR
- **THEN** las consultas autorizadas conservan origen, campos, procedencia y referencias históricas sin reasignarla

### Requirement: Presentación diferida de factura capturada offline
Un DRIVER MUST poder conservar localmente una factura MANUAL completa con su imagen o el contenido QR con una imagen opcional y presentarla posteriormente al servidor. La captura local MUST quedar distinguida de una factura confirmada. Al recibirla, el servidor MUST aplicar autorización, asignación, campos, imagen, duplicidad e idempotencia vigentes.

#### Scenario: Captura completa sin conexión
- **WHEN** un DRIVER captura una factura manual válida sin conexión
- **THEN** el dispositivo conserva sus datos e imagen para envío posterior y no la muestra como factura confirmada

#### Scenario: Validación del servidor al sincronizar
- **WHEN** el dispositivo presenta una factura capturada offline al recuperar conexión
- **THEN** el servidor vuelve a validar la solicitud con las reglas vigentes antes de crear la factura

#### Scenario: QR capturado sin conexión
- **WHEN** un DRIVER escanea un QR sin conexión y guarda el contenido con una asignación disponible
- **THEN** el dispositivo conserva el contenido sin declararlo validado y el servidor aplica el parser QR vigente al sincronizarlo

#### Scenario: Solicitud inválida al sincronizar
- **WHEN** la solicitud offline no satisface las validaciones vigentes del servidor
- **THEN** no se crea la factura y se devuelve un resultado clasificado como reintento, corrección, rechazo o conflicto según la causa

#### Scenario: QR inválido al sincronizar
- **WHEN** el parser del servidor determina que un contenido QR pendiente es inválido, incompleto o no soportado
- **THEN** no se crea la factura y el envío queda en corrección requerida sin conservar procedencia QR como válida

### Requirement: Alta excepcional con asignación histórica
El sistema MUST crear una factura desde un envío offline con asignación cerrada solo mediante una decisión versionada de un THIRD_PARTY_ADMIN autorizado. La factura resultante MUST conservar al DRIVER como propietario y la asignación histórica; la decisión administrativa MUST quedar separada de la creación original y ser auditable.

#### Scenario: Aprobación excepcional autorizada
- **WHEN** un THIRD_PARTY_ADMIN aprueba un conflicto vigente de asignación cerrada
- **THEN** el sistema crea una única factura del DRIVER propietario, conserva la asignación cerrada y registra al administrador como quien aprobó la excepción

### Requirement: Identificación del canal de captura offline
Cada factura MUST exponer el canal de captura `ONLINE` u `OFFLINE` de manera independiente de su origen MANUAL o QR. El backend MUST guardar `OFFLINE` al crear una factura desde una presentación offline y `ONLINE` al crearla desde el flujo ordinario. Las facturas existentes sin el campo MUST ser compatibles y exponerse como `ONLINE`. La lista de facturas MUST mostrar una etiqueta legible para las capturadas offline.

#### Scenario: Factura offline aceptada
- **WHEN** el servidor confirma una captura offline como factura
- **THEN** la factura se consulta con canal `OFFLINE` y la lista la identifica como registrada sin conexión

#### Scenario: Factura ingresada en línea
- **WHEN** un usuario crea una factura mediante el flujo ordinario, incluso si su origen es QR
- **THEN** la factura se consulta con canal `ONLINE`

#### Scenario: Factura histórica sin canal
- **WHEN** la aplicación lista o consulta una factura existente que no tiene `captureChannel`
- **THEN** la interpreta como `ONLINE` sin requerir migración destructiva

### Requirement: Presentación del conductor asociado

Las representaciones autorizadas de lista y detalle de factura MUST incluir el identificador y el nombre presentable del conductor asociado a la asignación histórica. La UI MUST mostrar el conductor en cada fila o tarjeta, en el detalle y en la edición; en detalle y edición MUST ser de solo lectura y MUST NOT permitir cambiar conductor, asignación o vehículo.

#### Scenario: Conductor visible en el listado
- **WHEN** un usuario autorizado consulta facturas
- **THEN** cada resultado muestra el nombre del conductor asociado sin requerir abrir el detalle

#### Scenario: Conductor visible en detalle y edición
- **WHEN** un usuario autorizado abre el detalle o la edición de una factura
- **THEN** ve el nombre y el identificador del conductor como texto de solo lectura; en edición se muestra como una etiqueta estática, sin control de entrada ni cambios en la solicitud de actualización

#### Scenario: Nombre histórico no disponible
- **WHEN** la factura es legible pero el nombre presentable del conductor ya no puede resolverse
- **THEN** la interfaz muestra el identificador conservado y un indicador neutro de nombre no disponible sin ocultar la factura

### Requirement: Acciones de tarjeta móvil de factura

Las tarjetas móviles de factura MUST ofrecer la consulta en un botón de ancho completo y MUST identificar las facturas editables mediante un distintivo visible.

#### Scenario: Consultar factura desde tarjeta móvil
- **WHEN** una factura aparece en una tarjeta para viewport móvil
- **THEN** el botón `Consultar factura` ocupa el ancho interior disponible de la tarjeta

#### Scenario: Distintivo de edición en tarjeta móvil
- **WHEN** una factura disponible para edición se presenta en una tarjeta móvil
- **THEN** la tarjeta muestra un distintivo `Editable` junto al número para facilitar su identificación
- **AND** no muestra el distintivo si faltan permiso o elegibilidad para editar

### Requirement: Selección móvil del soporte manual

El registro manual MUST presentar una única acción para adjuntar imagen. En un viewport móvil con puntero táctil, activarla MUST preguntar si se desea tomar una foto o seleccionar un archivo; con puntero de escritorio MUST abrir directamente el selector de archivos, aunque la ventana sea estrecha. Ambas entradas MUST aceptar JPEG o PNG, aplicar las mismas validaciones y mostrar la misma previsualización antes de guardar.

#### Scenario: Tomar foto desde el registro manual
- **WHEN** un usuario móvil activa `Adjuntar imagen` y elige tomar una foto
- **THEN** el dispositivo ofrece capturar una fotografía y la imagen aceptada queda seleccionada en el formulario

#### Scenario: Elegir archivo desde el registro manual
- **WHEN** un usuario móvil activa `Adjuntar imagen` y elige seleccionar un archivo
- **THEN** puede seleccionar una imagen JPEG o PNG existente sin quedar forzado a abrir la cámara

#### Scenario: Capturar soporte según viewport
- **WHEN** se muestra el formulario manual en viewport móvil con puntero táctil o en escritorio
- **THEN** se presenta una sola acción que ofrece cámara y archivos en móvil y abre directamente archivos en escritorio

#### Scenario: Ventana estrecha con puntero de escritorio
- **WHEN** se muestra el formulario en un viewport estrecho pero el dispositivo usa un puntero de escritorio
- **THEN** la acción abre directamente el selector de archivos y no muestra la opción `Tomar foto`

#### Scenario: Acciones del formulario en móvil
- **WHEN** se muestra el pie del formulario manual en un viewport móvil
- **THEN** cada botón ocupa el ancho disponible del diálogo

#### Scenario: Acciones del selector de imagen en móvil
- **WHEN** se abre la elección entre cámara y archivo desde el formulario manual en un viewport móvil
- **THEN** los botones para tomar foto, seleccionar archivo y cancelar ocupan el mismo ancho disponible y quedan alineados

### Requirement: Validación accionable por campo

Los rechazos `INVALID_REQUEST` de alta o edición MUST incluir una lista estable de campos afectados cuando la causa sea atribuible a campos de factura. La UI MUST conservar el formulario, marcar cada campo indicado, mostrar ayuda específica y llevar el foco al primer campo inválido según el orden visual.

#### Scenario: NIT del emisor inválido
- **WHEN** el servidor rechaza el formato del NIT del emisor
- **THEN** la respuesta identifica `issuerNit` y el formulario resalta y enfoca NIT con una explicación específica

#### Scenario: Fecha de factura vacía o inválida
- **WHEN** la factura tiene una fecha vacía o que no existe en el calendario
- **THEN** la respuesta identifica `invoiceDate` y el formulario muestra la ayuda de fecha, la resalta y enfoca ese campo sin alerta genérica

#### Scenario: Total inconsistente
- **WHEN** el total manual no coincide exactamente con valor, IVA y otros impuestos
- **THEN** la respuesta identifica `amount`, `vatAmount`, `otherTaxesAmount` y `totalAmount`, y el formulario marca los cuatro campos y enfoca el primero de ellos

#### Scenario: Varios errores de validación
- **WHEN** una solicitud contiene varios campos inválidos identificables
- **THEN** la respuesta enumera todos los campos sin duplicados y el formulario muestra sus errores en una sola validación

#### Scenario: Error no atribuible a un campo
- **WHEN** la operación falla por autorización, conflicto, indisponibilidad o una causa sin campo corregible
- **THEN** la interfaz conserva el tratamiento general existente y no marca campos arbitrarios

#### Scenario: El servicio de guardado devuelve errores de campo
- **WHEN** el servicio de guardado rechaza la factura con campos de validación
- **THEN** la pantalla conserva esos campos, los resalta, enfoca el primero y evita reemplazarlos por un mensaje genérico

#### Scenario: Identificar los campos requeridos
- **WHEN** el usuario abre el formulario de factura
- **THEN** cada campo requerido se identifica visualmente con un asterisco, incluida la imagen al registrar una factura manual

### Requirement: Indicador compacto de captura offline

El estado de preparación offline MUST mostrarse como un indicador breve alineado a la derecha. La información detallada de asignaciones, vigencia, pendientes y persistencia MUST aparecer en el tooltip del indicador, no en una alerta horizontal cuando la captura está lista.

#### Scenario: Ver detalles de captura offline
- **WHEN** la credencial offline está lista
- **THEN** el usuario ve el indicador compacto a la derecha y puede consultar sus detalles mediante tooltip

#### Scenario: Reintentar desde el indicador offline
- **WHEN** la preparación offline aún no está lista
- **THEN** el chip presenta solo un icono de actualizar, y tanto el chip como el icono ejecutan el reintento

### Requirement: Orden de acciones de registro manual

El alta Manual MUST conservar el formulario inline existente, con sus campos, validación, adjunto y acciones `Cancelar`, `Registrar desde QR` y `Guardar factura`. La lectura QR MUST abrir el flujo QR existente en un diálogo separado y no alterar el formulario Manual. La edición de una factura existente MUST permanecer separada y no ofrecer cambio de origen.

#### Scenario: Orden de acciones de registro manual
- **WHEN** el usuario abre la captura de factura
- **THEN** ve el formulario inline Manual existente sin pestañas Manual/QR y conserva sus acciones actuales

#### Scenario: Entrada única a los modos de alta
- **WHEN** un DRIVER autorizado selecciona `Capturar factura`
- **THEN** se abre el formulario inline Manual existente y `Registrar desde QR` abre el diálogo QR separado

#### Scenario: Selección de imagen según dispositivo
- **WHEN** el usuario adjunta una imagen en un dispositivo móvil
- **THEN** puede elegir `Tomar foto` o `Seleccionar archivo`; en escritorio el botón abre directamente el selector de archivo sin mostrar `Seleccionar archivo` como acción

#### Scenario: Edición fuera de la captura unificada
- **WHEN** un usuario autorizado edita una factura existente
- **THEN** la interfaz abre el formulario correspondiente a su origen sin ofrecer cambiar entre Manual y Código QR

### Requirement: Visor accesible de imagen de factura

La imagen autorizada de una factura MUST abrirse en un visor superpuesto de pantalla completa que preserve su proporción. El visor MUST permitir acercar, alejar y restablecer el zoom, y MUST poder cerrarse mediante control visible, teclado y gesto de retorno del navegador sin alterar la factura.

#### Scenario: Abrir imagen a pantalla completa
- **WHEN** un usuario autorizado selecciona ver la imagen de una factura
- **THEN** el soporte ocupa el área disponible del viewport sobre la vista anterior y muestra controles de zoom y cierre

#### Scenario: Aplicar y restablecer zoom
- **WHEN** el usuario acerca o aleja la imagen mediante controles, teclado o gesto compatible
- **THEN** el visor actualiza la escala dentro de límites definidos y permite restablecerla a la vista ajustada

#### Scenario: Cerrar el visor
- **WHEN** el usuario cierra el visor
- **THEN** se libera la URL temporal de la imagen cuando ya no se necesita y el foco vuelve al control que lo abrió

### Requirement: Ancho de los controles de adjunto

Los botones `Adjuntar imagen` y `Adjuntar imagen aparte` MUST ocupar todo el ancho disponible del formulario. Las opciones de origen de imagen en móvil MUST compartir el mismo ancho y alinearse verticalmente.

#### Scenario: Botón de adjunto en captura manual
- **WHEN** el usuario abre el formulario manual en móvil o escritorio
- **THEN** el botón para adjuntar imagen ocupa el ancho disponible del formulario
