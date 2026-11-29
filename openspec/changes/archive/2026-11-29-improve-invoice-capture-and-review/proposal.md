# Proposal

## Why

El flujo actual de facturas oculta información relevante del conductor y ofrece una experiencia incompleta en móviles: la cámara puede quedar procesando al cerrarse, el lector QR no facilita volver al registro manual, los errores de negocio no siempre identifican los campos afectados y las imágenes no pueden revisarse a pantalla completa con zoom. Esto dificulta corregir registros y verificar sus soportes desde el dispositivo usado en campo.

## What Changes

- Incluir la información del conductor en el listado, detalle y formulario de edición de facturas; en detalle y edición será informativa y de solo lectura.
- Incorporar una acción explícita para regresar del flujo QR al registro manual sin perder el contexto necesario para continuar la captura.
- Garantizar que cerrar, cancelar o abandonar la cámara detenga el escáner, sus pistas y cualquier lectura pendiente, sin dejar la interfaz en un ciclo de procesamiento.
- Presentar la captura por cámara a pantalla completa en dispositivos móviles y devolver al usuario al flujo anterior al detenerla.
- Permitir que el selector de imagen del registro manual móvil ofrezca tanto cámara como archivos compatibles.
- Alinear a todo el ancho disponible las acciones de selección de imagen y consulta de factura en tarjetas móviles, identificar las facturas editables y limitar `Tomar foto` a dispositivos móviles con puntero táctil.
- Quitar el aviso informativo del diálogo QR y conservar los controles operativos y los errores que sí requieren atención.
- Devolver errores de validación con campos identificables —incluidos NIT inválido y total inconsistente— y hacer que el formulario resalte los campos afectados, muestre ayuda específica y enfoque el primer error.
- Abrir las imágenes de factura en un visor de pantalla completa con controles de zoom, restablecimiento y cierre accesibles.
- Añadir cobertura unitaria y responsiva para escritorio y móvil sobre estos comportamientos.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `invoice-management`: ampliar la presentación de conductor, la carga móvil de soportes, la validación por campo y el visor accesible de imágenes.
- `invoice-qr-scanning`: mejorar la navegación entre captura QR y manual, el ciclo de vida del escáner y la experiencia de cámara a pantalla completa en móviles, sin el aviso informativo señalado.

## Impact

- Frontend de facturas: `invoices-page.tsx`, `invoice-qr-capture.tsx`, el adaptador del escáner QR, contratos HTTP y pruebas unitarias/E2E responsivas.
- Backend de facturas: representación de lista/detalle y normalización de errores de validación para exponer campos estables sin filtrar datos internos.
- Contrato de API: las respuestas de factura incorporarán información presentable del conductor y los errores `INVALID_REQUEST` incluirán `fields` para validaciones estructurales y de dominio aplicables.
- No cambia la asignación propietaria de una factura, las reglas de autorización, los límites de imagen ni la inmutabilidad de conductor, vehículo y asignación.
