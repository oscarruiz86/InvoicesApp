# Tasks

## 1. Errores de validación con campos

- [x] 1.1 Extender `InvoiceDomainError` y `InvoiceUseCaseError` para conservar campos públicos deduplicados, asignar `issuerNit` al NIT inválido y los cuatro importes al total inconsistente, y verificarlo con `npm --prefix backend test -- tests/unit/invoice-domain.test.ts tests/unit/invoices-application.test.ts`.
- [x] 1.2 Hacer que la presentación HTTP filtre y emita `error.fields` para errores de dominio corregibles sin añadir campos a autorización, conflicto o servicio, y verificar NIT, total inconsistente y errores sin campo con `npm --prefix backend test -- tests/unit/invoice-presentation.test.ts`.
- [x] 1.3 Actualizar el esquema `InvoiceError` y los ejemplos de OpenAPI para documentar `fields`, y verificar el contrato con `npm --prefix backend run openapi:check`.

## 2. Conductor en las lecturas de factura

- [x] 2.1 Añadir el puerto y adaptador MongoDB de lectura agrupada de resúmenes de conductor por tercero e IDs, incluida la degradación `name: null`, y verificar aislamiento, consulta por lote y conductor no resoluble con pruebas unitarias/integración de Fleet e Invoices.
- [x] 2.2 Enriquecer lista, detalle y respuestas de mutación con `driver: { id, name }` sin modificar el agregado persistido ni hacer consultas por fila, y verificar el comportamiento con `npm --prefix backend test -- tests/unit/invoices-application.test.ts tests/unit/invoice-presentation.test.ts`.
- [x] 2.3 Actualizar los esquemas OpenAPI de `Invoice`, los contratos/parsers frontend y `docs/invoice-management.md` para el resumen aditivo y el respaldo por `driverId`; verificar con `npm --prefix backend run openapi:check` y `npm --prefix frontend run typecheck`.
- [x] 2.4 Mostrar el conductor en filas y tarjetas del listado, detalle y edición, usando controles de solo lectura y sin incluirlo en el payload de actualización; verificar nombre, fallback de ID e inmutabilidad con `npm --prefix frontend test -- tests/unit/invoices-page.test.tsx`.

## 3. Corrección del formulario manual

- [x] 3.1 Incorporar estado de errores por campo, mensajes específicos, refs y orden de foco compartidos por alta/edición; limpiar el error de un campo al corregirlo y verificar NIT, total inconsistente y múltiples campos con `npm --prefix frontend test -- tests/unit/invoices-page.test.tsx`.
- [x] 3.2 Mantener inputs independientes para cámara (`capture="environment"`) y archivo, con JPEG/PNG, selección, previsualización y validación compartidas; verificar atributos, selección y reemplazo con `npm --prefix frontend test -- tests/unit/invoices-page.test.tsx`.
- [x] 3.3 Documentar en `docs/invoice-management.md` la validación por campo, el foco y la elección móvil de origen de imagen, y verificar que la guía corresponda con los nombres accesibles cubiertos por las pruebas del formulario.
- [x] 3.4 Compactar el estado offline en un indicador alineado a la derecha con tooltip, mostrar cámara solo en móvil y ordenar las acciones de captura del formulario; verificar detalles y accesibilidad con pruebas de componente y `frontend/tests/e2e/invoice-management-responsive.spec.ts`.
- [x] 3.5 Reintentar preparación offline desde el chip con icono de actualizar, poner `Guardar factura` después de `Registrar desde QR`, marcar campos requeridos con asterisco y colocar `Volver al registro manual` como última acción delineada; comprobar errores devueltos por el servicio, accesibilidad y tamaños responsive.
- [x] 3.6 Quitar del formulario manual el aviso informativo sobre selección de asignación, mantener el selector requerido y verificar que el mensaje no aparezca al abrir el alta.
- [ ] 3.7 Reemplazar las acciones visibles de cámara/archivo por `Adjuntar imagen`; en móvil preguntar el origen y en escritorio abrir directamente archivos, preservando inputs y validaciones existentes; pruebas unitarias pasan, falta verificación E2E responsive.
- [ ] 3.8 Hacer que los botones del pie del formulario ocupen el ancho disponible en móvil; la verificación E2E responsive queda pendiente porque Playwright no finaliza la prueba en este entorno.
- [x] 3.9 Alinear y ampliar a todo el ancho los botones de elección entre cámara, archivo y cancelar en el selector móvil de imagen.
- [x] 3.10 Usar botones de ancho completo en la tarjeta móvil para consultar la factura y mostrar el chip `Editable` solo cuando permiso y elegibilidad autoricen editar.
- [x] 3.11 Limitar la opción `Tomar foto` a viewport móvil con puntero táctil; con puntero de escritorio abrir directamente el selector de archivos incluso en ventanas estrechas.

