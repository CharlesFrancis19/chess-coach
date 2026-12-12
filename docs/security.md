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
- Los tests cubren el aislamiento entre dos cuentas.

## Transporte

- Todo el tráfico va por HTTPS.
- La API usa cookies de sesión y CORS con credenciales. En producción la web expone `/api/*` como proxy para que la cookie sea de primer dominio.
- CORS: si `WEB_ORIGIN` está definido, solo esos orígenes pueden llamar y se validan en métodos unsafe.
- Rate limit global: 30 requests por minuto por IP; auth tiene límites más estrictos por ruta.
- Body máximo: 512 KB.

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

- Sin dominio verificado no hay verificación de email ni recuperación de contraseña. Si se pierde la contraseña y no hay GitHub vinculado, la cuenta no se recupera.
- Sin dominio verificado no hay recuperación de contraseña por email.
- GitHub OAuth requiere crear la OAuth App y configurar las variables de entorno.
- No hay cuotas por usuario; el rate limit es por IP.
- La API guarda las partidas de usuarios con sesión, incluidas las importadas; las anónimas viven solo en IndexedDB.
- El chat del coach no se guarda: cada turno envía el reporte y los últimos mensajes, y el servidor los descarta.
- La CSP de la web permite `unsafe-inline` en estilos porque el tablero usa atributos `style`; los scripts quedan restringidos a `self` y `wasm-unsafe-eval`.
