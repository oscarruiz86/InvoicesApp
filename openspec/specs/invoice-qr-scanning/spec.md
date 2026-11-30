# invoice-qr-scanning Specification

## Purpose

Capturar contenido QR de facturas mediante cámara o imagen local para revisar datos completos y confirmar su registro autorizado, sin extracción fiscal remota ni transcripción de campos faltantes.

## Requirements

### Requirement: Captura local y liberación de recursos

La UI MUST ofrecer cámara e imagen local. La cámara inicia por acción explícita y MUST detenerse al cancelar, cerrar, volver al registro manual, cambiar contexto, aceptar una lectura o detenerla. Al detenerse, MUST abortar lecturas pendientes, destruir la sesión, parar todos los tracks y limpiar el estado de procesamiento, incluso durante inicialización o decodificación. La UI MUST explicar permisos denegados, falta de cámara o contexto inseguro y conservar la alternativa de imagen local.

#### Scenario: Cámara no disponible
- **WHEN** el navegador no puede habilitar la cámara
- **THEN** muestra una explicación y permite seleccionar una imagen local sin permisos de cámara

#### Scenario: Salida durante lectura
- **WHEN** se cierra el diálogo o cambia el tercero activo
- **THEN** se detienen los tracks, se limpian imágenes y datos y se descartan resultados pendientes

#### Scenario: Detención durante inicialización o procesamiento
- **WHEN** el usuario detiene o cierra la cámara mientras una apertura o lectura está pendiente
- **THEN** el flujo invalida el resultado tardío, libera la sesión que llegue a crearse y deja de mostrar el indicador de procesamiento

#### Scenario: Reapertura después del cierre
- **WHEN** el usuario vuelve a abrir la captura QR después de cerrarla durante una lectura
- **THEN** inicia un estado limpio y puede abrir la cámara nuevamente sin reutilizar sesiones ni promesas obsoletas

### Requirement: Parsing estricto y completo

El parser MUST exigir NumFac, FecFac, HorFac, NitFac, DocAdq, ValFac, ValIva, ValOtroIm y ValTolFac con valores válidos. MUST aceptar registros delimitados por línea en formatos `clave: valor` y `clave=valor`, además de registros compactos separados por punto y coma. Para compatibilidad con emisores, MUST normalizar `ValTotalFac` a `ValTolFac`. CUFE y QRCode serán opcionales y validados cuando aparezcan. MUST rechazar campos obligatorios ausentes, claves duplicadas, valores ambiguos, formato incompatible y contenido que solo contenga una URL.

#### Scenario: Campo requerido ausente
- **WHEN** falta algún campo comercial obligatorio o está vacío
- **THEN** informa los nombres de campos faltantes, impide registrar y permite otra lectura sin habilitar entrada manual

#### Scenario: URL como único contenido
- **WHEN** se decodifica una URL sin el contenido estructurado requerido
- **THEN** informa formato no soportado y no navega ni consulta esa dirección

#### Scenario: QR compacto de emisor
- **WHEN** se recibe una cadena con pares `clave=valor` separados por punto y coma que incluye `ValTotalFac`
- **THEN** interpreta cada campo, normaliza el total a `ValTolFac` y valida todos los valores sin perder CUFE ni URL

### Requirement: Revisión protegida antes del registro

La interfaz MUST analizar localmente el texto decodificado y mostrar los datos extraídos en solo lectura, sin solicitar una previsualización al servidor. Los datos MUST NOT corregirse ni completarse desde el flujo QR. El usuario MUST seleccionar una asignación propia elegible y confirmar explícitamente. La captura visual MUST NOT crear la factura por sí sola ni adjuntar automáticamente la imagen utilizada para leer.

#### Scenario: Captura válida
- **WHEN** se lee contenido válido y completo
- **THEN** presenta los datos bloqueados, selección de vehículo/asignación y opción independiente de adjuntar imagen antes de confirmar

