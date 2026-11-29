## 1. Parser compatible con emisores

- [x] 1.1 Aceptar pares separados por punto y coma y normalizar `ValTotalFac`, rechazando alias duplicados; verificar con la prueba de regresión del parser.
- [x] 1.2 Agregar pruebas con el QR reportado y conservar los formatos `clave: valor` y `clave=valor`; verificar `npm --prefix backend test -- tests/unit/invoice-qr-parser.test.ts` (8 pruebas pasan).
- [x] 1.3 Actualizar `docs/invoice-qr-scanning.md` y sincronizar la especificación `invoice-qr-scanning`; verificar el delta contra la spec principal.
- [x] 1.4 Ejecutar `npm --prefix backend run typecheck`, `npm --prefix frontend run typecheck`, `openspec validate --specs` y `git diff --check`.
