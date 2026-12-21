import { describe, expect, it } from "vitest";
import type { CoachAnswer, GameReport, PlyAnalysis } from "@hearty22/chess-core";

import type { CoachGenerator } from "../src/modules/coach/generate.js";
import { buildServer } from "../src/server.js";

function ply({ ply: index, ...overrides }: Partial<PlyAnalysis> & { ply: number }): PlyAnalysis {
  return {
    ply: index,
    moveNumber: Math.floor(index / 2) + 1,
    color: index % 2 === 0 ? "white" : "black",
    san: "e4",
    uci: "e2e4",
    fenBefore: "before",
    fenAfter: "after",
    phase: "opening",
    evalBefore: 0,
    evalAfter: 10,
    cpLoss: 0,
    classification: "good",
    bestLineSan: [],
    ...overrides,
  };
}

function sampleReport(): GameReport {
  return {
    version: 1,
    engine: { name: "stockfish-19-lite", version: "19.0.2", depth: 12 },
    game: { headers: {}, result: "0-1", plies: 3 },
    plies: [
      ply({ ply: 0 }),
      ply({ ply: 1, cpLoss: 300, classification: "blunder" }),
      ply({ ply: 2 }),
    ],
    metrics: {
      white: { accuracy: 80, acpl: 20, moves: 2 },
      black: { accuracy: 60, acpl: 50, moves: 1 },
    },
    weaknesses: [],
    generatedAt: "2026-01-01T00:00:00.000Z",
  };
}

const validAnswer: CoachAnswer = {
  summary: "Perdiste material en la apertura.",
  claims: [{ id: "c1", text: "La jugada 2 fue un error grave.", plies: [1] }],
};

const invalidAnswer: CoachAnswer = {
  summary: "Invento.",
  claims: [{ id: "c1", text: "La jugada 99.", plies: [99] }],
};

function body(overrides: Record<string, unknown> = {}) {
  return {
    provider: "deepseek",
    model: "deepseek-v4-flash",
    reasoning: "medium",
    report: sampleReport(),
    plies: [1],
    language: "es",
    ...overrides,
  };
}

describe("GET /api/config", () => {
  it("expone modo byok y los cuatro proveedores", async () => {
    const app = buildServer({ env: { NODE_ENV: "test" } });
    const response = await app.inject({ method: "GET", url: "/api/config" });

    expect(response.statusCode).toBe(200);
    const payload = response.json() as { mode: string; providers: unknown[] };
    expect(payload.mode).toBe("byok");
    expect(payload.providers).toHaveLength(4);
  });

  it("detecta el modo env cuando hay key en el entorno", async () => {
    const app = buildServer({ env: { NODE_ENV: "test", COACH_API_KEY: "env-secret" } });
    const response = await app.inject({ method: "GET", url: "/api/config" });

    expect((response.json() as { mode: string }).mode).toBe("env");
  });
});

describe("POST /api/coach", () => {
  it("rechaza sin API key en modo byok", async () => {
    const app = buildServer({
      env: { NODE_ENV: "test" },
      generate: async () => validAnswer,
    });
    const response = await app.inject({ method: "POST", url: "/api/coach", payload: body() });

    expect(response.statusCode).toBe(401);
  });

  it("devuelve una respuesta válida con citas correctas", async () => {
    const app = buildServer({
      env: { NODE_ENV: "test" },
      generate: async () => validAnswer,
    });
    const response = await app.inject({
      method: "POST",
      url: "/api/coach",
      headers: { "x-coach-key": "sk-test-1234567890" },
      payload: body(),
    });

    expect(response.statusCode).toBe(200);
    const payload = response.json() as {
      answer: CoachAnswer;
      check: { ok: boolean };
      retried: boolean;
      provider: string;
    };
    expect(payload.check.ok).toBe(true);
    expect(payload.retried).toBe(false);
    expect(payload.provider).toBe("deepseek");
    expect(payload.answer.claims[0]?.plies).toEqual([1]);
  });

  it("reintenta una vez cuando la primera respuesta cita mal", async () => {
    let calls = 0;
    const generate: CoachGenerator = async () => {
      calls += 1;
      return calls === 1 ? invalidAnswer : validAnswer;
    };
    const app = buildServer({ env: { NODE_ENV: "test" }, generate });

    const response = await app.inject({
      method: "POST",
      url: "/api/coach",
      headers: { "x-coach-key": "sk-test-1234567890" },
      payload: body(),
    });

    expect(response.statusCode).toBe(200);
    expect(calls).toBe(2);
    expect((response.json() as { retried: boolean }).retried).toBe(true);
  });

  it("rechaza un body inválido", async () => {
    const app = buildServer({ env: { NODE_ENV: "test" }, generate: async () => validAnswer });
    const response = await app.inject({
      method: "POST",
      url: "/api/coach",
      headers: { "x-coach-key": "sk-test-1234567890" },
      payload: { provider: "nope" },
    });

    expect(response.statusCode).toBe(400);
  });

  it("en modo env no necesita header", async () => {
    const app = buildServer({
      env: {
        NODE_ENV: "test",
        COACH_API_KEY: "env-secret",
        COACH_PROVIDER: "deepseek",
        COACH_MODEL: "deepseek-v4-flash",
      },
      generate: async () => validAnswer,
    });
    const response = await app.inject({ method: "POST", url: "/api/coach", payload: body() });

    expect(response.statusCode).toBe(200);
  });

  it("rechaza un proveedor distinto al configurado en env", async () => {
    const app = buildServer({
      env: {
        NODE_ENV: "test",
        COACH_API_KEY: "env-secret",
        COACH_PROVIDER: "openai",
        COACH_MODEL: "gpt-5.1",
      },
      generate: async () => validAnswer,
    });
    const response = await app.inject({ method: "POST", url: "/api/coach", payload: body() });

    expect(response.statusCode).toBe(400);
  });

  it("traduce un fallo del proveedor a 502", async () => {
    const app = buildServer({
      env: { NODE_ENV: "test" },
      generate: async () => {
        throw new Error("provider down");
      },
    });
    const response = await app.inject({
      method: "POST",
      url: "/api/coach",
      headers: { "x-coach-key": "sk-test-1234567890" },
      payload: body(),
    });

    expect(response.statusCode).toBe(502);
  });
});

describe("GET /api/health", () => {
  it("responde ok", async () => {
    const app = buildServer({ env: { NODE_ENV: "test" } });
    const response = await app.inject({ method: "GET", url: "/api/health" });

    expect(response.statusCode).toBe(200);
    expect((response.json() as { status: string }).status).toBe("ok");
  });
});
