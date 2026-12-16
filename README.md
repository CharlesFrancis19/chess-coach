# Chess Coach

Cliente de ajedrez con análisis de Stockfish en el navegador y un coach de IA que responde con evidencia estructurada.

## Requisitos

- Node.js 22+
- pnpm 12
- Docker (opcional, para self-host)

## Instalación

```bash
pnpm install
```

## Scripts

| Comando            | Qué hace                         |
| ------------------ | -------------------------------- |
| `pnpm dev`         | Web en `http://localhost:5173`   |
| `pnpm dev:web`     | Solo la web                      |
| `pnpm build`       | Compila paquetes y web           |
| `pnpm preview`     | Sirve el build de la web         |
| `pnpm typecheck`   | TypeScript en todos los paquetes |
| `pnpm lint`        | ESLint                           |
| `pnpm test`        | Vitest en todos los paquetes     |
| `pnpm arch:check`  | Fronteras y capas verificadas    |
| `pnpm check`       | Pipeline completo                |
| `pnpm docker:up`   | Web + API con Docker             |
| `pnpm docker:down` | Baja los contenedores            |

## Estructura

```
packages/chess-core     Dominio determinístico: PGN, CPL, reporte, citas, reloj.
packages/contracts      Contratos Zod compartidos entre web y API.
packages/engine         Adaptador UCI para Stockfish: parser, niveles, Worker.
apps/web                React + Vite + Stockfish WASM + IndexedDB.
apps/api                Fastify: coach multi-proveedor, cuentas, partidas y settings.
```

La arquitectura, el grafo de módulos, las capas de la API/web y las reglas que verifica `pnpm arch:check` están en [`docs/architecture.md`](docs/architecture.md). Las decisiones están en [`docs/decisions.md`](docs/decisions.md).

## Variables de entorno

### Web

| Variable       | Default                 | Uso                      |
| -------------- | ----------------------- | ------------------------ |
| `VITE_API_URL` | `http://localhost:3001` | Base de la API del coach |

### API

| Variable               | Default             | Uso                                                               |
| ---------------------- | ------------------- | ----------------------------------------------------------------- |
| `PORT`                 | `3001`              | Puerto                                                            |
| `DATABASE_URL`         | vacío               | Postgres para cuentas, partidas, reportes y settings              |
| `WEB_ORIGIN`           | —                   | Orígenes permitidos separados por coma. Obligatoria en producción |
| `TRUST_PROXY`          | `true` en prod      | `true`, `false` o IPs/CIDR en los que confiar `X-Forwarded-*`     |
| `COACH_PROVIDER`       | `deepseek`          | Proveedor en modo `env`                                           |
| `COACH_MODEL`          | `deepseek-v4-flash` | Modelo en modo `env`                                              |
| `COACH_REASONING`      | `medium`            | `low`, `medium` o `high`                                          |
| `COACH_API_KEY`        | vacío               | Si existe, la API usa modo `env`                                  |
| `GITHUB_CLIENT_ID`     | vacío               | GitHub OAuth (las tres variables juntas)                          |
| `GITHUB_CLIENT_SECRET` | vacío               | GitHub OAuth                                                      |
| `GITHUB_CALLBACK_URL`  | vacío               | Callback de la OAuth App (apunta a la web)                        |

Sin `COACH_API_KEY`, la web pide la key al usuario y la mantiene solo en memoria durante la sesión. No se persiste en IndexedDB, localStorage ni sessionStorage.

## Docker

```bash
cp .env.example .env
pnpm docker:up
```

- Web: http://localhost:8080 (proxea `/api` a la API)
- API: http://localhost:3001/api/health

## Deploy

La web y la API se despliegan desde la raíz del monorepo con configuraciones locales:

```bash
vercel deploy --prod --yes --local-config vercel.api.json
vercel deploy --prod --yes --local-config vercel.web.json
```

Detalle en [`docs/deploy.md`](docs/deploy.md).

## Interfaz

La app se organiza en cuatro tabs:

- **Analizar** (default): biblioteca, tablero, evaluación, lista de jugadas y coach.
- **Jugar**: partida contra Stockfish; arranca solo con el botón y se pausa al cambiar de tab.
- **Progreso**: precisión, ACPL, debilidades frecuentes y partidas recientes.
- **Ajustes**: proveedor, modelo, razonamiento y key efímera.

El rediseño sigue un mundo de **laboratorio de análisis**: papel cálido, grilla tenue, anotaciones en rojo y datos en mono. Ver [`docs/DESIGN.md`](docs/DESIGN.md).

## Documentación

- [`docs/README.md`](docs/README.md) — índice.
- [`docs/architecture.md`](docs/architecture.md) — arquitectura, módulos, contratos y límites verificados.
- [`docs/decisions.md`](docs/decisions.md) — registro de decisiones (ADRs).
- [`docs/usage.md`](docs/usage.md) — guía de uso.
- [`docs/api.md`](docs/api.md) — endpoints y contratos.
- [`docs/schema.md`](docs/schema.md) — esquema de datos local y Postgres.
- [`docs/deploy.md`](docs/deploy.md) — Docker y Vercel.
- [`docs/security.md`](docs/security.md) — manejo de claves y límites.
- [`docs/DESIGN.md`](docs/DESIGN.md) — sistema visual.
- [`docs/PRODUCT.md`](docs/PRODUCT.md) — producto y principios.

## Tests

232 tests: 114 de `chess-core`, 13 de `contracts`, 32 de `engine`, 28 de `web` y 45 de `api`. Los tests de base de datos y auth corren solo si `DATABASE_URL` está definida (en CI siempre lo está). Además `pnpm arch:check` valida las fronteras entre paquetes, módulos y capas.

## Licencia

GPL-3.0-or-later. `chessops` y `stockfish` son GPL-3.0.
