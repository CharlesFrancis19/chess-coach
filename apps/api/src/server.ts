import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";

import { loadConfig, type AppConfig } from "./config.js";
import type { Database } from "./db/client.js";
import { registerErrorHandlers } from "./http/errors.js";
import { githubRoutes } from "./modules/auth/github-routes.js";
import type { GithubClient } from "./modules/auth/github.js";
import { authRoutes } from "./modules/auth/routes.js";
import { createAiGenerator, type CoachGenerator } from "./modules/coach/generate.js";
import { coachRoutes } from "./modules/coach/routes.js";
import { configRoutes } from "./modules/config/routes.js";
import { gamesRoutes } from "./modules/games/routes.js";
import { healthRoutes } from "./modules/health/routes.js";
import { settingsRoutes } from "./modules/settings/routes.js";

export interface BuildServerOptions {
  generate?: CoachGenerator;
  env?: NodeJS.ProcessEnv;
  config?: AppConfig;
  db?: Database;
  github?: GithubClient;
  /** Por defecto se desactiva en tests para no compartir el contador entre casos. */
  rateLimit?: boolean;
}

function corsOrigin(config: AppConfig): string[] | boolean {
  if (config.webOrigins.length > 0) {
    return config.webOrigins;
  }
  // En producción sin WEB_ORIGIN no se habilita CORS; en desarrollo queda abierto.
  return !config.isProduction;
}

export function buildServer(options: BuildServerOptions = {}): FastifyInstance {
  const config = options.config ?? loadConfig(options.env ?? process.env);
  const generate = options.generate ?? createAiGenerator();
  const dbOptions = options.db ? { db: options.db } : {};

  const app = Fastify({
    logger:
      config.nodeEnv === "test"
        ? false
        : {
            redact: [
              'req.headers["x-coach-key"]',
              'req.headers["authorization"]',
              'req.headers["cookie"]',
              'req.headers["x-csrf-token"]',
            ],
          },
    bodyLimit: 512 * 1024,
    trustProxy: config.trustProxy,
  });

  registerErrorHandlers(app);

  void app.register(cookie);

  void app.register(cors, {
    origin: corsOrigin(config),
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["content-type", "x-coach-key", "x-csrf-token"],
  });

  const rateLimitEnabled = options.rateLimit ?? config.nodeEnv !== "test";
  if (rateLimitEnabled) {
    void app.register(rateLimit, {
      max: 30,
      timeWindow: "1 minute",
    });
  }

  void app.register(healthRoutes, { config, ...dbOptions });
  void app.register(configRoutes, { config });
  void app.register(settingsRoutes, { config, ...dbOptions });
  void app.register(gamesRoutes, { config, ...dbOptions });
  void app.register(coachRoutes, { config, generate });
  void app.register(authRoutes, { config, ...dbOptions });
  void app.register(githubRoutes, {
    config,
    ...dbOptions,
    ...(options.github ? { github: options.github } : {}),
  });

  return app;
}
