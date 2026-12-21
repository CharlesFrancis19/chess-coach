# Seguridad

## API key del usuario

- Vive solo en memoria, en un contexto de React, mientras la pestaña está abierta.
- No se escribe en IndexedDB, localStorage ni sessionStorage.
- Hay un mapa `provider → key` en memoria: cambiar de proveedor no mezcla keys.
- Al recargar, cerrar la pestaña o cerrar sesión se pierde.
- Viaja en el header `x-coach-key` de cada consulta al coach.
- Nunca se envía en el body ni en la URL.
- La API no la persiste. Fastify la redacta de los logs (`redact` sobre `req.headers`).
- En modo `env` (self-host), la key vive en `.env` y la web no la pide.
- Dexie v4 borra la antigua clave `coach.key` de instalaciones anteriores.

### Por qué no se guarda

Guardar keys de terceros en IndexedDB deja el secreto en reposo y amplía la ventana de exposición ante XSS. En memoria, el riesgo queda acotado a la pestaña abierta y a DevTools. La contrapartida es que el usuario debe volver a pegarla en cada sesión.

## Cuentas y sesiones

- Contraseñas con argon2id (19 MiB, 2 pasadas, 1 hilo). Mínimo 10 caracteres.
- Token de sesión de 32 bytes; en Postgres se guarda solo su SHA-256.
- Cookie `cc_session` httpOnly, SameSite=Lax, Secure cuando la request es HTTPS, 30 días.
- Cookie `cc_csrf` legible por JavaScript; los POST requieren `x-csrf-token`.
- `WEB_ORIGIN` restringe los métodos unsafe a los orígenes permitidos.
- 5 fallos de login bloquean la cuenta 15 minutos.
- Rate limits: 5/min registro, 10/min login, 5/min cambio de contraseña.
- Máximo 20 sesiones por usuario; las más viejas se descartan.
- Cambiar la contraseña revoca las demás sesiones.

## GitHub OAuth

- `state` aleatorio de 32 bytes en cookie httpOnly con path `/api/auth/github`, 10 minutos, un uso.
- Scope mínimo `user:email`; solo se acepta un email verificado por GitHub.
- Si el email ya existe, la cuenta se vincula (GitHub ya verificó la dirección).
- `oauth_accounts` tiene índice único por `(provider, provider_account_id)`.
- Mismo límite de 10 inicios/callbacks por minuto por IP.
- El client secret nunca sale del servidor.

## Autorización

- Cada consulta de partidas, reportes y settings filtra por `user_id`.
- Un usuario no puede leer ni escribir partidas de otro: responde `404`, no `403`, para no filtrar existencia.
- `saveReport` verifica la propiedad de la partida y hace el upsert en la misma transacción; no depende de que la ruta se acuerde de autorizar.
- Los parámetros UUID se validan antes de consultar Postgres: un id inválido responde `404`, no `500`.
- Los tests cubren el aislamiento entre dos cuentas, concurrencia de inserción de partidas, reportes inválidos e ids inválidos.

## Validación de contratos

- `packages/contracts` define esquemas Zod para todo el contrato HTTP (`gameReportSchema`, `coachRequestSchema`, `coachResponseSchema`, `gameInputSchema`, `coachSettingsSchema`, `credentialsSchema`, etc.).
- La API valida cada request con `parseInput` antes de tocar la lógica de negocio; un reporte malformado devuelve `400` y no se guarda.
- La web valida cada respuesta con `parseResponse` y tira `ApiError` si no cumple el contrato; no usa casts `as` sobre datos de red.
- Los errores tienen envelope uniforme `{ error, issues? }`: `HttpError`, `ZodError` y errores de dominio se mapean a `400`; lo inesperado se loguea y responde `500` genérico sin filtrar detalles.
- Los parámetros de configuración se validan una sola vez al arrancar (`loadConfig`); un entorno inválido falla rápido.

## Transporte y red

- Todo el tráfico va por HTTPS.
- La API usa cookies de sesión y CORS con credenciales. En producción la web expone `/api/*` como proxy para que la cookie sea de primer dominio.
- `WEB_ORIGIN` es obligatoria en producción: el server no arranca si falta. Con orígenes configurados, los métodos unsafe exigen que el header `Origin` pertenezca a la lista. Sin orígenes configurados en producción, CORS queda cerrado y se rechaza cualquier request con `Origin` de navegador.
- `TRUST_PROXY` controla en qué proxies se confía para `X-Forwarded-For`/`X-Forwarded-Proto` (`true`, `false` o IPs/CIDR). Por defecto se activa en producción (proxy de la plataforma) y queda apagado en desarrollo/test.
- Rate limit global: 30 requests por minuto por IP; auth tiene límites más estrictos por ruta.
- Body máximo: 512 KB (`413` con envelope uniforme si se excede).
- El servicio no confía en el header `Origin` ausente para bloquear clientes no navegador (curl): la defensa CSRF real es la cookie CSRF + SameSite.

## Proveedores

- Cuatro proveedores, modelo editable.
- Los niveles de razonamiento se traducen a opciones nativas por proveedor (thinking, reasoning effort o elección de modelo).
- Un reintento automático solo si la respuesta cita jugadas inexistentes.
- Nunca se registran prompts completos con datos del usuario en logs de producción.

## Validación de entrada

- Zod valida el body del coach: proveedor, modelo, razonamiento, reporte (versión 1, 1..200 plies), plies (1..5), pregunta (máximo 500) e idioma.
- Las jugadas citadas por el modelo se validan contra el reporte recibido.
- Una cita inválida se reporta al cliente; no se descarta en silencio.

## Motor y assets

- Stockfish corre en un Web Worker, single-threaded. No requiere `SharedArrayBuffer` ni aislamiento de origen cruzado.
- Los binarios están versionados y verificados en CI.
- Licencia GPL-3.0 con `SOURCE.txt` y aviso incluido.

## Limitaciones actuales

- El rate limit de `@fastify/rate-limit` usa un almacén en memoria. En Vercel serverless cada instancia tiene su propio contador, así que no es un límite global estricto por IP. El bloqueo de cuenta por 5 intentos fallidos sí vive en Postgres y es global; los límites por ruta siguen activos por instancia. Si el proyecto crece, corresponde un store compartido (Postgres/Redis).
- Sin dominio verificado no hay verificación de email ni recuperación de contraseña. Si se pierde la contraseña y no hay GitHub vinculado, la cuenta no se recupera.
- GitHub OAuth requiere crear la OAuth App y configurar las variables de entorno.
- No hay cuotas por usuario; el rate limit es por IP.
- La API guarda las partidas de usuarios con sesión, incluidas las importadas; las anónimas viven solo en IndexedDB.
- El chat del coach no se guarda: cada turno envía el reporte y los últimos mensajes, y el servidor los descarta.
- Los reportes locales de IndexedDB no se borran al cerrar sesión; cada partida y reporte queda asociado a su `gameId` UUID y el historial se filtra por `ownerId`.
- La CSP de la web permite `unsafe-inline` en estilos porque el tablero usa atributos `style`; los scripts quedan restringidos a `self` y `wasm-unsafe-eval`.
