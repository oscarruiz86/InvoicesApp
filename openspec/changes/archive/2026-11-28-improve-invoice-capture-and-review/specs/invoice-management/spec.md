# Spec Delta

## ADDED Requirements

### Requirement: Presentación del conductor asociado

Las representaciones autorizadas de lista y detalle de factura MUST incluir el identificador y el nombre presentable del conductor asociado a la asignación histórica. La UI MUST mostrar el conductor en cada fila o tarjeta, en el detalle y en la edición; en detalle y edición MUST ser de solo lectura y MUST NOT permitir cambiar conductor, asignación o vehículo.

#### Scenario: Conductor visible en el listado
- **WHEN** un usuario autorizado consulta facturas
- **THEN** cada resultado muestra el nombre del conductor asociado sin requerir abrir el detalle

#### Scenario: Conductor visible en detalle y edición
- **WHEN** un usuario autorizado abre el detalle o la edición de una factura
- **THEN** ve el nombre y el identificador del conductor como texto de solo lectura; en la edición se muestra como una etiqueta estática, sin control de entrada ni cambios en la solicitud de actualización

#### Scenario: Nombre histórico no disponible
- **WHEN** la factura es legible pero el nombre presentable del conductor ya no puede resolverse
- **THEN** la interfaz muestra el identificador conservado y un indicador neutro de nombre no disponible sin ocultar la factura

### Requirement: Selección móvil del soporte manual

El registro manual MUST ofrecer en dispositivos móviles acciones distinguibles para tomar una foto con la cámara trasera y para elegir una imagen existente. Ambas entradas MUST aceptar JPEG o PNG, aplicar las mismas validaciones y mostrar la misma previsualización antes de guardar.

#### Scenario: Tomar foto desde el registro manual
- **WHEN** un usuario móvil activa la opción de cámara para el soporte
- **THEN** el dispositivo ofrece capturar una fotografía y la imagen aceptada queda seleccionada en el formulario

#### Scenario: Elegir archivo desde el registro manual
- **WHEN** un usuario móvil activa la opción de archivos para el soporte
- **THEN** puede seleccionar una imagen JPEG o PNG existente sin quedar forzado a abrir la cámara

#### Scenario: Capturar soporte según viewport
- **WHEN** se muestra el formulario manual en un viewport de escritorio
- **THEN** solo se presenta la acción para elegir archivo; en móvil se presentan las acciones para tomar foto y elegir archivo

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

#### Scenario: Orden de acciones de registro manual
- **WHEN** el usuario abre el formulario manual para crear una factura
- **THEN** `Registrar desde QR` aparece antes de `Guardar factura`, que queda como la última acción del formulario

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
