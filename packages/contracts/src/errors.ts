import { z } from "zod";

export const apiErrorSchema = z.object({
  error: z.string(),
  issues: z.array(z.string()).optional(),
});

export type ApiErrorPayload = z.infer<typeof apiErrorSchema>;
