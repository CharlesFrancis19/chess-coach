import { eq } from "drizzle-orm";

import type { Database } from "../../db/client.js";
import { userSettings } from "../../db/schema.js";

export interface CoachSettings {
  provider: string;
  model: string;
  reasoning: string;
}

export const DEFAULT_COACH_SETTINGS: CoachSettings = {
  provider: "deepseek",
  model: "deepseek-v4-flash",
  reasoning: "medium",
};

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

  return row ?? DEFAULT_COACH_SETTINGS;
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

  return row ?? settings;
}
