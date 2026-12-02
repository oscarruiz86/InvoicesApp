# Spec Delta

## ADDED Requirements

### Requirement: Comparación prospectiva emparejada de consumo
El flujo MUST calcular reducción de tokens solo cuando existe un par prospectivo elegible con una ejecución de control y otra del piloto, ambas con contadores totales observados y criterios de comparabilidad registrados. Los pares no elegibles MUST conservar su motivo y dejar la reducción como `unavailable`.

#### Scenario: Par prospectivo elegible
- **WHEN** dos cambios distintos comparten dominio principal, nivel de riesgo, perfil de modelo y cobertura de validaciones, tienen cada uno entre 4 y 8 tareas y menos de 20 rutas modificadas, y sus reportes declaran cohortes de control y piloto con sesiones dedicadas
- **THEN** el comparador calcula la reducción del par como porcentaje de tokens de control menos tokens de piloto respecto a tokens de control
- **AND** conserva las fuentes de contadores y los identificadores de sesión sin copiar contenido de conversación

#### Scenario: Contador o sesión no elegible
- **WHEN** falta un contador total observado, se declara una sesión compartida o desconocida, hay identificadores de sesión contradictorios o no se cumplen los criterios del par
- **THEN** el resultado marca la reducción como `unavailable` con el motivo
- **AND** no usa ese par para calcular la mediana

#### Scenario: Mediana sin tres pares válidos
- **WHEN** hay menos de tres pares prospectivos elegibles con una reducción calculada
- **THEN** el resultado de reducción agregada queda `unavailable` e informa cuántos pares válidos existen
- **AND** no infiere valores de comparadores históricos, tamaños de archivos, prompts ni límites de cuenta

#### Scenario: Mediana con tres pares válidos
- **WHEN** hay al menos tres pares prospectivos elegibles con reducción calculada
- **THEN** el informe calcula la mediana de las reducciones por par y la contrasta con el objetivo experimental del 25 por ciento
- **AND** informa aparte calidad, cobertura, duración, desviaciones y aprobación en primer intento
- **AND** no convierte el objetivo en un gate contractual
