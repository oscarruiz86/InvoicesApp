# Spec Delta

## MODIFIED Requirements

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

Después de revisar una lectura QR, el adjunto opcional MUST ofrecer una acción única. En móvil, activarla MUST permitir elegir cámara o archivo; en escritorio MUST abrir directamente el selector de archivos. El adjunto se mantiene independiente de la imagen que se usó para leer el QR.

#### Scenario: Elegir origen del adjunto QR en móvil
- **WHEN** el usuario selecciona adjuntar una imagen aparte en móvil
- **THEN** puede elegir entre tomar una foto y seleccionar un archivo antes de que la imagen quede adjunta

#### Scenario: Acciones de origen alineadas en móvil
- **WHEN** se abre la elección de cámara o archivo para un adjunto QR en un viewport móvil
- **THEN** los botones de origen ocupan el mismo ancho disponible y quedan alineados

#### Scenario: Acciones de revisión QR en móvil
- **WHEN** se muestra el pie de revisión y confirmación QR en un viewport móvil
- **THEN** los botones visibles ocupan el ancho disponible del diálogo
