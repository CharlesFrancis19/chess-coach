import type { FastifyRequest } from "fastify";

import type { Database } from "../db/client.js";
import { HttpError } from "./errors.js";
import { loadSessionFromRequest, type SessionUser } from "./session.js";

/** Carga la sesión o tira 401 para que lo maneje el error handler. */
export async function requireUser(db: Database, request: FastifyRequest): Promise<SessionUser> {
  const session = await loadSessionFromRequest(db, request);
  if (!session) {
    throw new HttpError(401, "Sesión inválida");
  }
  return session;
}
