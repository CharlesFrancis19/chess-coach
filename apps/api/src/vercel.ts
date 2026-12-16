import type { IncomingMessage, ServerResponse } from "node:http";

import { loadConfig } from "./config.js";
import { createDatabase } from "./db/client.js";
import { buildServer } from "./server.js";

const config = loadConfig();
const database = config.databaseUrl ? createDatabase(config.databaseUrl) : null;
const app = buildServer({ config, ...(database ? { db: database.db } : {}) });
let ready: PromiseLike<unknown> | undefined;

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  // Vercel reescribe /api/* a /api/index y el path original llega en el header
  // que agrega vercel.api.json. Se reconstruye antes de entregar a Fastify.
  const originalPath = request.headers["x-coach-path"];
  if (typeof originalPath === "string" && originalPath.length > 0) {
    const url = new URL(request.url ?? "/", "http://localhost");
    request.url = `/api/${originalPath}${url.search}`;
  }

  ready ??= app.ready();
  await ready;
  app.server.emit("request", request, response);
}
