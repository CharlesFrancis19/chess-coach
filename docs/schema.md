# Esquema de datos

La persistencia actual es local, en IndexedDB, base `chess-coach`, gestionada con Dexie.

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

Claves usadas por el cliente:

- `coach.provider`
- `coach.model`
- `coach.reasoning`
- `coach.key` (API key, solo en el navegador)

## Reglas

- `GameReport` incluye `engine`, `game`, `plies`, `metrics`, `weaknesses` y `generatedAt`.
- Las evaluaciones se cachean por FEN y profundidad; cambiar el motor o la profundidad invalida la entrada.
- El reporte se guarda una vez por partida (`gameId` único).
- La key nunca se escribe fuera de IndexedDB.

## Límites operativos

- PGN de referencia: hasta 50 KB.
- Reporte: hasta 500 KB.
- Partidas visibles en el historial: últimas 10 por consulta.

## Postgres

Todavía no hay base en el servidor. Cuando entre la auth, el esquema relacional se documentará en este mismo archivo con tablas, índices y políticas de retención.
