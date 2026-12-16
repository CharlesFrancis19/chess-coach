import { and, desc, eq, lt, ne, notInArray } from "drizzle-orm";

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

const userColumns = {
  id: users.id,
  email: users.email,
  passwordHash: users.passwordHash,
  failedLoginCount: users.failedLoginCount,
  lockedUntil: users.lockedUntil,
  createdAt: users.createdAt,
};

export async function findUserByEmail(db: Database, email: string): Promise<UserRow | null> {
  const [row] = await db.select(userColumns).from(users).where(eq(users.email, email)).limit(1);
  return row ?? null;
}

export async function findUserById(db: Database, userId: string): Promise<UserRow | null> {
  const [row] = await db.select(userColumns).from(users).where(eq(users.id, userId)).limit(1);
  return row ?? null;
}

/**
 * Inserta el usuario si el email está libre. Devuelve null si otro request lo
 * creó primero, evitando que una carrera termine en un 500 por unique violation.
 */
export async function createUser(
  db: Database,
  email: string,
  passwordHash: string,
): Promise<{ id: string; email: string; createdAt: Date } | null> {
  const [row] = await db
    .insert(users)
    .values({ email, passwordHash })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id, email: users.email, createdAt: users.createdAt });

  return row ?? null;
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

/**
 * Resuelve la cuenta para un login OAuth en una sola transacción: reutiliza el
 * vínculo existente, vincula por email o crea el usuario. Los `onConflictDoNothing`
 * cubren carreras entre dos callbacks simultáneos del mismo perfil.
 */
export async function resolveOauthUser(
  db: Database,
  provider: string,
  providerAccountId: string,
  email: string,
): Promise<{ id: string; email: string; createdAt: Date }> {
  return db.transaction(async (tx) => {
    const [linked] = await tx
      .select({ userId: oauthAccounts.userId })
      .from(oauthAccounts)
      .where(
        and(
          eq(oauthAccounts.provider, provider),
          eq(oauthAccounts.providerAccountId, providerAccountId),
        ),
      )
      .limit(1);

    if (linked) {
      const [user] = await tx
        .select({ id: users.id, email: users.email, createdAt: users.createdAt })
        .from(users)
        .where(eq(users.id, linked.userId))
        .limit(1);
      if (!user) {
        throw new Error("La cuenta vinculada no existe");
      }
      return user;
    }

    let [user] = await tx
      .select({ id: users.id, email: users.email, createdAt: users.createdAt })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user) {
      const [created] = await tx
        .insert(users)
        .values({ email, emailVerifiedAt: new Date() })
        .onConflictDoNothing({ target: users.email })
        .returning({ id: users.id, email: users.email, createdAt: users.createdAt });

      if (created) {
        user = created;
      } else {
        [user] = await tx
          .select({ id: users.id, email: users.email, createdAt: users.createdAt })
          .from(users)
          .where(eq(users.email, email))
          .limit(1);
        if (!user) {
          throw new Error("No se pudo crear el usuario");
        }
      }
    }

    await tx
      .insert(oauthAccounts)
      .values({ userId: user.id, provider, providerAccountId })
      .onConflictDoNothing();

    return user;
  });
}

export interface CreateSessionInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  userAgent?: string;
  ipHash?: string;
}

/**
 * Crea la sesión, limpia las vencidas y recorta las más viejas del usuario
 * (máximo 20) en una única transacción. El recorte es una sola query.
 */
export async function createSessionAndTrim(
  db: Database,
  input: CreateSessionInput,
  limit = 20,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(sessions).where(lt(sessions.expiresAt, new Date()));

    const [row] = await tx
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

    const kept = tx
      .select({ id: sessions.id })
      .from(sessions)
      .where(eq(sessions.userId, input.userId))
      .orderBy(desc(sessions.createdAt), desc(sessions.id))
      .limit(limit);

    await tx
      .delete(sessions)
      .where(and(eq(sessions.userId, input.userId), notInArray(sessions.id, kept)));
  });
}

export async function deleteSession(db: Database, sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}

export async function deleteUserSessions(db: Database, userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

/** Cambia la contraseña, resetea bloqueos y revoca las demás sesiones en una transacción. */
export async function updatePasswordAndRevokeOtherSessions(
  db: Database,
  userId: string,
  passwordHash: string,
  keepSessionId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        passwordHash,
        failedLoginCount: 0,
        lockedUntil: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));

    await tx
      .delete(sessions)
      .where(and(eq(sessions.userId, userId), ne(sessions.id, keepSessionId)));
  });
}
