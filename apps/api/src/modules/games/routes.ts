import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { z } from "zod";

import type { Database } from "../../db/client.js";
import { hasValidCsrfToken, isAllowedOrigin } from "../../http/csrf.js";
import { requireUser } from "../../http/require-auth.js";
import { findGame, findReport, insertGame, listGames, saveReport } from "./repository.js";

export interface GamesRoutesOptions {
  env: NodeJS.ProcessEnv;
  db?: Database;
}

const gameIdSchema = z.uuid();

const gameSchema = z.object({
  id: gameIdSchema,
  pgn: z.string().min(1).max(50_000),
  result: z.enum(["1-0", "0-1", "1/2-1/2", "*"]),
  levelId: z.string().min(1).max(32),
  timeControlId: z.string().min(1).max(32),
  playerColor: z.enum(["white", "black"]),
  moveCount: z.number().int().min(0).max(1000),
  createdAt: z.string().refine((value) => !Number.isNaN(Date.parse(value)), "Fecha inválida"),
  finishedAt: z.string().refine((value) => !Number.isNaN(Date.parse(value)), "Fecha inválida"),
});

const reportSchema = z
  .object({
    version: z.literal(1),
    engine: z.object({ name: z.string(), version: z.string(), depth: z.number() }).passthrough(),
    plies: z.array(z.unknown()).max(400),
  })
  .passthrough();

function guard(request: FastifyRequest, env: NodeJS.ProcessEnv): boolean {
  return isAllowedOrigin(request, env) && hasValidCsrfToken(request);
}

export const gamesRoutes: FastifyPluginAsync<GamesRoutesOptions> = async (app, options) => {
  const { db, env } = options;

  app.get("/api/games", async (request, reply) => {
    if (!db) return reply.code(503).send({ error: "La base no está configurada" });
    const session = await requireUser(db, request, reply);
    if (!session) return reply;

    const query = request.query as { limit?: string };
    const limit = Math.min(Number(query.limit ?? 20) || 20, 50);

    return reply.send({ games: await listGames(db, session.id, limit) });
  });

  app.post(
    "/api/games",
    { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (request, reply) => {
      if (!db) return reply.code(503).send({ error: "La base no está configurada" });
      if (!guard(request, env)) {
        return reply.code(403).send({ error: "Origen o CSRF inválido" });
      }

      const session = await requireUser(db, request, reply);
      if (!session) return reply;

      const parsed = gameSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Datos inválidos",
          issues: parsed.error.issues.map((issue) => issue.message),
        });
      }

      const result = await insertGame(db, session.id, parsed.data);
      if ("conflict" in result) {
        return reply.code(409).send({ error: "La partida ya existe" });
      }

      return reply.code(201).send({ game: result.game });
    },
  );

  app.get("/api/games/:id", async (request, reply) => {
    if (!db) return reply.code(503).send({ error: "La base no está configurada" });
    const session = await requireUser(db, request, reply);
    if (!session) return reply;

    const params = request.params as { id: string };
    const game = await findGame(db, session.id, params.id);
    if (!game) {
      return reply.code(404).send({ error: "Partida no encontrada" });
    }

    return reply.send({ game });
  });

  app.put(
    "/api/games/:id/report",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      if (!db) return reply.code(503).send({ error: "La base no está configurada" });
      if (!guard(request, env)) {
        return reply.code(403).send({ error: "Origen o CSRF inválido" });
      }

      const session = await requireUser(db, request, reply);
      if (!session) return reply;

      const params = request.params as { id: string };
      const game = await findGame(db, session.id, params.id);
      if (!game) {
        return reply.code(404).send({ error: "Partida no encontrada" });
      }

      const parsed = reportSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Reporte inválido",
          issues: parsed.error.issues.map((issue) => issue.message),
        });
      }

      await saveReport(db, game.id, parsed.data, parsed.data.engine);
      return reply.code(204).send();
    },
  );

  app.get("/api/games/:id/report", async (request, reply) => {
    if (!db) return reply.code(503).send({ error: "La base no está configurada" });
    const session = await requireUser(db, request, reply);
    if (!session) return reply;

    const params = request.params as { id: string };
    const report = await findReport(db, session.id, params.id);
    if (!report) {
      return reply.code(404).send({ error: "Reporte no encontrado" });
    }

    return reply.send(report);
  });
};
