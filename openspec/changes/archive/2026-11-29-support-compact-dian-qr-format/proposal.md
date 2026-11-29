# Proposal

## Why

Algunas facturas DIAN entregan el contenido QR en una sola cadena con pares separados por punto y coma y nombran el total `ValTotalFac`. El parser actual solo separa por línea y exige `ValTolFac`, por lo que rechaza una lectura completa como incompleta.

## What Changes

- Mantener los formatos existentes `clave: valor` y `clave=valor` por línea.
- Admitir registros compactos separados por punto y coma y normalizar el alias `ValTotalFac` a `ValTolFac`.
- Conservar la validación estricta de campos, importes, duplicados, CUFE y URL, sin abrir la URL.
- Documentar y probar la variante de emisor compartida.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `invoice-qr-scanning`: ampliar los formatos de entrada compatibles del parser.

## Impact

- Parser compartido en `shared/invoice-qr.ts`, usado por frontend, backend y sincronización offline.
- Pruebas de parser en `backend/tests/unit/invoice-qr-parser.test.ts`.
- Guía `docs/invoice-qr-scanning.md` y especificación principal `openspec/specs/invoice-qr-scanning/spec.md`.
