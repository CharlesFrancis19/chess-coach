import { and, desc, eq, lt, ne } from "drizzle-orm";

import type { Database } from "../../db/client.js";
import { oauthAccounts, sessions, users } from "../../db/schema.js";

export interface UserRow {
  id: string;
  email: string;
  passwordHash: string | null;
  failedLoginCount: number;
  lockedUntil: Date | null;
  createdAt: Date;
}

export async function findUserByEmail(db: Database, email: string): Promise<UserRow | null> {
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      passwordHash: users.passwordHash,
      failedLoginCount: users.failedLoginCount,
      lockedUntil: users.lockedUntil,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  return row ?? null;
}

export async function findUserById(db: Database, userId: string): Promise<UserRow | null> {
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      passwordHash: users.passwordHash,
      failedLoginCount: users.failedLoginCount,
      lockedUntil: users.lockedUntil,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  return row ?? null;
}

export async function createOauthUser(
  db: Database,
  email: string,
): Promise<{ id: string; email: string; createdAt: Date }> {
  const [row] = await db
    .insert(users)
    .values({ email, emailVerifiedAt: new Date() })
    .returning({ id: users.id, email: users.email, createdAt: users.createdAt });

  if (!row) {
    throw new Error("No se pudo crear el usuario");
  }

  return row;
}

export async function findOauthAccount(
  db: Database,
  provider: string,
  providerAccountId: string,
): Promise<{ userId: string } | null> {
  const [row] = await db
    .select({ userId: oauthAccounts.userId })
    .from(oauthAccounts)
    .where(
      and(
        eq(oauthAccounts.provider, provider),
        eq(oauthAccounts.providerAccountId, providerAccountId),
      ),
    )
    .limit(1);

  return row ?? null;
}

export async function linkOauthAccount(
  db: Database,
  userId: string,
  provider: string,
  providerAccountId: string,
): Promise<void> {
  await db
    .insert(oauthAccounts)
    .values({ userId, provider, providerAccountId })
    .onConflictDoNothing();
}

export async function createUser(
  db: Database,
  email: string,
  passwordHash: string,
): Promise<{ id: string; email: string; createdAt: Date }> {
  const [row] = await db
    .insert(users)
    .values({ email, passwordHash })
    .returning({ id: users.id, email: users.email, createdAt: users.createdAt });

  if (!row) {
    throw new Error("No se pudo crear el usuario");
  }

  return row;
}

export async function registerLoginFailure(
  db: Database,
  userId: string,
  failedLoginCount: number,
  lockedUntil: Date | null,
): Promise<void> {
  await db
    .update(users)
    .set({ failedLoginCount, lockedUntil, updatedAt: new Date() })
    .where(eq(users.id, userId));
}

export async function resetLoginFailures(db: Database, userId: string): Promise<void> {
  await db
    .update(users)
    .set({ failedLoginCount: 0, lockedUntil: null, updatedAt: new Date() })
    .where(eq(users.id, userId));
}

export async function updatePassword(
  db: Database,
  userId: string,
  passwordHash: string,
): Promise<void> {
  await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, userId));
}

export interface CreateSessionInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  userAgent?: string;
  ipHash?: string;
}

export async function createSession(db: Database, input: CreateSessionInput): Promise<string> {
  const [row] = await db
    .insert(sessions)
    .values({
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      ...(input.userAgent ? { userAgent: input.userAgent.slice(0, 255) } : {}),
      ...(input.ipHash ? { ipHash: input.ipHash } : {}),
    })
    .returning({ id: sessions.id });

  if (!row) {
    throw new Error("No se pudo crear la sesión");
  }

  return row.id;
}

/** Mantiene como máximo `limit` sesiones por usuario, descartando las más viejas. */
export async function trimSessions(db: Database, userId: string, limit = 20): Promise<void> {
  const stale = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(eq(sessions.userId, userId))
    .orderBy(desc(sessions.createdAt))
    .offset(limit);

  for (const session of stale) {
    await db.delete(sessions).where(eq(sessions.id, session.id));
  }
}

export async function deleteSession(db: Database, sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}

export async function deleteOtherSessions(
  db: Database,
  userId: string,
  keepSessionId: string,
): Promise<void> {
  await db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.id, keepSessionId)));
}

export async function deleteUserSessions(db: Database, userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export async function deleteExpiredSessions(db: Database): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}
