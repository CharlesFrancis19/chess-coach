import { gameIdSchema, gameInputSchema, gameReportSchema } from "@hearty22/chess-contracts";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";

import type { AppConfig } from "../../config.js";
import type { Database } from "../../db/client.js";
import { HttpError } from "../../http/errors.js";
import { assertUnsafeRequestAllowed, requireDatabase } from "../../http/guards.js";
import { requireUser } from "../../http/require-auth.js";
import { parseInput } from "../../http/validation.js";
import { findGame, findReport, insertGame, listGames, saveReport } from "./repository.js";

export interface GamesRoutesOptions {
  config: AppConfig;
  db?: Database;
}

function gameIdParam(request: FastifyRequest, message = "Partida no encontrada"): string {
  const parsed = gameIdSchema.safeParse((request.params as { id?: unknown }).id);
  if (!parsed.success) {
    throw new HttpError(404, message);
  }
  return parsed.data;
}

function listLimit(request: FastifyRequest): number {
  const raw = (request.query as { limit?: string }).limit;
  const value = Number(raw ?? 20);
  if (!Number.isFinite(value)) {
    return 20;
  }
  return Math.min(Math.max(1, Math.trunc(value)), 50);
}

export const gamesRoutes: FastifyPluginAsync<GamesRoutesOptions> = async (app, options) => {
  const { config } = options;

  app.get("/api/games", async (request, reply) => {
    const db = requireDatabase(options.db);
    const session = await requireUser(db, request);
    return reply.send({ games: await listGames(db, session.id, listLimit(request)) });
  });

  app.post(
    "/api/games",
    { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const db = requireDatabase(options.db);
      assertUnsafeRequestAllowed(request, config);
      const session = await requireUser(db, request);
      const input = parseInput(gameInputSchema, request.body);

      const result = await insertGame(db, session.id, input);
      if ("conflict" in result) {
        throw new HttpError(409, "La partida ya existe");
      }

      return reply.code(201).send({ game: result.game });
    },
  );

  app.get("/api/games/:id", async (request, reply) => {
    const db = requireDatabase(options.db);
    const session = await requireUser(db, request);
    const gameId = gameIdParam(request);

    const game = await findGame(db, session.id, gameId);
    if (!game) {
      throw new HttpError(404, "Partida no encontrada");
    }

    return reply.send({ game });
  });

  app.put(
    "/api/games/:id/report",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const db = requireDatabase(options.db);
      assertUnsafeRequestAllowed(request, config);
      const session = await requireUser(db, request);
      const gameId = gameIdParam(request);

      const game = await findGame(db, session.id, gameId);
      if (!game) {
        throw new HttpError(404, "Partida no encontrada");
      }

      const report = parseInput(gameReportSchema, request.body, "Reporte inválido");
      const saved = await saveReport(db, session.id, game.id, report, report.engine);
      if (!saved) {
        throw new HttpError(404, "Partida no encontrada");
      }

      return reply.code(204).send();
    },
  );

  app.get("/api/games/:id/report", async (request, reply) => {
    const db = requireDatabase(options.db);
    const session = await requireUser(db, request);
    const gameId = gameIdParam(request, "Reporte no encontrado");

    const report = await findReport(db, session.id, gameId);
    if (!report) {
      throw new HttpError(404, "Reporte no encontrado");
    }

    return reply.send(report);
  });
};
