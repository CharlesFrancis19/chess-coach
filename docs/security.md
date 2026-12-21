# Seguridad

## API key del usuario

- Se guarda en IndexedDB del navegador, tabla `secrets`, clave `coach.key`.
- Viaja en el header `x-coach-key` de cada consulta al coach.
- Nunca se envía en el body ni en la URL.
- La API no la persiste. Fastify la redacta de los logs (`redact` sobre `req.headers`).
- En modo `env` (self-host), la key vive en `.env` y la web no la pide.

### Por qué no se guarda en el servidor

Guardar keys de terceros implica cifrarlas en reposo, administrar una master key, rotarla y asumir el impacto de una brecha. Con la key en el navegador, una brecha en la base no expone secretos de usuarios. La contrapartida es que el usuario debe volver a pegarla si borra el navegador.

## Transporte

- Todo el tráfico va por HTTPS.
- La API no usa cookies ni credenciales: el único dato sensible es el header de la key.
- CORS: si `WEB_ORIGIN` está definido, solo esos orígenes pueden llamar. Sin esa variable, el demo público permite cualquier origen, pero no hay cookies que robar.
- Rate limit global: 30 requests por minuto por IP.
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

- No hay cuentas ni autenticación. Las partidas y reportes son locales.
- No hay cuotas por usuario; el rate limit es por IP.
- Sin dominio verificado no hay verificación de email ni recuperación de contraseña.
- La API no guarda historial: si el navegador se limpia, se pierden partidas y reportes.

Estas limitaciones se resuelven en la fase de auth con Postgres, sesiones y OAuth de GitHub.
