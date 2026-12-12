# Chess Coach

Ajedrez con análisis de Stockfish y un coach de IA que **solo puede explicar lo que el motor midió**.

> El análisis produce un artefacto determinístico. El coach lo narra. Si inventa una jugada, es un bug.

## Por qué

Los analizadores de ajedrez te muestran números: `+1.2`, "error grave", una flecha con la mejor jugada. No te explican _por qué_ ni qué entrenar. Los chatbots de ajedrez hacen lo contrario: escriben lindo, pero alucinan jugadas y evaluaciones.

Este proyecto une las dos mitades con una regla dura: **el modelo de lenguaje recibe únicamente evidencia estructurada del motor y cada afirmación debe citar una jugada del reporte**. Un validador determinístico rechaza las citas que no existen. La alucinación deja de ser una opinión y pasa a ser una métrica: `citas inválidas / citas totales`.

Como pieza de portfolio cubre cosas que un CRUD no cubre: hablar UCI con un motor externo, modelar un dominio complejo (PGN, SAN, centipawns) y usar IA acotada por evidencia verificable.

## Cómo

```
Navegador                                          Servidor
┌──────────────────────────────────────┐          ┌────────────────────────┐
│ React + Vite                         │          │ Fastify                │
│  ├── tablero y partida vs motor      │          │  ├── /api/coach  ──────┼──► DeepSeek
│  ├── análisis (Stockfish WASM)       │  SSE     │  │   valida esquema y  │    OpenAI
│  │    └── Worker + UCI               │ ───────► │  │   citas             │    Anthropic
│  ├── reporte determinístico          │          │  └── /api/lichess      │
│  └── IndexedDB (partidas, caché)     │          └────────────────────────┘
└──────────────────────────────────────┘
```

1. Jugás contra Stockfish o importás un PGN.
2. El motor analiza cada posición. La evaluación de una posición y la siguiente alcanzan para calcular la pérdida en centipeones de cada jugada.
3. `chess-core` arma un `GameReport`: jugadas clasificadas, precisión, debilidades y líneas mejores.
4. El coach recibe solo los errores seleccionados como evidencia y devuelve afirmaciones con citas.
5. El validador verifica que cada cita exista en el reporte.

## Estructura

```
packages/chess-core   Dominio determinístico en módulos: shared, model, notation, evaluation, report, coach.
packages/engine       Adaptador UCI para Stockfish: parser, niveles y Worker con cancelación.
apps/web              React + Vite + Stockfish WASM. (Fase 2)
apps/api              Fastify: coach multi-proveedor y proxy de Lichess. (Fase 4)
```

## Estado

| Fase | Alcance                               | Estado    |
| ---- | ------------------------------------- | --------- |
| 0    | Monorepo, CI, licencia, documentación | Hecha     |
| 1    | `chess-core` con tests                | Hecha     |
| 2    | Motor + tablero jugable               | Pendiente |
| 3    | Análisis, progreso y reporte          | Pendiente |
| 4    | Coach multi-proveedor                 | Pendiente |
| 5    | Docker, deploy, pulido                | Pendiente |

Detalle y criterios de aceptación en [`docs/03-roadmap.md`](docs/03-roadmap.md).

## Desarrollo

Requiere Node 22 y pnpm 12.

```bash
pnpm install
pnpm format:check
pnpm typecheck
pnpm lint
pnpm arch:check
pnpm test
pnpm build
```

## Coach

La web puede usar la API del coach de dos formas:

- **BYOK (por defecto):** pegás tu API key en el panel del coach. Queda en IndexedDB, viaja en el header `x-coach-key` y nunca se guarda en el servidor.
- **Self-host:** ponés `COACH_API_KEY` en el `.env` y la API usa esa clave.

Proveedores: DeepSeek, OpenAI, Anthropic y Google. El modelo se puede editar porque los IDs cambian.

## Docker

```bash
cp .env.example .env
pnpm docker:up
```

- Web: http://localhost:8080
- API: http://localhost:3001/api/health

Sin `COACH_API_KEY` en `.env`, la web pide la key en el panel (modo BYOK).

## Producción

- Web: https://chess-coach-web-dun.vercel.app
- API: https://chess-coach-api-six.vercel.app/api/health

## Documentación

- [`docs/00-objetivo.md`](docs/00-objetivo.md) — objetivo, problema y criterios de éxito.
- [`docs/01-arquitectura.md`](docs/01-arquitectura.md) — paquetes, contratos y flujo de datos.
- [`docs/02-contrato-coach.md`](docs/02-contrato-coach.md) — evidencia, citas y proveedores.
- [`docs/03-roadmap.md`](docs/03-roadmap.md) — fases y definición de terminado.
- [`docs/04-decisiones.md`](docs/04-decisiones.md) — ADRs.
- [`docs/05-estado-y-contexto.md`](docs/05-estado-y-contexto.md) — **handoff**: qué está hecho y qué sigue.

## Licencia

GPL-3.0-or-later. `chessops` y `stockfish` también son GPL-3.0, así que la licencia del proyecto es la misma. Si en algún momento se quisiera cerrar el código, habría que reemplazar `chessops` por `chess.js` (BSD-2).
