# Proposal

## Why

Las ejecuciones de cambios OpenSpec pueden ampliar el alcance solicitado, repetir exploraciones y activar especialistas innecesarios, lo que aumenta reprocesos y consumo de tokens. Se necesita un piloto verificable que limite cada ejecución a sus requisitos, seleccione contexto, agentes y pruebas de forma proporcional, y produzca evidencia suficiente para medir su efectividad antes de adoptarlo como flujo general.

## What Changes

- Introducir un contrato de ejecución derivado del cambio OpenSpec que identifique requisitos, áreas, riesgo, rutas esperadas, límites de alcance y validaciones.
- Seleccionar agentes especializados únicamente cuando reglas deterministas indiquen que arquitectura, datos, UX, QA o seguridad están afectados.
- Mantener un único escritor de código durante la ejecución normal y limitar a dos los subagentes concurrentes por defecto.
- Exigir trazabilidad entre requisitos, tareas, archivos modificados y evidencia de validación antes de completar un cambio.
- Registrar los problemas descubiertos fuera del alcance sin corregirlos ni ampliar implícitamente la implementación.
- Seleccionar primero comandos y harnesses existentes mediante reglas deterministas, dejando a QA la interpretación de riesgos, vacíos y resultados.
- Medir tokens, coordinación, lecturas, llamadas a herramientas, retrabajos, desviaciones, tiempo y calidad durante un piloto retrospectivo y tres cambios comparables.
- Mantener el flujo compatible con las skills OpenSpec actuales y con el proceso de ramas y aprobación existente.

## Capabilities

### New Capabilities

- `openspec-execution-governance`: gobierna el alcance, análisis de impacto, selección condicional de especialistas y validaciones, trazabilidad, tratamiento de hallazgos y medición de ejecuciones OpenSpec.

### Modified Capabilities

Ninguna.

## Impact

- Instrucciones duraderas del repositorio para alcance y validación.
- Configuración de agentes especializados del proyecto y una skill compartida de entrega OpenSpec.
- Utilidades locales para analizar impacto, seleccionar verificaciones y emitir un manifiesto de ejecución compacto.
- Registro declarativo de dominios, rutas y comandos ya disponibles en backend, frontend y scripts de integración.
- Pruebas del enrutamiento, manifiesto, control de rutas y selección de validaciones.
- Ensayos retrospectivos de solo análisis sobre `support-compact-dian-qr-format` y `recover-offline-invoice-submissions`, sin reimplementar ni modificar esos cambios archivados.
- Sin cambios funcionales en la aplicación, contratos REST, persistencia, dependencias de producción ni despliegues.
