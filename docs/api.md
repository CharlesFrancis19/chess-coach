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

| Header         | Requerido en modo | Valor               |
| -------------- | ----------------- | ------------------- |
| `content-type` | siempre           | `application/json`  |
| `x-coach-key`  | `byok`            | API key del usuario |

### Body

```ts
{
  provider: "deepseek" | "openai" | "anthropic" | "google",
  model: string,                 // 1..80 caracteres, editable
  reasoning: "low" | "medium" | "high",
  report: GameReport,            // version 1, 1..200 plies
  plies: number[],               // 1..5 jugadas
  question?: string,             // máximo 500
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

## CORS

Si `WEB_ORIGIN` está definido, solo esos orígenes pueden llamar a la API. Sin `WEB_ORIGIN`, la API permite cualquier origen para el demo público. No usa cookies ni credenciales.
