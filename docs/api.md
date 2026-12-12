# API

Base local: `http://localhost:3001`. Producción: `https://chess-coach-api-six.vercel.app`.

## GET /api/health

```json
{
  "status": "ok",
  "service": "chess-coach-api",
  "coach": { "mode": "byok" },
  "database": "ok"
}
```

`mode` es `env` si el servidor tiene `COACH_API_KEY`; si no, `byok`.
`database` es `ok`, `error` o `not-configured` (sin `DATABASE_URL`).

## GET /api/config

```json
{
  "mode": "byok",
  "providers": [
    {
      "id": "deepseek",
      "label": "DeepSeek",
      "hint": "string",
      "models": [{ "id": "deepseek-v4-flash", "label": "V4 Flash", "recommended": true }],
      "reasoning": ["low", "medium", "high"]
    }
  ],
  "reasoning": ["low", "medium", "high"],
  "limits": { "question": 500, "plies": 5, "reportPlies": 200 }
}
```

Proveedores: `deepseek`, `openai`, `anthropic`, `google`.

## POST /api/coach

### Headers

| Header         | Requerido en modo | Valor                                              |
| -------------- | ----------------- | -------------------------------------------------- |
| `content-type` | siempre           | `application/json`                                 |
| `x-coach-key`  | `byok`            | API key del usuario (no se persiste en el cliente) |

### Body

```ts
{
  provider: "deepseek" | "openai" | "anthropic" | "google",
  model: string,                 // 1..80 caracteres, editable
  reasoning: "low" | "medium" | "high",
  report: GameReport,            // version 1, 1..200 plies
  plies: number[],               // 1..5 jugadas
  question?: string,             // máximo 500
  history?: { role: "user" | "coach", text: string }[], // máximo 10; 1000 chars c/u
  language: "es" | "en"          // default "es"
}
```

### Response 200

```ts
{
  answer: {
    summary: string,
    claims: { id: string, text: string, plies: number[] }[],
    drill?: { theme: string, why: string }
  },
  check: {
    ok: boolean,
    invalidPlies: number[],
    claimsWithoutEvidence: string[],
    validPlies: number[]
  },
  retried: boolean,
  provider: string,
  model: string,
  reasoning: string
}
```

`history` es opcional y solo se usa para continuidad del chat; el servidor no lo guarda. La respuesta sigue siendo una sola llamada estructurada por turno.

`answer` se genera con salida estructurada. Si `check.ok` es `false`, el cliente debe mostrar la advertencia y no confiar en las citas inválidas.

### Errores

| Código | Causa                                                          |
| ------ | -------------------------------------------------------------- |
| 400    | Body inválido, proveedor distinto al configurado en modo `env` |
| 401    | Falta `x-coach-key` en modo `byok`                             |
| 429    | Rate limit                                                     |
| 502    | El proveedor falló (key inválida, modelo inexistente, timeout) |

### Límites

- Body máximo: 512 KB.
- Rate limit: 30 requests por minuto por IP.
- Un reintento automático solo si la primera respuesta tiene citas inválidas.
- `maxDuration` en Vercel: 60 segundos.

## Games

Todas requieren sesión. Las escrituras requieren `x-csrf-token`.

### POST /api/games

```json
{
  "id": "uuid generado por el cliente",
  "pgn": "máximo 50 KB",
  "result": "1-0 | 0-1 | 1/2-1/2 | *",
  "levelId": "casual",
  "timeControlId": "5+0",
  "playerColor": "white | black",
  "moveCount": 42,
  "createdAt": "ISO",
  "finishedAt": "ISO"
}
```

- `201` con `{ game }`.
- `409` si el id pertenece a otro usuario.
- Reenviar la misma partida es idempotente.

### GET /api/games?limit=20

`{ games: [{ ...game, hasReport }] }`, ordenadas por `finishedAt` descendente. Máximo 50.

### GET /api/games/:id

`{ game }` o `404` si no pertenece al usuario.

### PUT /api/games/:id/report

Body: `GameReport` (versión 1, hasta 400 plies). `204`. Reemplaza el reporte si ya existe.

### GET /api/games/:id/report

`{ report, engine, createdAt }` o `404`.

## Settings

### GET /api/settings

```json
{ "settings": { "provider": "deepseek", "model": "deepseek-v4-flash", "reasoning": "medium" } }
```

Sin fila previa devuelve los valores por defecto.

### PUT /api/settings

Requiere CSRF. Body con `provider`, `model` y `reasoning`. Devuelve `{ settings }`. No acepta ni guarda API keys.

## Auth

Sesiones con cookie `cc_session` (httpOnly, SameSite=Lax) y token CSRF en cookie `cc_csrf` (legible por JavaScript). Los métodos unsafe requieren el header `x-csrf-token` con el valor de esa cookie.

### POST /api/auth/register

```json
{ "email": "ana@example.com", "password": "mínimo 10 caracteres" }
```

- `201` con `{ user }` y cookies de sesión.
- `409` si no se pudo crear la cuenta (email existente o duplicado).
- `400` si el email o la contraseña no cumplen el formato.

### POST /api/auth/login

Mismo body que el registro.

- `200` con `{ user }` y cookies de sesión.
- `401` genérico si el email no existe, la contraseña es incorrecta o la cuenta está bloqueada.
- Después de 5 fallos, la cuenta se bloquea 15 minutos.

### GET /api/auth/session

```json
{ "user": { "id": "uuid", "email": "ana@example.com", "createdAt": "ISO" }, "csrfToken": "..." }
```

Sin sesión devuelve `{ "user": null }`.

### POST /api/auth/logout

Requiere CSRF. Revoca la sesión actual y borra las cookies. `204`.

### POST /api/auth/logout-all

Requiere sesión y CSRF. Revoca todas las sesiones del usuario. `204`.

### POST /api/auth/password

Requiere sesión y CSRF.

```json
{ "currentPassword": "...", "newPassword": "..." }
```

- `200` si cambia; revoca las demás sesiones.
- `400` si la contraseña actual no es correcta o la nueva no cumple el mínimo.

### GET /api/auth/github

Inicia el flujo OAuth. Genera un `state`, lo guarda en la cookie httpOnly `cc_oauth_state` y redirige a GitHub con scope `user:email`. Sin `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` y `GITHUB_CALLBACK_URL` devuelve `503`.

### GET /api/auth/github/callback

Valida el `state`, intercambia el code, lee el email verificado y crea o vincula la cuenta:

- Si existe `oauth_accounts(provider, provider_account_id)`, usa esa cuenta.
- Si el email ya existe, vincula GitHub a la cuenta existente.
- Si no existe, crea el usuario con `email_verified_at`.

Setear las cookies de sesión y redirige a la web. En error redirige a `/login?error=state|github`.

`GET /api/config` incluye `auth.github` para que la web sepa si mostrar el botón.

### Rate limits de auth

| Ruta       | Máximo        |
| ---------- | ------------- |
| `register` | 5/min por IP  |
| `login`    | 10/min por IP |
| `password` | 5/min por IP  |
| `session`  | 60/min por IP |

## CORS

Si `WEB_ORIGIN` está definido, solo esos orígenes pueden llamar a la API y se validan en los métodos unsafe. Sin `WEB_ORIGIN`, la API permite cualquier origen (demo).

La web expone `/api/*` como proxy en Vite, nginx y Vercel. Así las cookies de sesión son de primer dominio y no dependen de terceros. El cliente usa rutas relativas; `VITE_API_URL` solo se define si se quiere apuntar a otra API.
