# Arquitectura

## Principio

`chess-core` no sabe que existe un navegador, un motor ni un modelo de lenguaje. Recibe PGN y evaluaciones y devuelve un reporte determinístico. Todo lo demás es reemplazable sin tocar el dominio.

Las fronteras no son solo una convención: se verifican en CI con `pnpm arch:check` (dependency-cruiser). Ver [`decisions.md`](decisions.md) para el porqué de cada decisión.

## Paquetes

```
packages/chess-core     Dominio determinístico: PGN, evaluaciones, reporte, citas y reloj.
packages/contracts      Contratos Zod compartidos entre web y API, con tipos inferidos.
packages/engine         Adaptador UCI para Stockfish: parser, niveles, Worker y cola async.
apps/web                React + Vite + Stockfish WASM + IndexedDB.
apps/api                Fastify: coach multi-proveedor, cuentas, partidas y settings.
```

### `packages/chess-core` — determinístico

Sin DOM, sin `fetch`, sin `Worker` y sin reloj implícito: el reloj se inyecta. Módulos verticales con una única entrada `index.ts`; desde afuera solo se importa por ahí.

| Módulo        | Responsabilidad                                                                     |
| ------------- | ----------------------------------------------------------------------------------- |
| `shared/`     | Errores de dominio con código estable y utilidades matemáticas. No conoce dominio.  |
| `model/`      | Tipos puros y constantes: `Color`, `Phase`, `Ply`, `GameMeta`, `MATE_CP`, umbrales. |
| `game/`       | Estado de partida serializable como FEN, legalidad, promoción, rendición y bandera. |
| `clock/`      | Reloj puro con tiempo inyectado; sin timers ni acumulación de ticks.                |
| `evaluation/` | Normalización de evaluaciones, pérdida en centipeones, clasificación y precisión.   |
| `notation/`   | PGN, exportación, fase por material, `pvToSan` y `createGameFromPgn`.               |
| `report/`     | Artefacto versionado `GameReport` y sus agregaciones (métricas, debilidades).       |
| `coach/`      | Evidencia acotada, validador de citas y prompt. No calcula ajedrez.                 |

Grafo de dependencias entre módulos, en un solo sentido:

```
shared ← model ← { game, clock, evaluation } ← notation ← report ← coach
```

- `MATE_CP` vive en `model` para que `game` no dependa de `evaluation`.
- `createGameFromPgn` vive en `notation` para que `game` no dependa de `notation`.
- `notation` puede depender de `game` (necesita `loadPosition` y `createGame`/`playSan`).

Reglas verificadas por dependency-cruiser:

- Fronteras entre paquetes: `chess-core` solo depende de sí mismo; los paquetes no importan apps; web y API no se importan entre sí.
- Cada módulo de `chess-core` se importa solo por su `index.ts`; `shared` y `model` no importan otros módulos; las capas bajas no importan capas altas; sin ciclos (ni de archivos ni de módulos).
- En `apps/web`: `shared` no importa capas superiores; `entities` no importa `features` ni `app`; `features` no importa `app`.
- En `apps/api`: `db`, `http` y `providers` no importan `modules`; los módulos no se importan entre sí y se componen en `server.ts`.
- El código de producción no importa tests y no hay archivos huérfanos.

### `packages/contracts` — la verdad del contrato HTTP

Esquemas Zod versionados de todo lo que cruza la frontera web ↔ API:

- `gameReportSchema` (v1, hasta 400 plies) y `coachReportSchema` (1..200 plies).
- `coachRequestSchema`, `coachResponseSchema`, `coachAnswerSchema`, `citationCheckSchema`, `COACH_LIMITS`.
- `gameInputSchema`, `gameRecordSchema`, `remoteGameSchema` y respuestas de listado/reporte.
- `coachSettingsSchema`, `settingsResponseSchema` y `DEFAULT_COACH_SETTINGS`.
- `credentialsSchema`, `changePasswordSchema`, `publicUserSchema`, `authResponseSchema`, `sessionResponseSchema`.
- `coachConfigSchema`, `providerIdSchema`, `reasoningLevelSchema`, `apiErrorSchema`.

