# Spec Delta

## MODIFIED Requirements

### Requirement: Parsing estricto y completo

El parser MUST exigir NumFac, FecFac, HorFac, NitFac, DocAdq, ValFac, ValIva, ValOtroIm y ValTolFac con valores válidos. MUST aceptar registros delimitados por línea en formatos `clave: valor` y `clave=valor`, además de registros compactos separados por punto y coma. Para compatibilidad con emisores, MUST normalizar `ValTotalFac` a `ValTolFac`. CUFE y QRCode serán opcionales y validados cuando aparezcan. MUST rechazar campos obligatorios ausentes, claves duplicadas, valores ambiguos, formato incompatible y contenido que solo contenga una URL.

#### Scenario: Campo requerido ausente
- **WHEN** falta algún campo comercial obligatorio o está vacío
- **THEN** informa los nombres de campos faltantes, impide registrar y permite otra lectura sin habilitar entrada manual

#### Scenario: URL como único contenido
- **WHEN** se decodifica una URL sin el contenido estructurado requerido
- **THEN** informa formato no soportado y no navega ni consulta esa dirección

#### Scenario: QR compacto de emisor
- **WHEN** se recibe una cadena con pares `clave=valor` separados por punto y coma que incluye `ValTotalFac`
- **THEN** interpreta cada campo, normaliza el total a `ValTolFac` y valida todos los valores sin perder CUFE ni URL