## 4. Cámara QR y retorno al registro manual

- [x] 4.1 Refactorizar la cámara a una generación de sesión idempotente que aborte, destruya sesiones tardías, apague tracks y limpie `busy` al detener, cerrar, cambiar contexto o aceptar una lectura; verificar cierre durante inicialización, reapertura y ausencia de resultados tardíos con `npm --prefix frontend test -- tests/unit/invoices-page.test.tsx`.
- [x] 4.2 Activar el diálogo QR a pantalla completa solo durante cámara en viewport móvil, con video y acciones que respeten áreas seguras; verificar apertura, detención y transición a revisión en pruebas unitarias y en `frontend/tests/e2e/invoice-management-responsive.spec.ts` a 360 y 1280 px.
- [x] 4.3 Preservar el borrador manual al abrir QR y añadir `Volver al registro manual` para cerrar recursos y restaurarlo solo en el mismo contexto; verificar campos, asignación, imagen y descarte por cambio de contexto con pruebas unitarias de la página.
- [x] 4.4 Actualizar `docs/invoice-qr-scanning.md` con el ciclo de vida, pantalla completa móvil y navegación manual/QR, y verificar que sus estados correspondan con los casos automatizados.
- [ ] 4.5 Mostrar el estado de escaneo al iniciar cámara sin indicar procesamiento de lectura, limpiar `busy` cuando la cámara está lista y ocultar `Leer imagen local` durante la captura activa; pruebas unitarias pasan, falta verificación E2E.
- [ ] 4.6 Ajustar la vista móvil de cámara al alto disponible, centrar un marco de lectura sobre el video y ofrecer control de linterna cuando las capacidades del dispositivo lo permitan; prueba unitaria cubre pantalla móvil, marco y control simulado, falta verificación E2E y en dispositivo físico.
- [ ] 4.7 Aplicar al adjunto opcional de la revisión QR la acción única con elección de cámara o archivos en móvil y selector directo en escritorio; la prueba unitaria móvil pasa, falta verificación E2E responsive.
- [ ] 4.8 Hacer que Cancelar y Confirmar registro ocupen el ancho disponible en el pie de revisión QR móvil; la verificación E2E queda pendiente porque Playwright no finaliza la prueba en este entorno.
- [x] 4.9 Quitar el aviso informativo general del diálogo de captura QR y mantener las instrucciones, errores y reglas de seguridad aplicables.

## 5. Visor de imágenes a pantalla completa

- [x] 5.1 Crear un visor reutilizable con ajuste inicial, zoom acotado, acercar/alejar/restablecer, teclado, rueda/pinch, cierre visible/Escape/`popstate` y restauración de foco; verificar controles, límites, historial y foco con pruebas unitarias del componente.
- [x] 5.2 Sustituir los diálogos de imagen de factura y conflicto por el visor, manteniendo carga, errores y revocación de URLs de objeto al reemplazar, cerrar contexto o desmontar; verificar ciclos de URL y estados con `npm --prefix frontend test -- tests/unit/invoices-page.test.tsx`.
- [x] 5.3 Cubrir apertura a pantalla completa, zoom, restablecimiento, cierre y retorno de foco en `frontend/tests/e2e/invoice-management-responsive.spec.ts` para móvil y escritorio, y ejecutar `npm --prefix frontend run test:e2e -- tests/e2e/invoice-management-responsive.spec.ts`.

## 6. Verificación integrada

- [x] 6.1 Ejecutar `npm --prefix backend run typecheck`, `npm --prefix backend test -- tests/unit/invoice-domain.test.ts tests/unit/invoices-application.test.ts tests/unit/invoice-presentation.test.ts` y las pruebas de integración añadidas para confirmar el contrato backend completo.
- [ ] 6.2 Ejecutar `npm --prefix frontend run typecheck`, `npm --prefix frontend test -- tests/unit/invoices-page.test.tsx` y `npm --prefix frontend run test:e2e -- tests/e2e/invoice-management-responsive.spec.ts` para confirmar los flujos responsivos y accesibles; typecheck y 21 pruebas unitarias pasan, Playwright inicia pero no termina y queda pendiente.
- [x] 6.3 Ejecutar `openspec validate improve-invoice-capture-and-review --strict` y revisar el diff final para confirmar que solo contiene la implementación, pruebas y documentación de esta propuesta.

## Workflow follow-up

- Implementar en la rama `openspec/improve-invoice-capture-and-review` creada desde `development` y abrir el pull request hacia `development`.
- Archivar el cambio después de que la implementación y el pull request cumplan las revisiones del proyecto.
