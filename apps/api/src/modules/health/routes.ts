import { sql } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";

import type { AppConfig } from "../../config.js";
import type { Database } from "../../db/client.js";

export interface HealthRoutesOptions {
  config: AppConfig;
  db?: Database;
}

export const healthRoutes: FastifyPluginAsync<HealthRoutesOptions> = async (app, options) => {
  app.get("/api/health", async () => {
    let database = "not-configured";

    if (options.db) {
      try {
        await options.db.execute(sql`select 1`);
        database = "ok";
      } catch {
        database = "error";
      }
    }

    return {
      status: database === "error" ? "degraded" : "ok",
      service: "chess-coach-api",
      coach: {
        mode: options.config.coach.mode,
      },
      database,
    };
  });
};
