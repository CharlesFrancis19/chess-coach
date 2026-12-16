import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createDatabase, type DatabaseHandle } from "../src/db/client.js";
import { buildServer } from "../src/server.js";

const url = process.env.DATABASE_URL;
const suite = url ? describe : describe.skip;

const ORIGIN = "http://localhost:5173";
const PASSWORD = "contraseña-larga-1";

function jarFrom(response: LightMyRequestResponse): Record<string, string> {
  const header = response.headers["set-cookie"];
  const list = Array.isArray(header) ? header : header ? [header] : [];
  const jar: Record<string, string> = {};

  for (const cookie of list) {
    const [pair] = cookie.split(";");
    if (!pair) continue;
    const index = pair.indexOf("=");
    jar[pair.slice(0, index)] = pair.slice(index + 1);
  }

  return jar;
}

function cookies(jar: Record<string, string>): string {
  return Object.entries(jar)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

suite("games y settings", () => {
  const handle: DatabaseHandle = createDatabase(url ?? "");
  let app: FastifyInstance;

  beforeAll(async () => {
    await migrate(handle.db, { migrationsFolder: "drizzle" });
    app = buildServer({ db: handle.db, env: { NODE_ENV: "test", WEB_ORIGIN: ORIGIN } });
    await app.ready();
  });

  beforeEach(async () => {
    await handle.db.execute(sql`truncate table users cascade`);
  });

  afterAll(async () => {
    await app?.close();
    await handle.close();
  });

  async function account(email: string) {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: { origin: ORIGIN },
      payload: { email, password: PASSWORD },
    });
    const jar = jarFrom(response);
    return { cookie: cookies(jar), csrf: jar["cc_csrf"] ?? "" };
  }

  function gameBody(id: string) {
    return {
      id,
      pgn: '[Event "Test"]\n\n1. e4 e5 *',
      result: "*",
      levelId: "casual",
      timeControlId: "5+0",
      playerColor: "white",
      moveCount: 2,
      createdAt: "2026-01-01T10:00:00.000Z",
      finishedAt: "2026-01-01T10:05:00.000Z",
    };
  }

  function report() {
    return {
      version: 1,
      engine: { name: "stockfish-19-lite", version: "19.0.2", depth: 12 },
      game: { headers: {}, result: "*", plies: 2 },
      plies: [
        {
          ply: 0,
          moveNumber: 1,
          color: "white",
          san: "e4",
          uci: "e2e4",
          fenBefore: "start",
          fenAfter: "after-e4",
          phase: "opening",
          evalBefore: 0,
          evalAfter: 10,
          cpLoss: 0,
          classification: "good",
          bestLineSan: [],
        },
        {
          ply: 1,
          moveNumber: 1,
          color: "black",
          san: "e5",
          uci: "e7e5",
          fenBefore: "after-e4",
          fenAfter: "after-e5",
          phase: "opening",
          evalBefore: 10,
          evalAfter: 10,
          cpLoss: 0,
          classification: "good",
          bestLineSan: [],
        },
      ],
      metrics: {
        white: { accuracy: 80, acpl: 20, moves: 1 },
        black: { accuracy: 80, acpl: 20, moves: 1 },
      },
      weaknesses: [],
      generatedAt: "2026-01-01T10:06:00.000Z",
    };
  }

  it("exige sesión", async () => {
    const response = await app.inject({ method: "GET", url: "/api/games" });
    expect(response.statusCode).toBe(401);
  });

  it("guarda, lista y adjunta el reporte", async () => {
    const ana = await account("ana@example.com");
    const id = crypto.randomUUID();

    const created = await app.inject({
      method: "POST",
      url: "/api/games",
      headers: { cookie: ana.cookie, origin: ORIGIN, "x-csrf-token": ana.csrf },
      payload: gameBody(id),
    });
    expect(created.statusCode).toBe(201);

    const listed = await app.inject({
      method: "GET",
      url: "/api/games",
      headers: { cookie: ana.cookie },
    });
    expect(listed.json().games).toHaveLength(1);
    expect(listed.json().games[0]).toMatchObject({ id, hasReport: false });

    const saved = await app.inject({
      method: "PUT",
      url: `/api/games/${id}/report`,
      headers: { cookie: ana.cookie, origin: ORIGIN, "x-csrf-token": ana.csrf },
      payload: report(),
    });
    expect(saved.statusCode).toBe(204);

    const listedAgain = await app.inject({
      method: "GET",
      url: "/api/games",
      headers: { cookie: ana.cookie },
    });
    expect(listedAgain.json().games[0].hasReport).toBe(true);

    const fetched = await app.inject({
      method: "GET",
      url: `/api/games/${id}/report`,
      headers: { cookie: ana.cookie },
    });
    expect(fetched.json().report.version).toBe(1);
    expect(fetched.json().engine.name).toBe("stockfish-19-lite");
  });

  it("es idempotente al reenviar la misma partida", async () => {
    const ana = await account("idem@example.com");
    const id = crypto.randomUUID();
    const headers = { cookie: ana.cookie, origin: ORIGIN, "x-csrf-token": ana.csrf };

    const first = await app.inject({
      method: "POST",
      url: "/api/games",
      headers,
      payload: gameBody(id),
    });
    const second = await app.inject({
      method: "POST",
      url: "/api/games",
      headers,
      payload: gameBody(id),
    });

    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(201);
    expect(second.json().game.id).toBe(id);
  });

  it("aísla las partidas entre usuarios", async () => {
    const ana = await account("ana@example.com");
    const beto = await account("beto@example.com");
    const id = crypto.randomUUID();

    await app.inject({
      method: "POST",
      url: "/api/games",
      headers: { cookie: ana.cookie, origin: ORIGIN, "x-csrf-token": ana.csrf },
      payload: gameBody(id),
    });

    const other = await app.inject({
      method: "GET",
      url: `/api/games/${id}`,
      headers: { cookie: beto.cookie },
    });
    expect(other.statusCode).toBe(404);

    const otherReport = await app.inject({
      method: "PUT",
      url: `/api/games/${id}/report`,
      headers: { cookie: beto.cookie, origin: ORIGIN, "x-csrf-token": beto.csrf },
      payload: report(),
    });
    expect(otherReport.statusCode).toBe(404);

    const otherList = await app.inject({
      method: "GET",
      url: "/api/games",
      headers: { cookie: beto.cookie },
    });
    expect(otherList.json().games).toHaveLength(0);
  });

  it("rechaza escrituras sin CSRF", async () => {
    const ana = await account("csrf@example.com");
    const response = await app.inject({
      method: "POST",
      url: "/api/games",
      headers: { cookie: ana.cookie, origin: ORIGIN },
      payload: gameBody(crypto.randomUUID()),
    });

    expect(response.statusCode).toBe(403);
  });

  it("valida el cuerpo de la partida", async () => {
    const ana = await account("invalid@example.com");
    const response = await app.inject({
      method: "POST",
      url: "/api/games",
      headers: { cookie: ana.cookie, origin: ORIGIN, "x-csrf-token": ana.csrf },
      payload: { id: "no-es-uuid" },
    });

    expect(response.statusCode).toBe(400);
  });

  it("lee y actualiza los settings del coach", async () => {
    const ana = await account("settings@example.com");
    const beto = await account("otro@example.com");

    const defaults = await app.inject({
      method: "GET",
      url: "/api/settings",
      headers: { cookie: ana.cookie },
    });
    expect(defaults.json().settings).toEqual({
      provider: "deepseek",
      model: "deepseek-v4-flash",
      reasoning: "medium",
    });

    const updated = await app.inject({
      method: "PUT",
      url: "/api/settings",
      headers: { cookie: ana.cookie, origin: ORIGIN, "x-csrf-token": ana.csrf },
      payload: { provider: "openai", model: "gpt-5.1", reasoning: "high" },
    });
    expect(updated.statusCode).toBe(200);

    const anaAgain = await app.inject({
      method: "GET",
      url: "/api/settings",
      headers: { cookie: ana.cookie },
    });
    expect(anaAgain.json().settings.provider).toBe("openai");

    const betoDefaults = await app.inject({
      method: "GET",
      url: "/api/settings",
      headers: { cookie: beto.cookie },
    });
    expect(betoDefaults.json().settings.provider).toBe("deepseek");
  });

  it("rechaza un reporte malformado sin guardarlo", async () => {
    const ana = await account("report-invalid@example.com");
    const id = crypto.randomUUID();
    const headers = { cookie: ana.cookie, origin: ORIGIN, "x-csrf-token": ana.csrf };

    await app.inject({ method: "POST", url: "/api/games", headers, payload: gameBody(id) });
    const invalid = await app.inject({
      method: "PUT",
      url: `/api/games/${id}/report`,
      headers,
      payload: { version: 1, engine: { name: "x", version: "1", depth: 12 }, plies: [] },
    });
    expect(invalid.statusCode).toBe(400);

    const listed = await app.inject({
      method: "GET",
      url: "/api/games",
      headers: { cookie: ana.cookie },
    });
    expect(listed.json().games[0].hasReport).toBe(false);
  });

  it("responde 404 y no 500 con ids inválidos", async () => {
    const ana = await account("badid@example.com");
    const headers = { cookie: ana.cookie, origin: ORIGIN, "x-csrf-token": ana.csrf };

    const get = await app.inject({
      method: "GET",
      url: "/api/games/no-es-uuid",
      headers: { cookie: ana.cookie },
    });
    expect(get.statusCode).toBe(404);

    const put = await app.inject({
      method: "PUT",
      url: "/api/games/no-es-uuid/report",
      headers,
      payload: report(),
    });
    expect(put.statusCode).toBe(404);
  });

  it("inserta de forma concurrente el mismo id sin 500", async () => {
    const ana = await account("race@example.com");
    const id = crypto.randomUUID();
    const headers = { cookie: ana.cookie, origin: ORIGIN, "x-csrf-token": ana.csrf };

    const responses = await Promise.all([
      app.inject({ method: "POST", url: "/api/games", headers, payload: gameBody(id) }),
      app.inject({ method: "POST", url: "/api/games", headers, payload: gameBody(id) }),
    ]);

    expect(responses.map((response) => response.statusCode).sort()).toEqual([201, 201]);
  });

  it("rechaza settings con proveedor fuera del contrato", async () => {
    const ana = await account("badsettings@example.com");
    const response = await app.inject({
      method: "PUT",
      url: "/api/settings",
      headers: { cookie: ana.cookie, origin: ORIGIN, "x-csrf-token": ana.csrf },
      payload: { provider: "otro", model: "x", reasoning: "medium" },
    });
    expect(response.statusCode).toBe(400);
  });
});