La API valida **requests** con estos esquemas y la web valida **responses** antes de usarlas. Un cambio de contrato rompe el typecheck o los tests de contrato, no la UI en producción.

### `packages/engine` — adaptador UCI

No depende de `chess-core`: habla UCI y devuelve evaluaciones. `WasmAnalyzer` recibe una `WorkerFactory`, así los tests usan un Worker falso sin WASM. La UI nunca habla con el motor directamente.

### `apps/api` — servidor

Composición en `src/server.ts` (`buildServer({ config, db, generate, github })`). La configuración se valida una sola vez con Zod en `src/config.ts` (`loadConfig`) y se inyecta tipada a cada módulo; no hay lecturas sueltas de `process.env` en las rutas.

Capas internas:

| Capa                 | Responsabilidad                                                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `config.ts`          | `AppConfig` tipada: entorno, orígenes, proxy, coach, GitHub. Falla rápido si el entorno es inválido.                                                                                 |
| `http/`              | Infraestructura HTTP: cookies, sesión, CSRF, guards (`requireDatabase`, `assertAllowedOrigin`, `assertValidCsrf`, `requireUser`), `parseInput`, `HttpError` y error handler central. |
| `db/`                | Conexión Drizzle + postgres-js, esquema y migraciones.                                                                                                                               |
| `providers/`         | Registry de proveedores/modelos y creación del modelo con la key del usuario.                                                                                                        |
| `modules/<feature>/` | `routes.ts` (HTTP) → `service.ts` (caso de uso) → `repository.ts` (persistencia).                                                                                                    |

Módulos: `auth`, `coach`, `config`, `games`, `health`, `settings`.

Manejo de errores unificado en `http/errors.ts`:

- `HttpError` → status y mensaje explícitos.
- `ZodError` y `DomainError` → `400` con issues legibles.
- Errores 4xx de Fastify (body demasiado grande, JSON inválido, rate limit) → envelope `{ error }` consistente.
- Cualquier otro error → se loguea y responde `500 { error: "Error interno del servidor" }` sin filtrar detalles.
- Validación de entrada vs fallo del proveedor: un reporte inválido o una evidencia inconsistente es `400`; un fallo del proveedor LLM es `502`.

Integridad y concurrencia:

- Registro, login OAuth y cambio de contraseña usan transacciones o `onConflictDoNothing` para que dos requests simultáneos no terminen en `500` por unique violation.
- `insertGame` es idempotente y race-safe (`onConflictDoNothing` + relectura).
- `saveReport` verifica dueño y hace el upsert en la misma transacción; las consultas de partidas siempre filtran por `user_id`.
- `createSessionAndTrim` crea la sesión, limpia vencidas y recorta a 20 sesiones en una transacción con una sola query de recorte.
- Los parámetros UUID se validan antes de tocar Postgres: un id inválido da `404`, no `500`.

Superficie de red:

- `WEB_ORIGIN` es obligatoria en producción (la config falla al arrancar si falta); CORS queda cerrado por defecto en producción y `isAllowedOrigin` rechaza orígenes no permitidos.
- `trustProxy` es configurable (`TRUST_PROXY`: `true`, `false` o lista de IPs/CIDR); en producción confía en el proxy de la plataforma y en desarrollo queda apagado.
- Rate limit por IP con `@fastify/rate-limit` (ver limitaciones conocidas).

### `apps/web` — cliente

React + Vite con CSS Modules. Consume `chess-core`, `contracts` y `engine` por alias al código fuente (HMR sin rebuild) y se organiza en capas verificadas:

| Carpeta     | Responsabilidad                                                                                                   |
| ----------- | ----------------------------------------------------------------------------------------------------------------- |
| `app/`      | Composición: `Root`, `AppShell`, providers.                                                                       |
| `features/` | UI y casos de uso por pantalla: auth, analyze, play, coach, progress, settings, import.                           |
| `entities/` | Lógica reutilizable sin React: análisis de partida (`analyze-game.ts`) y sincronización (`sync/library-sync.ts`). |
| `shared/`   | Cliente HTTP tipado (`api.ts`, `games-api.ts`), IndexedDB con repositorios, router, formato y settings.           |

