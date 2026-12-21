import {
  coachSettingsSchema,
  DEFAULT_COACH_SETTINGS,
  type CoachSettings,
} from "@hearty22/chess-contracts";
import { useEffect, useState } from "react";

import { useAuth } from "../auth/auth-context";
import { secretRepository } from "../../shared/db";
import { pullSettings, pushSettings } from "../../shared/games-api";

const KEYS = {
  provider: "coach.provider",
  model: "coach.model",
  reasoning: "coach.reasoning",
} as const;

export { DEFAULT_COACH_SETTINGS };

export interface CoachSettingsValue {
  provider: string;
  model: string;
  reasoning: string;
  setProvider: (value: string) => void;
  setModel: (value: string) => void;
  setReasoning: (value: string) => void;
}

function parseSettings(input: {
  provider: string;
  model: string;
  reasoning: string;
}): CoachSettings | null {
  const parsed = coachSettingsSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

/**
 * Proveedor, modelo y razonamiento se persisten y sincronizan por usuario.
 * La API key no pasa por acá: vive en memoria en CoachKeyProvider.
 */
export function useCoachSettings(): CoachSettingsValue {
  const { user } = useAuth();
  const [provider, setProvider] = useState<string>(DEFAULT_COACH_SETTINGS.provider);
  const [model, setModel] = useState<string>(DEFAULT_COACH_SETTINGS.model);
  const [reasoning, setReasoning] = useState<string>(DEFAULT_COACH_SETTINGS.reasoning);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    setHydrated(false);

    void (async () => {
      const [storedProvider, storedModel, storedReasoning] = await Promise.all([
        secretRepository.get(KEYS.provider),
        secretRepository.get(KEYS.model),
        secretRepository.get(KEYS.reasoning),
      ]);
      if (!active) return;

      const stored = parseSettings({
        provider: storedProvider ?? DEFAULT_COACH_SETTINGS.provider,
        model: storedModel ?? DEFAULT_COACH_SETTINGS.model,
        reasoning: storedReasoning ?? DEFAULT_COACH_SETTINGS.reasoning,
      });
      if (stored) {
        setProvider(stored.provider);
        setModel(stored.model);
        setReasoning(stored.reasoning);
      }

      if (user) {
        const remote = await pullSettings().catch(() => null);
        if (active && remote) {
          setProvider(remote.provider);
          setModel(remote.model);
          setReasoning(remote.reasoning);
        }
      }

      if (active) setHydrated(true);
    })();

    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!hydrated) {
      return;
    }

    const current = parseSettings({ provider, model, reasoning });
    if (!current) {
      return;
    }

    void secretRepository.set(KEYS.provider, current.provider);
    void secretRepository.set(KEYS.model, current.model);
    void secretRepository.set(KEYS.reasoning, current.reasoning);

    if (!user) {
      return;
    }

    const timer = setTimeout(() => {
      void pushSettings(current).catch(() => undefined);
    }, 600);

    return () => clearTimeout(timer);
  }, [provider, model, reasoning, user, hydrated]);

  return { provider, model, reasoning, setProvider, setModel, setReasoning };
}
