import {
  coachSettingsSchema,
  DEFAULT_COACH_SETTINGS,
  type CoachSettings,
} from "@hearty22/chess-contracts";
import { eq } from "drizzle-orm";

import type { Database } from "../../db/client.js";
import { userSettings } from "../../db/schema.js";

export async function getSettings(db: Database, userId: string): Promise<CoachSettings> {
  const [row] = await db
    .select({
      provider: userSettings.provider,
      model: userSettings.model,
      reasoning: userSettings.reasoning,
    })
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);

  if (!row) {
    return { ...DEFAULT_COACH_SETTINGS };
  }

  const parsed = coachSettingsSchema.safeParse(row);
  return parsed.success ? parsed.data : { ...DEFAULT_COACH_SETTINGS };
}

export async function saveSettings(
  db: Database,
  userId: string,
  settings: CoachSettings,
): Promise<CoachSettings> {
  const [row] = await db
    .insert(userSettings)
    .values({ userId, ...settings })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: { ...settings, updatedAt: new Date() },
    })
    .returning({
      provider: userSettings.provider,
      model: userSettings.model,
      reasoning: userSettings.reasoning,
    });

  return coachSettingsSchema.parse(row ?? settings);
}
