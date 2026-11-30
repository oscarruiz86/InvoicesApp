# Spec Delta

## MODIFIED Requirements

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

La acción `Registrar desde QR` MUST aparecer en el formulario inline Manual y abrir el diálogo QR existente. El diálogo QR MUST conservar las acciones de cámara, lectura de imagen, regreso al formulario Manual y confirmación propias; cerrar QR MUST preservar el borrador Manual.

#### Scenario: Orden de acciones del formulario manual
- **WHEN** el usuario abre el alta y selecciona Manual
- **THEN** ve la acción `Registrar desde QR` y `Guardar factura` en el formulario inline Manual

#### Scenario: Ubicación y estilo del retorno al formulario
- **WHEN** el usuario selecciona `Registrar desde QR`
- **THEN** se abre el diálogo QR con `Abrir cámara`, `Leer imagen local` y `Volver al registro manual`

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

## ADDED Requirements

### Requirement: Instrucción y controles de cámara legibles en móvil

La instrucción del visor QR MUST ajustarse al ancho disponible y envolver el texto sin recortarlo. Los controles para linterna, detener la cámara y volver al registro Manual MUST permanecer visibles, ocupar el ancho disponible y permitir su uso táctil.

#### Scenario: Instrucción completa durante la lectura
- **WHEN** la cámara QR está abierta en un viewport móvil estrecho o con texto ampliado
- **THEN** la instrucción para encuadrar el QR se muestra completa en una o más líneas y no queda cortada horizontalmente

#### Scenario: Acciones de cámara táctiles
- **WHEN** el visor QR está activo en móvil
- **THEN** muestra los controles de linterna cuando esté disponible, detener cámara y volver al registro Manual como botones de ancho completo
