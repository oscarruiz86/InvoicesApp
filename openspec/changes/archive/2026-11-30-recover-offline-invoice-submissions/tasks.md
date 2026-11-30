# Tasks

## 1. Recuperación segura en backend

- [x] 1.1 Extender el detalle propio de un envío con `reviewFields` permitidos e `imageAvailable`, sin QR ni candidatos, y verificar propietario, tercero, DTO y `Cache-Control: no-store` con `npm --prefix backend run test -- tests/unit/offline-invoice-submissions.test.ts tests/unit/offline-submissions-presentation.test.ts`.
- [x] 1.2 Autorizar la lectura de imagen temporal para el DRIVER propietario o el THIRD_PARTY_ADMIN vigente, denegar sujeto/tercero ajenos y estados sin imagen, y verificarlo con pruebas unitarias de aplicación y presentación de invoice-sync.
- [x] 1.3 Actualizar OpenAPI para el detalle recuperable y la autorización de imagen, y verificar contrato/rutas con `npm --prefix backend run openapi:check`.

## 2. Componentes compartidos de captura

- [x] 2.1 Extraer componentes controlados para asignación, campos manuales, importes, adjuntos y resumen QR, sin acceso directo a API o IndexedDB, y verificar sus estados y callbacks con pruebas unitarias focalizadas.
- [x] 2.2 Reutilizar la captura QR en su diálogo dedicado conservando cámara, linterna, lectura de imagen, vista previa y adjunto opcional; cubrir cancelación, regreso al formulario y resultados tardíos con `npm --prefix frontend run test -- tests/unit/invoices-page.test.tsx`.

## 3. Superficie única de alta ordinaria

- [x] 3.1 Conservar el formulario inline Manual y el diálogo QR separado existentes; mantener la edición sin selector de origen y verificar formulario, regreso QR y acciones con `npm --prefix frontend run test -- tests/unit/invoices-page.test.tsx`.
- [x] 3.2 Verificar en pruebas responsive que el formulario inline y QR separado se mantienen utilizables a 360 y 1280 px, que volver de QR conserva el borrador, que la cámara móvil ofrece linterna cuando está disponible y que `Seleccionar archivo` solo se presenta en móvil.

## 4. Captura offline, recuperación y cola legible

- [x] 4.1 Conservar un formulario offline Manual único y abrir el flujo QR desde `Registrar desde QR` en un diálogo separado; reutilizar campos y resumen compartidos, abrir cámara a pantalla completa en móvil con control de linterna, mantener borrador Manual e imagen independientes y presentar selección de archivo solo en móvil; cubrir guardado Manual/QR, corrección, lector y pendientes con las pruebas unitarias y E2E focalizadas.
- [x] 4.2 Extender `InvoiceApi` y su validación HTTP para `reviewFields`, `imageAvailable` e imagen propia, tolerando respuestas anteriores, y verificar aislamiento/forma con `npm --prefix frontend run test -- tests/unit/http-invoices.test.ts`.
- [x] 4.3 Limitar la minimización a resultados terminales, conservar conflictos nuevos e hidratar payloads históricos con campos recuperados sin reenvío automático; verificar Manual, QR, fallo remoto y resolución con `npm --prefix frontend run test -- tests/unit/offline-invoice-sync.test.ts`.
- [x] 4.4 Centralizar la etiqueta de registros offline desde el resumen interpretado, aceptar campos recuperados como fallback QR y probar números válidos/no interpretables en `tests/unit/invoices-page.test.tsx` y `tests/unit/offline-invoice-capture-page.test.tsx`.
- [x] 4.5 Reutilizar el visor accesible para imágenes locales o remotas bajo demanda; probar detalle histórico, carga, reintento, ausencia, denegación y revocación de URL con `npm --prefix frontend run test -- tests/unit/invoices-page.test.tsx tests/unit/offline-invoice-capture-page.test.tsx`.
- [x] 4.6 Actualizar shell offline para verificar persistencia, reapertura, número, detalle nuevo/histórico e imagen, y ejecutar `npm --prefix frontend run test:e2e:offline-shell` en el entorno preparado.

## 5. Verificación integral

- [x] 5.1 Ejecutar typecheck, lint y suites focalizadas modificadas en backend y frontend, corrigiendo regresiones hasta que todos los comandos finalicen correctamente.
- [x] 5.2 Ejecutar `npm --prefix backend run openapi:check` y `openspec validate recover-offline-invoice-submissions --type change --strict`, confirmando contrato, rutas y los tres deltas.
- [ ] 5.3 Compactar los avisos offline, pasar la confirmación de guardado a una notificación temporal, ocupar el ancho disponible con los botones de adjunto, alinear las opciones de imagen y evitar el recorte de la instrucción QR móvil; confirmar que la revisión QR mantiene los campos leídos y la asignación compartida con pruebas unitarias, E2E responsive y typecheck.

## Workflow follow-up

- Archivar la propuesta después de implementar, revisar y sincronizar su delta con la especificación principal.