#### Scenario: Varios códigos en la escena
- **WHEN** hay varios códigos visibles o la lectura no corresponde a la factura deseada
- **THEN** se pausa tras un resultado, permite rechazarlo y exige nueva captura enfocada antes de confirmar

#### Scenario: Revisión local sin petición de preview
- **WHEN** el navegador decodifica un QR de factura
- **THEN** analiza el contenido y muestra la revisión sin llamar a `POST /api/invoices/qr/preview`

#### Scenario: Revisión sin aviso informativo general
- **WHEN** se abre la captura QR antes de leer o confirmar un código
- **THEN** el diálogo no muestra el aviso informativo general sobre revisar los datos, autenticidad fiscal y URL
- **AND** mantiene las instrucciones necesarias para capturar y los mensajes de error operativos

### Requirement: Selección del origen para adjunto opcional QR

La opción `Seleccionar archivo` como acción visible MUST presentarse solo en móvil, junto con `Tomar foto`. En escritorio, adjuntar imagen MUST abrir directamente el selector de archivos. Esta regla MUST aplicarse a los adjuntos manuales y QR en captura online y offline.

#### Scenario: Elegir origen del adjunto QR en móvil
- **WHEN** el usuario selecciona adjuntar una imagen aparte en móvil
- **THEN** puede elegir entre tomar una foto y seleccionar un archivo antes de que la imagen quede adjunta

#### Scenario: Acciones de origen alineadas en móvil
- **WHEN** se abre la elección de cámara o archivo para un adjunto QR en un viewport móvil
- **THEN** los botones de origen ocupan el mismo ancho disponible y quedan alineados

#### Scenario: Acciones de revisión QR en móvil
- **WHEN** se muestra el pie de revisión y confirmación QR en un viewport móvil
- **THEN** los botones visibles ocupan el ancho disponible del diálogo

#### Scenario: Selector de imagen en escritorio
- **WHEN** el usuario adjunta una imagen desde escritorio
- **THEN** se abre directamente el selector de archivos sin un diálogo intermedio con `Seleccionar archivo`

### Requirement: Datos no confiables y privacidad

El servidor MUST volver a parsear el contenido recibido y derivar los campos de factura sin aceptar valores comerciales sobrescritos. MUST NOT considerar origen QR una prueba de autenticidad fiscal. URLs MUST tratarse como datos no confiables sin navegación automática; imágenes y contenido MUST NOT enviarse a decodificadores de terceros.

#### Scenario: Intento de sobrescribir un importe
- **WHEN** la solicitud QR incluye un importe adicional o metadatos de origen manipulados
- **THEN** responde 400 sin registrar la factura

### Requirement: Errores y accesibilidad de captura

El flujo MUST diferenciar lectura ilegible, contenido inválido, duplicado, falta de permiso y fallo de servicio. MUST prevenir doble envío, soportar teclado, conservar foco y ofrecer distribución utilizable a 360 y 1280 px con los patrones visuales compartidos de Facturas e Invitaciones.

#### Scenario: Error recuperable
- **WHEN** falla el registro por indisponibilidad temporal y el contexto permanece vigente
- **THEN** conserva la revisión para reintentar con la misma clave de idempotencia sin escanear ni crear dos facturas

### Requirement: Cámara QR móvil a pantalla completa

En un viewport móvil, la vista de cámara QR MUST ocupar el área disponible de pantalla mientras esté activa, centrar el marco de lectura sobre el video y mantener visibles los controles para detenerla o volver. Cuando el dispositivo exponga control de linterna, la UI MUST permitir encenderla y apagarla. En viewport no móvil, la cámara MAY permanecer integrada en el diálogo sin cambiar el comportamiento de lectura.

