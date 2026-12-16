# Esquema de datos

Hay dos persistencias complementarias:

- **Navegador:** IndexedDB, base `chess-coach`, gestionada con Dexie. Funciona sin cuenta y es la copia local de partidas, reportes, caché de evaluaciones y preferencias.
- **Servidor:** Postgres (Drizzle + postgres-js), solo para usuarios con sesión. Ver la sección [Postgres](#postgres).

Los reportes que viajan por la API se validan completos contra `gameReportSchema` (v1) del paquete `@hearty22/chess-contracts` antes de guardarse; ya no se acepta JSON arbitrario.

## Versión 1

### `games`

| Campo           | Tipo                               | Índice      |
| --------------- | ---------------------------------- | ----------- |
| `id`            | string                             | primary key |
| `createdAt`     | ISO string                         |             |
| `finishedAt`    | ISO string                         | sí          |
| `result`        | `1-0` \| `0-1` \| `1/2-1/2` \| `*` | sí          |
| `pgn`           | string                             |             |
| `levelId`       | string                             |             |
| `timeControlId` | string                             |             |
| `playerColor`   | `white` \| `black`                 |             |
| `moveCount`     | number                             |             |

## Versión 4

Se elimina la clave `coach.key` de `secrets` durante la migración. Las API keys ya no se persisten: viven solo en memoria. La tabla `secrets` queda para preferencias no secretas.

## Versión 3

Se agregan índices para la sincronización por usuario:

| Campo      | Tipo        | Uso                                     |
| ---------- | ----------- | --------------------------------------- |
| `ownerId`  | string?     | id del usuario o `local` para anónimas  |
| `syncedAt` | ISO string? | marca de sincronización con el servidor |

Las partidas con `ownerId` del usuario se suben a `/api/games`; las anónimas quedan en `local` hasta que se importan.

## Versión 2

Se agregan tres tablas. La migración de Dexie es automática.

### `evals`

| Campo         | Tipo                        | Índice      |
| ------------- | --------------------------- | ----------- |
| `key`         | `${engine}:${depth}:${fen}` | primary key |
| `fen`         | string                      | sí          |
| `engine`      | string                      |             |
| `depth`       | number                      |             |
| `cp`          | number?                     |             |
| `mate`        | number?                     |             |
| `bestUci`     | string?                     |             |
| `bestLineSan` | string[]                    |             |
| `createdAt`   | ISO string                  |             |

### `reports`

| Campo       | Tipo                     | Índice      |
| ----------- | ------------------------ | ----------- |
| `gameId`    | string                   | primary key |
| `report`    | `GameReport` (version 1) |             |
| `createdAt` | ISO string               | sí          |

### `secrets`

| Campo   | Tipo   | Índice      |
| ------- | ------ | ----------- |
| `key`   | string | primary key |
| `value` | string |             |

La tabla conserva el nombre histórico pero ya no guarda secretos: solo preferencias no sensibles del coach.

Claves usadas por el cliente:

- `coach.provider`
- `coach.model`
- `coach.reasoning`

## Reglas

- `GameReport` incluye `engine`, `game`, `plies`, `metrics`, `weaknesses` y `generatedAt`.
- Las evaluaciones se cachean por FEN y profundidad; cambiar el motor o la profundidad invalida la entrada.
- El reporte se guarda una vez por partida (`gameId` único).
- La API key no se escribe en ninguna tabla: vive solo en memoria durante la sesión.

## Límites operativos

- PGN de referencia: hasta 50 KB.
- Reporte: hasta 500 KB.
- Partidas visibles en el historial: últimas 10 por consulta.

## Postgres

Base del servidor (Drizzle + postgres-js). Migraciones en `apps/api/drizzle/`.

| Tabla            | Campos principales                                                                    | Índices                            |
| ---------------- | ------------------------------------------------------------------------------------- | ---------------------------------- |
| `users`          | id, email, password_hash, email_verified_at, timestamps                               | email único                        |
| `oauth_accounts` | id, user_id, provider, provider_account_id                                            | (provider, account) único, user_id |
| `sessions`       | id, user_id, token_hash, expires_at, last_used_at, user_agent, ip_hash                | token_hash único, user_id          |
| `user_settings`  | user_id, provider, model, reasoning, updated_at                                       | pk user_id                         |
| `games`          | id, user_id, pgn, result, level_id, time_control_id, player_color, move_count, fechas | (user_id, finished_at)             |
| `reports`        | id, game_id, engine jsonb, report jsonb, created_at                                   | game_id único                      |

- Borrado en cascada desde `users`.
- `sessions.token_hash` guarda SHA-256 del token, nunca el token. Las sesiones vencidas se limpian al crear una sesión nueva y se conservan como máximo 20 por usuario, todo en la misma transacción.
- `users.locked_until` implementa el bloqueo temporal tras 5 fallos de login.
- `games.id` se valida como UUID en la API (`gameIdSchema`); un id inválido en la URL responde `404` antes de llegar a Postgres.
- `reports` se escribe solo si la partida pertenece al usuario autenticado; la verificación y el upsert comparten transacción.
- No existe `email_tokens`: sin dominio verificado no hay verificación ni reset por email.
- `oauth_accounts` guarda la vinculación con GitHub; `email_verified_at` se completa al crear la cuenta por OAuth.
- `reports.report` es el `GameReport` completo.
- La API key no se guarda en Postgres.
- `games.id` lo genera el cliente para que la sincronización sea idempotente.
- Las partidas importadas usan `levelId = "imported"` y `timeControlId = "imported"`; no requieren tablas nuevas.
- Topes: PGN 50 KB, 400 plies por reporte, 50 partidas por listado.

```bash
pnpm --filter @hearty22/chess-api db:generate
pnpm --filter @hearty22/chess-api db:migrate
```
