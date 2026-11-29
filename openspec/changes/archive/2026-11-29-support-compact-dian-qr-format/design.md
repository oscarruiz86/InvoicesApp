# Design

## Context

See `proposal.md` - Why. `shared/invoice-qr.ts` parsea los registros tanto en navegador como en backend y durante la sincronización offline. La especificación DIAN publica campos en líneas `clave: valor`; el parser ya conserva también compatibilidad con `clave=valor` por línea.

## Goals / Non-Goals

**Goals:**
- Aceptar el formato compacto separado por punto y coma y el alias de total `ValTotalFac` sin debilitar las validaciones.
- Mantener el mismo parser compartido para captura online, offline y backend.

**Non-Goals:**
- Aceptar campos desconocidos, omitir validaciones o navegar a la URL del QR.
- Cambiar el contenido QR persistido, el hash, la versión de parser o el contrato de factura.

## Decisions

1. Separar registros compactos solo cuando el punto y coma precede a una clave admitida y a `=` o `:`. Así se evitan cortes arbitrarios dentro de valores y se conservan las reglas existentes de claves desconocidas.
2. Normalizar `ValTotalFac` a `ValTolFac` antes de revisar campos duplicados. Si aparecen ambos nombres en el mismo QR, se rechaza por duplicidad para evitar elegir un total ambiguo.
3. Conservar los alias existentes y el contenido original para el hash; la normalización afecta la extracción de campos, no el texto almacenado ni la navegación.

Alternativa descartada: reemplazar el punto y coma globalmente por saltos de línea. Podría alterar valores y URLs que contengan ese carácter sin distinguir delimitadores de contenido.

## Risks / Trade-offs

- [Un emisor puede usar otro alias] → Se rechaza de forma explícita hasta documentar y probar ese alias, en vez de inferir su significado.
- [El separador puede aparecer en una URL] → Solo se divide cuando lo sigue una clave conocida con separador válido; la URL continúa tratándose como texto sin navegación.

## Migration Plan

No hay migración de datos ni cambio de contrato: el nuevo parser procesa registros nuevos y reintentos offline con el mismo texto QR. El rollback consiste en revertir el parser compartido y conservar los registros que se puedan volver a procesar con una versión futura.
