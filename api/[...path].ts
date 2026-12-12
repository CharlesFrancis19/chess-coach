import type { IncomingMessage, ServerResponse } from "node:http";

import { createDatabase } from "../apps/api/src/db/client.js";
import { buildServer } from "../apps/api/src/server.js";

const databaseUrl = process.env.DATABASE_URL;
const database = databaseUrl ? createDatabase(databaseUrl) : null;
const app = buildServer(database ? { db: database.db } : {});
let ready: PromiseLike<unknown> | undefined;

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  ready ??= app.ready();
  await ready;
  app.server.emit("request", request, response);
}
