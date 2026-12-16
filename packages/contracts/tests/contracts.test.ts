import type { GameReport, PlyAnalysis } from "@hearty22/chess-core";
import { describe, expect, it } from "vitest";

import {
  authResponseSchema,
  changePasswordSchema,
  coachAnswerSchema,
  coachConfigSchema,
  coachReportSchema,
  coachRequestSchema,
  coachResponseSchema,
  coachSettingsSchema,
  credentialsSchema,
  DEFAULT_COACH_SETTINGS,
  gameInputSchema,
  gameReportResponseSchema,
  gameReportSchema,
  gamesResponseSchema,
  sessionResponseSchema,
} from "../src/index.js";

const GAME_ID = "3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e6f";

function ply(index: number, overrides: Partial<PlyAnalysis> = {}): PlyAnalysis {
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

function report(plyCount = 3): GameReport {
  return {
    version: 1,
    engine: { name: "stockfish-19-lite", version: "19.0.2", depth: 12 },
    game: { headers: {}, result: "0-1", plies: plyCount },
    plies: Array.from({ length: plyCount }, (_, index) => ply(index)),
    metrics: {
      white: { accuracy: 80, acpl: 20, moves: 2 },
      black: { accuracy: 60, acpl: 50, moves: 1 },
    },
    weaknesses: [],
    generatedAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("report", () => {
  it("acepta un reporte v1 completo y es asignable a GameReport", () => {
    const parsed: GameReport = gameReportSchema.parse(report());
    expect(parsed.plies).toHaveLength(3);
  });

  it("acepta un reporte sin jugadas para partidas vacías", () => {
    expect(gameReportSchema.safeParse(report(0)).success).toBe(true);
  });

  it("rechaza un reporte incompleto", () => {
    const result = gameReportSchema.safeParse({
      version: 1,
      engine: { name: "stockfish", version: "19", depth: 12 },
      game: { headers: {}, result: "*", plies: 1 },
      plies: [{ ply: 0, san: "e4" }],
      metrics: {},
      weaknesses: [],
      generatedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(result.success).toBe(false);
  });

  it("rechaza una versión desconocida", () => {
    expect(gameReportSchema.safeParse({ ...report(), version: 2 }).success).toBe(false);
  });

  it("el reporte del coach exige entre 1 y 200 plies", () => {
    expect(coachReportSchema.safeParse(report(0)).success).toBe(false);
    expect(coachReportSchema.safeParse(report(200)).success).toBe(true);
    expect(coachReportSchema.safeParse(report(201)).success).toBe(false);
  });
});

describe("coach", () => {
  it("valida request y respuesta", () => {
    const request = coachRequestSchema.parse({
      provider: "deepseek",
      model: "deepseek-v4-flash",
      reasoning: "medium",
      report: report(),
      plies: [1],
    });
    expect(request.language).toBe("es");

    const answer = {
      summary: "Perdiste material.",
      claims: [{ id: "c1", text: "La jugada 2 fue un error.", plies: [1] }],
    };
    expect(coachAnswerSchema.safeParse(answer).success).toBe(true);
    expect(
      coachResponseSchema.safeParse({
        answer,
        check: { ok: true, invalidPlies: [], claimsWithoutEvidence: [], validPlies: [1] },
        retried: false,
        provider: "deepseek",
        model: "deepseek-v4-flash",
        reasoning: "medium",
      }).success,
    ).toBe(true);
  });

  it("rechaza proveedores y citas inválidas", () => {
    expect(
      coachRequestSchema.safeParse({
        provider: "mistral",
        model: "x",
        reasoning: "medium",
        report: report(),
        plies: [1],
      }).success,
    ).toBe(false);

    expect(
      coachAnswerSchema.safeParse({
        summary: "x",
        claims: [{ id: "c1", text: "x", plies: [] }],
      }).success,
    ).toBe(false);
  });

  it("valida la configuración pública del coach", () => {
    const config = coachConfigSchema.parse({
      mode: "byok",
      providers: [
        {
          id: "deepseek",
          label: "DeepSeek",
          hint: "Rápido",
          models: [{ id: "deepseek-v4-flash", label: "V4 Flash", recommended: true }],
          reasoning: ["low", "medium", "high"],
        },
      ],
      reasoning: ["low", "medium", "high"],
      auth: { github: false },
      limits: { question: 500, plies: 5, reportPlies: 200 },
    });
    expect(config.providers[0]?.id).toBe("deepseek");
  });
});

describe("games y settings", () => {
  it("valida la entrada de una partida", () => {
    const game = gameInputSchema.parse({
      id: GAME_ID,
      pgn: '[Event "Test"]\n\n1. e4 e5 *',
      result: "*",
      levelId: "casual",
      timeControlId: "5+0",
      playerColor: "white",
      moveCount: 2,
      createdAt: "2026-01-01T10:00:00.000Z",
      finishedAt: "2026-01-01T10:05:00.000Z",
    });
    expect(game.id).toBeTruthy();
  });

  it("rechaza ids que no son UUID y plies inválidos en la respuesta", () => {
    expect(gameInputSchema.safeParse({ id: "no-es-uuid" }).success).toBe(false);
    expect(
      gamesResponseSchema.safeParse({
        games: [{ id: GAME_ID, hasReport: "no" }],
      }).success,
    ).toBe(false);
  });

  it("valida la respuesta de reporte y settings", () => {
    const parsed = gameReportResponseSchema.parse({
      report: report(),
      engine: report().engine,
      createdAt: "2026-01-01T10:06:00.000Z",
    });
    expect(parsed.report.version).toBe(1);

    expect(coachSettingsSchema.parse(DEFAULT_COACH_SETTINGS).provider).toBe("deepseek");
    expect(
      coachSettingsSchema.safeParse({ provider: "otro", model: "x", reasoning: "medium" }).success,
    ).toBe(false);
  });
});

describe("auth", () => {
  it("normaliza el email y valida la contraseña", () => {
    const parsed = credentialsSchema.parse({
      email: "  Ana@Example.COM ",
      password: "contraseña-larga-1",
    });
    expect(parsed.email).toBe("ana@example.com");
    expect(
      credentialsSchema.safeParse({ email: "ana@example.com", password: "corta" }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "actual-12345",
        newPassword: "nueva-clave-123",
      }).success,
    ).toBe(true);
  });

  it("valida las respuestas de sesión", () => {
    const user = {
      id: GAME_ID,
      email: "ana@example.com",
      createdAt: "2026-01-01T00:00:00.000Z",
    };
    expect(authResponseSchema.parse({ user }).user.email).toBe("ana@example.com");
    expect(sessionResponseSchema.parse({ user: null }).user).toBeNull();
    expect(sessionResponseSchema.parse({ user, csrfToken: "abc" }).csrfToken).toBe("abc");
  });
});
