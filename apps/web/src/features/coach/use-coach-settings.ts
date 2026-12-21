import { useEffect, useState } from "react";

import { useAuth } from "../auth/auth-context";
import { secretRepository } from "../../shared/db";
import { pullSettings, pushSettings } from "../../shared/games-api";

const KEYS = {
  provider: "coach.provider",
  model: "coach.model",
  reasoning: "coach.reasoning",
} as const;

export const DEFAULT_COACH_SETTINGS = {
  provider: "deepseek",
  model: "deepseek-v4-flash",
  reasoning: "medium",
} as const;

export interface CoachSettingsValue {
  provider: string;
  model: string;
  reasoning: string;
  setProvider: (value: string) => void;
  setModel: (value: string) => void;
  setReasoning: (value: string) => void;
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

      if (storedProvider) setProvider(storedProvider);
      if (storedModel) setModel(storedModel);
      if (storedReasoning) setReasoning(storedReasoning);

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

    void secretRepository.set(KEYS.provider, provider);
    void secretRepository.set(KEYS.model, model);
    void secretRepository.set(KEYS.reasoning, reasoning);

    if (!user) {
      return;
    }

    const timer = setTimeout(() => {
      void pushSettings({ provider, model, reasoning }).catch(() => undefined);
    }, 600);

    return () => clearTimeout(timer);
  }, [provider, model, reasoning, user, hydrated]);

  return { provider, model, reasoning, setProvider, setModel, setReasoning };
}
