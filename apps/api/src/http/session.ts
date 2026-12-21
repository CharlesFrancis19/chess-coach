import { createHash, randomBytes } from "node:crypto";

import { and, eq, gt } from "drizzle-orm";
import type { FastifyRequest } from "fastify";

import type { Database } from "../db/client.js";
import { sessions, users } from "../db/schema.js";
import { SESSION_COOKIE } from "./cookies.js";

export interface SessionUser {
  id: string;
  email: string;
  createdAt: Date;
  sessionId: string;
}

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function loadSession(db: Database, token: string): Promise<SessionUser | null> {
  const tokenHash = hashToken(token);
  const [row] = await db
    .select({
      sessionId: sessions.id,
      userId: users.id,
      email: users.email,
      createdAt: users.createdAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
    .limit(1);

  if (!row) {
    return null;
  }

  return {
    id: row.userId,
    email: row.email,
    createdAt: row.createdAt,
    sessionId: row.sessionId,
  };
}

export async function loadSessionFromRequest(
  db: Database,
  request: FastifyRequest,
): Promise<SessionUser | null> {
  const token = request.cookies[SESSION_COOKIE];
  if (!token) {
    return null;
  }

  return loadSession(db, token);
}

export async function touchSession(db: Database, sessionId: string): Promise<void> {
  await db.update(sessions).set({ lastUsedAt: new Date() }).where(eq(sessions.id, sessionId));
}
