import type { z } from "zod";

import { HttpError } from "./errors.js";

/** Valida una entrada contra un esquema Zod y tira 400 con los issues legibles. */
export function parseInput<T extends z.ZodType>(
  schema: T,
  input: unknown,
  message = "Datos inválidos",
): z.infer<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(
      400,
      message,
      parsed.error.issues.map((issue) => issue.message),
    );
  }
  return parsed.data;
}
