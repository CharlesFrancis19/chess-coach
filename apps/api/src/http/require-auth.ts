import type { FastifyReply, FastifyRequest } from "fastify";

import type { Database } from "../db/client.js";
import { loadSessionFromRequest, type SessionUser } from "./session.js";

/** Carga la sesión o responde 401. Devuelve null si ya respondió. */
export async function requireUser(
  db: Database,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<SessionUser | null> {
  const session = await loadSessionFromRequest(db, request);
  if (!session) {
    void reply.code(401).send({ error: "Sesión inválida" });
    return null;
  }
  return session;
}
