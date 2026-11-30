# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
