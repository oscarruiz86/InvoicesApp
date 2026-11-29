# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Acciones de tarjeta móvil de factura

Las tarjetas móviles de factura MUST ofrecer la consulta en un botón de ancho completo y MUST identificar las facturas editables mediante un distintivo visible.

#### Scenario: Consultar factura desde tarjeta móvil
- **WHEN** una factura aparece en una tarjeta para viewport móvil
- **THEN** el botón `Consultar factura` ocupa el ancho interior disponible de la tarjeta

#### Scenario: Distintivo de edición en tarjeta móvil
- **WHEN** una factura disponible para edición se presenta en una tarjeta móvil
- **THEN** la tarjeta muestra un distintivo `Editable` junto al número para facilitar su identificación
- **AND** no muestra el distintivo si faltan permiso o elegibilidad para editar

### Requirement: Formulario manual sin aviso de asignación

El formulario de alta manual MUST presentar la asignación como campo requerido y MUST NOT mostrar un aviso informativo separado sobre su selección.

#### Scenario: Abrir alta manual sin asignación seleccionada
- **WHEN** se abre el formulario para registrar una factura manual
- **THEN** el selector requerido de asignación aparece sin el aviso informativo que explica las reglas de asignación

