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

## ADDED Requirements

### Requirement: Cámara QR móvil a pantalla completa

En un viewport móvil, la cámara QR MUST ocupar la pantalla completa mientras esté activa, respetar las áreas seguras del dispositivo y mantener visibles los controles para detenerla o volver. En viewport no móvil, la cámara MAY permanecer integrada en el diálogo sin cambiar el comportamiento de lectura.

#### Scenario: Abrir cámara en móvil
- **WHEN** un usuario abre la cámara QR en un viewport móvil
- **THEN** el video usa el área completa disponible y presenta controles accesibles por encima de la imagen

#### Scenario: Detener cámara móvil
- **WHEN** el usuario detiene la cámara de pantalla completa sin haber leído un código
- **THEN** se liberan los recursos y vuelve al diálogo QR en estado listo para cámara o imagen local

#### Scenario: Código leído en pantalla completa
- **WHEN** la cámara móvil obtiene una lectura única
- **THEN** se cierra la superficie de cámara, se liberan sus recursos y se presenta la revisión del contenido en el diálogo QR

### Requirement: Navegación entre registro QR y manual

El flujo QR MUST mostrar una acción explícita `Volver al registro manual`. Al activarla MUST cancelar cualquier trabajo QR, liberar la cámara y reabrir el formulario manual del mismo contexto, restaurando el borrador que existía antes de cambiar a QR cuando todavía sea válido.

#### Scenario: Volver desde QR sin cámara activa
- **WHEN** el usuario selecciona volver al registro manual desde el diálogo QR
- **THEN** se cierra QR y aparece el formulario manual con su asignación, campos e imagen previamente seleccionados

#### Scenario: Volver con cámara activa
- **WHEN** el usuario selecciona volver al registro manual mientras la cámara QR está activa o procesando
- **THEN** la lectura queda abortada, los tracks se detienen y el formulario manual se abre sin recibir resultados QR tardíos

#### Scenario: Borrador invalidado por cambio de contexto
- **WHEN** el tercero activo cambia antes de volver al registro manual
- **THEN** no se restaura el borrador anterior y la interfaz exige iniciar un registro dentro del nuevo contexto

### Requirement: Acción QR visible desde el formulario manual

La acción `Registrar desde QR` MUST aparecer después de cancelar y antes de `Guardar factura`, con estilo de botón secundario y un icono reconocible. `Guardar factura` MUST ser la última acción.

#### Scenario: Orden de acciones del formulario manual
- **WHEN** el usuario abre el formulario de alta manual
- **THEN** `Registrar desde QR` aparece antes de `Guardar factura` y guardar queda como última acción

#### Scenario: Ubicación y estilo del retorno al formulario
- **WHEN** se muestran las acciones para abrir la cámara o leer una imagen local
- **THEN** `Volver al registro manual` aparece después de esas acciones como un botón delineado