- `apiFetch` agrega cookies y CSRF; `parseResponse`/`expectOk` validan la respuesta contra el esquema Zod y tiran `ApiError` con status, mensaje e issues. No hay casts `as` sobre respuestas de red.
- La API key del proveedor vive solo en memoria (`CoachKeyProvider`); las preferencias no secretas se guardan en IndexedDB y se sincronizan por usuario.
- `library-sync.ts` aísla la sincronización (empujar pendientes, traer remotas, bajar/subir reportes) detrás de dependencias inyectables y devuelve un resultado explícito (`synced`, `error`), sin `catch` silenciosos en la vista. `useGameLibrary` conecta ese servicio con React. Los tests usan repositorios en memoria y una API falsa.

## Flujos

### Análisis y coach

```
PGN ──► parseGame (chess-core) ──► plies con FEN
                                      │
                                      ▼
                         WasmAnalyzer (packages/engine)
                                      │ EvalPoints
                                      ▼
                              buildReport() ──► GameReport v1
                                      │
                 ┌────────────────────┴────────────────────┐
                 ▼                                         ▼
       IndexedDB + POST /api/games/:id/report     POST /api/coach
       (validado por gameReportSchema)            (validado por coachRequestSchema)
                                                           │
                                                           ▼
                                        CoachAnswer + CitationCheck
                                        (validado por coachResponseSchema en la web)
```

### Sincronización del historial

1. Al iniciar sesión, `syncLibrary` empuja las partidas locales sin `syncedAt`.
2. Trae `GET /api/games?limit=20`, guarda cada partida remota con `ownerId`/`syncedAt`.
3. Si la partida remota tiene reporte y no está local, lo baja y lo guarda en IndexedDB.
4. Si la partida remota no tiene reporte pero existe localmente, lo empuja.
5. Las partidas anónimas (`ownerId = "local"`) se pasan a la cuenta cuando el usuario lo pide (`claimLocalGames`).

Un fallo de red devuelve `synced: false` con un mensaje visible; las partidas quedan guardadas localmente y se reintenta en el próximo inicio de sesión.

## Seguridad y operación

El detalle está en [`security.md`](security.md), [`api.md`](api.md) y [`deploy.md`](deploy.md). Resumen:

- Auth con argon2id, sesiones hasheadas (SHA-256), cookies httpOnly/SameSite=Lax/Secure en HTTPS, CSRF de doble cookie, bloqueo tras 5 fallos y aislamiento por `user_id`.
- GitHub OAuth con `state` de un uso, scope mínimo `user:email` y vinculación por email verificado.
- API key del coach solo en memoria del cliente; nunca en el body, IndexedDB ni logs (redactada en Fastify).
- Secretos solo por variables de entorno (`.env*` ignorados por git).
- Stockfish versionado, licenciado y verificado en CI.

## Limitaciones conocidas

- El rate limit de `@fastify/rate-limit` usa almacenamiento en memoria: en serverless (Vercel) cada instancia tiene su contador. El bloqueo de cuenta por intentos fallidos sí vive en Postgres y es global. Ver `security.md`.
- Sin dominio verificado no hay verificación de email ni recuperación de contraseña por correo.
- El repo no tiene integración Git automática con Vercel: los deploys se hacen con los comandos de `deploy.md`.
- El set de evaluación del coach está implementado pero la métrica con una API key real queda pendiente de correr y publicar.
- Las vistas grandes (`AnalyzeView`, `CoachPanel`, `PlayView`) todavía concentran estado de UI; la lógica de dominio, contratos y sincronización ya está aislada y testeada.

## Verificación local

```bash
pnpm install
DATABASE_URL=postgres://postgres:postgres@localhost:5432/chesscoach pnpm check
```

`pnpm check` corre formato, typecheck, lint, `arch:check`, verificación de assets del motor, tests de todos los paquetes y build.
