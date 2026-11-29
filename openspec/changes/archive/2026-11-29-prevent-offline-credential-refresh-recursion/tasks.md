# Tasks

## 1. Renovación de sesión segura

- [x] 1.1 Reordenar `getAccessToken()` para registrar la promesa compartida antes de publicar `refreshing`; agregar prueba de reentrada sincrónica y verificar que varias llamadas comparten una sola renovación sin `RangeError`.
- [x] 1.2 Clasificar rechazo definitivo, 401 protegido y fallos de red/timeout según el adaptador Keycloak instalado; agregar pruebas que confirmen logout solo en casos definitivos y estado reintentable en fallos transitorios.
- [x] 1.3 Verificar descarte de resultados de renovación tras logout con prueba que resuelva la promesa luego de cerrar sesión.

## 2. Ciclo de vida de preparación offline

- [x] 2.1 Reemplazar disparadores por emisión de stores por comparación de clave semántica de sujeto, tercero, generación de contexto y asignaciones; probar que renovación de token y emisiones periódicas no reinician el trabajo.
- [x] 2.2 Deduplicar llamadas simultáneas de preparación por clave y cancelar/invalidar generaciones anteriores; probar cambio de tercero y respuesta tardía.
- [x] 2.3 Verificar credencial persistida (firma, sujeto, tercero, expiración y asignaciones) y reutilizarla si coincide; probar que no se hace POST cuando sigue vigente y que se emite una sola credencial cuando cambian asignaciones.
- [x] 2.4 Incorporar reintento temporal explícito con backoff limitado, cancelación al cambiar contexto/logout y causa observable; probar fallo, recuperación de red y ausencia de ciclo automático de emisiones.

## 3. Integración y observabilidad

- [x] 3.1 Ejecutar las pruebas unitarias relevantes de autenticación y preparación offline; verificar regresiones de sesión, cambio de contexto, reutilización y reintento.
- [x] 3.2 Validar en navegador con Network y consola que una sesión estable no repite `offline-credential`, `assignments` y `permissions` en ciclo y que los errores de transporte no presentan “Sesión expirada”; registrar el resultado para revisión en `development`.
- [x] 3.3 En entorno integrado simular una caída de Mongo y confirmar que el endpoint responde 503 temporal sin devolver credencial ni mostrar un error de configuración.

## 4. Idempotencia compartida de emisión

- [x] 4.1 Implementar repositorio Mongo para credenciales idempotentes con huella contextual canonizada, unicidad compartida y expiración TTL; verificar definición de índices y rutas de carrera en pruebas unitarias.
- [x] 4.2 Integrar el repositorio con el emisor después de validar autorización y asignaciones; probar que solicitudes simultáneas o con asignaciones reordenadas reciben el mismo JWT y vencimiento, y que un cambio de contexto/política genera otra clave.
- [x] 4.3 Ejecutar contra MongoDB real la carrera entre repositorios/procesos, reemplazo tras expiración y fallo de almacenamiento; verificar índices TTL/únicos y que el endpoint responde temporalmente sin emitir una credencial cuando la base no está disponible.
