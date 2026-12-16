# Deploy

## Docker

```bash
cp .env.example .env
docker compose up --build
```

| Servicio | Puerto | Imagen                                    |
| -------- | ------ | ----------------------------------------- |
| `web`    | 8080   | `nginx:1.27-alpine` con el build de Vite  |
| `api`    | 3001   | `node:22-alpine` con `pnpm deploy --prod` |

- La web sirve `/engine/*` con caché inmutable y MIME `application/wasm`.
- La API espera un healthcheck en `/api/health` antes de levantar la web.
- `WEB_ORIGIN` en `docker-compose.yml` habilita CORS para `http://localhost:8080` y `http://localhost:5173`.
- La API espera a `db` y aplica migraciones al arrancar (`node dist/db/migrate.js`).
- `DATABASE_URL` usa el host `db` dentro de la red de Compose.
- La imagen de la API compila `chess-core`, `contracts` y la API antes de `pnpm deploy --prod`.
- `NODE_ENV=production` en la imagen: `TRUST_PROXY` queda activo por defecto para el proxy de nginx; si la API se expone directo, definir `TRUST_PROXY=false`.

### Variables

`.env` en la raíz (ignorado por git):

```bash
COACH_PROVIDER=deepseek
COACH_MODEL=deepseek-v4-flash
COACH_REASONING=medium
COACH_API_KEY=
```

Con `COACH_API_KEY` vacía, la web pide la key en el panel (BYOK).

## Vercel

El monorepo se despliega con dos proyectos desde la raíz. Cada uno usa su propia configuración local.

### API

```bash
vercel link --yes --project chess-coach-api
vercel deploy --prod --yes --local-config vercel.api.json
```

- `vercel.api.json`: build de `chess-core` + `contracts` + `chess-api`, `outputDirectory: public` y `maxDuration: 60` para `api/index.ts`.
- El handler raíz `api/index.ts` delega en `apps/api/src/vercel.ts`, que monta Fastify. Vercel no matchea rutas anidadas con `[...path].ts` en funciones planas, así que un rewrite manda `/api/(.*)` a `/api/index` y un transform guarda el path original en `x-coach-path`; el handler reconstruye `req.url` antes de entregarlo a Fastify. El handler anidado viejo y `apps/api/vercel.json` ya no existen.
- Variables: `DATABASE_URL`, `COACH_API_KEY`, `COACH_PROVIDER`, `COACH_MODEL`, `COACH_REASONING`, `WEB_ORIGIN`, `TRUST_PROXY` (opcional), `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`.
- `DATABASE_URL` puede venir de Neon/Supabase por el Marketplace de Vercel. Con pooler, `prepare: false` ya está configurado.
- Antes del primer deploy con cambios de esquema, aplicar migraciones contra la base de producción: `DATABASE_URL=... pnpm --filter @hearty22/chess-api db:migrate`.
- `WEB_ORIGIN` debe ser el dominio de la web y es obligatoria en producción: la API falla al arrancar si falta. Con `NODE_ENV=production`, `TRUST_PROXY` queda activo por defecto para confiar en el proxy de Vercel; se puede acotar a IPs/CIDR o desactivar con `false`.

### Web

```bash
vercel link --yes --project chess-coach-web
vercel deploy --prod --yes --local-config vercel.web.json
```

- `vercel.web.json`: build relativo, `outputDirectory: apps/web/dist`, caché para `/engine/*`, headers de seguridad, rewrite de `/api/*` hacia la API y fallback SPA a `/index.html` (excluyendo `/api`). El rewrite hace que las cookies de sesión sean de primer dominio.
- `GITHUB_CALLBACK_URL` debe apuntar a la web (`https://<web>/api/auth/github/callback`) para que el callback también pase por el proxy y setee cookies first-party.
- Si cambia el dominio de la API, actualizar `VITE_API_URL` y redeployar.

### URLs actuales

- Web: https://chess-coach-web-dun.vercel.app
- API: https://chess-coach-api-six.vercel.app

### Base de datos

- Neon free vía Marketplace de Vercel, conectada al proyecto API (`DATABASE_URL` y `DATABASE_URL_UNPOOLED`).
- Migraciones aplicadas una vez contra `DATABASE_URL_UNPOOLED`.
- El runtime usa `DATABASE_URL` (pooler) con `prepare: false`.

## Assets del motor

Los binarios viven en `apps/web/public/engine/`:

- `stockfish-19-lite-single.js`
- `stockfish-19-lite-single.wasm` (1.8 MB)
- `LICENSE.stockfish`
- `SOURCE.txt`

El CI verifica que existan y no estén vacíos (`verify:assets`). No se sirven con COOP/COEP porque se usa el build single-threaded.

## Verificación post-deploy

```bash
curl https://<api>/api/health
curl https://<api>/api/config
curl -I https://<web>/engine/stockfish-19-lite-single.wasm
```

La web debe mostrar “MOTOR LISTO” y 64 casillas.

Con base configurada:

```bash
curl -X POST https://<web>/api/auth/register -H 'content-type: application/json' -d '{"email":"...","password":"..."}'
# debe devolver 201 y Set-Cookie cc_session/cc_csrf en el dominio de la web
curl https://<web>/api/health
# database: ok
```

## CI

`.github/workflows/ci.yml` ejecuta contra un Postgres de servicio:

```
pnpm install --frozen-lockfile
pnpm --filter @hearty22/chess-api db:migrate
pnpm format:check
pnpm typecheck
pnpm lint
pnpm arch:check
pnpm --filter @hearty22/chess-web verify:assets
pnpm test
pnpm build
```

`typecheck`, `test` y `build` de la API construyen antes `chess-core` y `contracts` (scripts `pre*`), y `pnpm test` corre también los tests de contratos, web y engine.
