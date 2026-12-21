import type { IncomingMessage, ServerResponse } from "node:http";

import { createDatabase } from "../apps/api/src/db/client.js";
import { buildServer } from "../apps/api/src/server.js";

const databaseUrl = process.env.DATABASE_URL;
const database = databaseUrl ? createDatabase(databaseUrl) : null;
const app = buildServer(database ? { db: database.db } : {});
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
