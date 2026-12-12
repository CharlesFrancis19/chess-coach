import type { Database } from "../../db/client.js";
import { SESSION_TTL_MS } from "../../http/cookies.js";
import { hashToken, newToken } from "../../http/session.js";
import {
  createSession,
  createUser,
  deleteOtherSessions,
  deleteSession,
  deleteUserSessions,
  findUserByEmail,
  findUserById,
  registerLoginFailure,
  resetLoginFailures,
  trimSessions,
  updatePassword,
} from "./repository.js";
import {
  hashPassword,
  LOCKOUT_MS,
  MAX_FAILED_LOGINS,
  verifyPassword,
  wastePasswordTime,
} from "./password.js";

export interface PublicUser {
  id: string;
  email: string;
  createdAt: string;
}

export interface AuthSuccess {
  ok: true;
  user: PublicUser;
  sessionToken: string;
  csrfToken: string;
}

export type AuthFailureReason = "conflict" | "invalid" | "unauthenticated";

export interface AuthFailure {
  ok: false;
  reason: AuthFailureReason;
}

export type AuthResult = AuthSuccess | AuthFailure;

function publicUser(user: { id: string; email: string; createdAt: Date }): PublicUser {
  return { id: user.id, email: user.email, createdAt: user.createdAt.toISOString() };
}

async function issueSession(
  db: Database,
  user: { id: string; email: string; createdAt: Date },
  userAgent?: string,
): Promise<AuthSuccess> {
  const sessionToken = newToken();
  const csrfToken = newToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await createSession(db, {
    userId: user.id,
    tokenHash: hashToken(sessionToken),
    expiresAt,
    ...(userAgent ? { userAgent } : {}),
  });
  await trimSessions(db, user.id);

  return { ok: true, user: publicUser(user), sessionToken, csrfToken };
}

export async function register(
  db: Database,
  input: { email: string; password: string },
  userAgent?: string,
): Promise<AuthResult> {
  const existing = await findUserByEmail(db, input.email);
  if (existing) {
    // Mismo costo que un alta real para no filtrar por tiempo si el email existe.
    await hashPassword(input.password);
    return { ok: false, reason: "conflict" };
  }

  const passwordHash = await hashPassword(input.password);
  const user = await createUser(db, input.email, passwordHash);
  return issueSession(db, user, userAgent);
}

export async function login(
  db: Database,
  input: { email: string; password: string },
  userAgent?: string,
): Promise<AuthResult> {
  const user = await findUserByEmail(db, input.email);

  if (!user || !user.passwordHash) {
    await wastePasswordTime(input.password);
    return { ok: false, reason: "invalid" };
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    await wastePasswordTime(input.password);
    return { ok: false, reason: "invalid" };
  }

  const valid = await verifyPassword(user.passwordHash, input.password);

  if (!valid) {
    const failedLoginCount = user.failedLoginCount + 1;
    const lockedUntil =
      failedLoginCount >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCKOUT_MS) : null;
    await registerLoginFailure(db, user.id, failedLoginCount, lockedUntil);
    return { ok: false, reason: "invalid" };
  }

  await resetLoginFailures(db, user.id);
  return issueSession(db, user, userAgent);
}

export async function changePassword(
  db: Database,
  input: { userId: string; sessionId: string; currentPassword: string; newPassword: string },
): Promise<{ ok: true } | AuthFailure> {
  const user = await findUserById(db, input.userId);
  if (!user?.passwordHash) {
    return { ok: false, reason: "unauthenticated" };
  }

  const valid = await verifyPassword(user.passwordHash, input.currentPassword);
  if (!valid) {
    return { ok: false, reason: "invalid" };
  }

  await updatePassword(db, user.id, await hashPassword(input.newPassword));
  await resetLoginFailures(db, user.id);
  await deleteOtherSessions(db, user.id, input.sessionId);
  return { ok: true };
}

export async function revokeSession(db: Database, sessionId: string): Promise<void> {
  await deleteSession(db, sessionId);
}

export async function revokeAllSessions(db: Database, userId: string): Promise<void> {
  await deleteUserSessions(db, userId);
}
