import { hash, verify } from "@node-rs/argon2";

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@hearty22/chess-contracts";

export { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH };

/** Parámetros OWASP para argon2id: 19 MiB, 2 pasadas, 1 hilo. */
const OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
} as const;

/** Hash de una contraseña descartable: iguala el costo cuando el email no existe. */
const DUMMY_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$61LEGVqo5wfiMb7bKgLv9A$4vJLQZDrrVZkAjm3sGXPqPYwLzTpYuVGj0bXpD8d+PY";

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return verify(passwordHash, password, OPTIONS);
}

export async function wastePasswordTime(password: string): Promise<void> {
  await verify(DUMMY_HASH, password, OPTIONS);
}

export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;
