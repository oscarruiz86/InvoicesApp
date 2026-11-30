# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Ancho de los controles de adjunto

Los botones `Adjuntar imagen` y `Adjuntar imagen aparte` MUST ocupar todo el ancho disponible del formulario. Las opciones de origen de imagen en móvil MUST compartir el mismo ancho y alinearse verticalmente.

#### Scenario: Botón de adjunto en captura manual
- **WHEN** el usuario abre el formulario manual en móvil o escritorio
- **THEN** el botón para adjuntar imagen ocupa el ancho disponible del formulario