#### Scenario: Abrir cámara en móvil
- **WHEN** un usuario abre la cámara QR en un viewport móvil
- **THEN** el video usa el área completa disponible y presenta controles accesibles por encima de la imagen
- **AND** mientras la cámara está lista para escanear muestra una instrucción para encuadrar el QR, sin indicar que la lectura ya se está procesando
- **AND** el marco de lectura queda centrado dentro del video y la linterna se puede alternar cuando la cámara lo soporta

#### Scenario: Detener cámara móvil
- **WHEN** el usuario detiene la cámara de pantalla completa sin haber leído un código
- **THEN** se liberan los recursos y vuelve al diálogo QR en estado listo para cámara o imagen local

#### Scenario: Mantener el foco durante captura de cámara
- **WHEN** la cámara QR está activa
- **THEN** solo se presentan las acciones propias de la captura activa, sin el botón para leer una imagen local

#### Scenario: Código leído en pantalla completa
- **WHEN** la cámara móvil obtiene una lectura única
- **THEN** se cierra la superficie de cámara, se liberan sus recursos y se presenta la revisión del contenido en el diálogo QR

### Requirement: Navegación entre registro QR y manual

El formulario Manual MUST abrir el registro QR mediante la acción `Registrar desde QR`, en un diálogo separado del formulario inline. Al volver o cancelar QR MUST abortar el trabajo pendiente, liberar la cámara y conservar el borrador Manual válido del mismo contexto. Reabrir QR MUST iniciar una lectura nueva y no aplicar resultados tardíos. Un cambio de contexto MUST descartar ambos borradores.

#### Scenario: Volver desde QR sin cámara activa
- **WHEN** el usuario selecciona `Volver al registro manual` desde QR sin cámara activa
- **THEN** se cierra el diálogo QR y reaparecen la asignación, datos e imagen previamente seleccionados en el formulario inline

#### Scenario: Volver con cámara activa
- **WHEN** el usuario vuelve al registro Manual mientras la cámara QR está activa o procesando
- **THEN** la lectura queda abortada, los tracks se detienen y el formulario Manual aparece sin recibir resultados QR tardíos

#### Scenario: Borrador invalidado por cambio de contexto
- **WHEN** el tercero activo cambia mientras existe un borrador Manual o QR
- **THEN** no se restaura el borrador anterior y la interfaz exige iniciar una captura dentro del nuevo contexto
### Requirement: Acción QR visible desde el formulario manual

La acción `Registrar desde QR` MUST aparecer en el formulario inline Manual, con estilo secundario e icono reconocible, y abrir el diálogo QR existente. El diálogo QR MUST conservar las acciones de cámara, lectura de imagen, regreso al formulario Manual y confirmación propias; cerrar QR MUST preservar el borrador Manual.

#### Scenario: Orden de acciones del formulario manual
- **WHEN** el usuario abre el alta y selecciona Manual
- **THEN** ve la acción `Registrar desde QR` y `Guardar factura` en el formulario inline Manual

#### Scenario: Ubicación y estilo del retorno al formulario
- **WHEN** el usuario selecciona `Registrar desde QR`
- **THEN** se abre el diálogo QR con `Abrir cámara`, `Leer imagen local` y `Volver al registro manual`

### Requirement: Instrucción y controles de cámara legibles en móvil

La instrucción del visor QR MUST ajustarse al ancho disponible y envolver el texto sin recortarlo. Los controles para linterna, detener la cámara y volver al registro Manual MUST permanecer visibles, ocupar el ancho disponible y permitir su uso táctil.

#### Scenario: Instrucción completa durante la lectura
- **WHEN** la cámara QR está abierta en un viewport móvil estrecho o con texto ampliado
- **THEN** la instrucción para encuadrar el QR se muestra completa en una o más líneas y no queda cortada horizontalmente

#### Scenario: Acciones de cámara táctiles
- **WHEN** el visor QR está activo en móvil
- **THEN** muestra los controles de linterna cuando esté disponible, detener cámara y volver al registro Manual como botones de ancho completo
