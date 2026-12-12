import type { IncomingMessage, ServerResponse } from "node:http";

import { buildServer } from "../apps/api/src/server.js";

const app = buildServer();
let ready: PromiseLike<unknown> | undefined;

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  ready ??= app.ready();
  await ready;
  app.server.emit("request", request, response);
}
