import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";

import { createAiGenerator, type CoachGenerator } from "./coach/generate.js";
import { coachRoutes } from "./routes/coach.js";
import { configRoutes } from "./routes/config.js";
import { healthRoutes } from "./routes/health.js";

export interface BuildServerOptions {
  generate?: CoachGenerator;
  env?: NodeJS.ProcessEnv;
}

const DEFAULT_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:8080"];

function parseOrigins(env: NodeJS.ProcessEnv): string[] {
  const configured = env.WEB_ORIGIN?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return configured && configured.length > 0 ? configured : DEFAULT_ORIGINS;
}

export function buildServer(options: BuildServerOptions = {}): FastifyInstance {
  const env = options.env ?? process.env;
  const generate = options.generate ?? createAiGenerator();

  const app = Fastify({
    logger:
      env.NODE_ENV === "test"
        ? false
        : {
            redact: ['req.headers["x-coach-key"]', 'req.headers["authorization"]'],
          },
    bodyLimit: 512 * 1024,
  });

  void app.register(cors, {
    origin: parseOrigins(env),
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["content-type", "x-coach-key"],
  });

  void app.register(rateLimit, {
    max: 30,
    timeWindow: "1 minute",
  });

  void app.register(healthRoutes, { env });
  void app.register(configRoutes, { env });
  void app.register(coachRoutes, { env, generate });

  return app;
}
