# Proposal

## Why

La Fase 1 ya registra contadores de sesión cuando se proporcionan archivos JSONL explícitos, pero no define una línea base comparable ni permite concluir si el flujo eficiente reduce tokens. El último piloto prospectivo sirve para evaluar alcance y calidad, pero sus tokens no están disponibles; hace falta un protocolo que distinga pares medibles de ejecuciones incompletas sin inventar resultados.

## What Changes

- Definir comparaciones prospectivas emparejadas entre ejecuciones OpenSpec habituales y ejecuciones con `openspec-efficient-delivery`, en cambios distintos pero comparables.
- Registrar identificador de par, cohorte, criterios de comparabilidad y declaración de que las sesiones JSONL suministradas son dedicadas a esa ejecución.
- Añadir una utilidad que valide la elegibilidad de cada par, calcule la reducción solo con contadores observados y calcule la mediana únicamente con al menos tres pares válidos.
- Marcar la comparación como `unavailable` cuando falte un contador, se use una sesión compartida o no se cumplan los criterios de comparabilidad; no inferir datos desde historiales, cantidad de archivos, tamaño de prompts o límites de cuenta.
- Documentar el protocolo y sus resultados de calidad, cobertura, alcance, duración y aprobación junto con el consumo observado.
- Mantener el 25 % como objetivo experimental sin convertirlo en gate contractual ni activar el piloto implícitamente.

## Capabilities

### New Capabilities

### Modified Capabilities

- `openspec-execution-governance`: incorporar criterios verificables para emparejar ejecuciones y reportar reducciones de tokens solo con datos prospectivos elegibles.

## Impact

- Afecta `scripts/openspec-execution/` para metadatos de comparación, validación y análisis de pares; sus pruebas; y `docs/openspec-efficient-delivery.md` para el procedimiento operativo.
- No modifica las aplicaciones, APIs ni persistencia del producto. No cambia el colector para descubrir sesiones automáticamente ni archiva o reescribe pilotos anteriores.
- Los tres comparadores históricos y `complete-parameter-history` quedan excluidos del cálculo de reducción de tokens por falta de fuentes contemporáneas confiables. Los resultados del último piloto pueden conservarse como referencia de alcance y calidad.
- La línea base propuesta es un par de cambios reales distintos y comparables: uno ejecutado con el flujo habitual y otro con el piloto. Para atribuir reducción, ambos deben usar sesiones dedicadas, fuente de contador válida y criterios equivalentes de tamaño, riesgo, validaciones y modelo disponible.
- Esta propuesta cubre el soporte y el protocolo; no ejecuta los pares reales. Su selección y ejecución requerirán cambios pequeños aprobados por separado.
