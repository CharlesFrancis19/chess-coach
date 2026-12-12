import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "../auth/auth-context";
import { clearCoachKey, setCoachKey, type CoachKeys } from "./coach-key-store";

interface CoachKeyValue {
  getKey: (provider: string) => string;
  setKey: (provider: string, key: string) => void;
  clearKey: (provider: string) => void;
  clearAll: () => void;
}

const CoachKeyContext = createContext<CoachKeyValue | null>(null);

/**
 * Las API keys viven solo en memoria. No se escriben en IndexedDB,
 * localStorage ni sessionStorage. Al recargar o cerrar la pestaña se pierden.
 */
export function CoachKeyProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [keys, setKeys] = useState<CoachKeys>({});

  useEffect(() => {
    setKeys({});
  }, [userId]);

  const getKey = useCallback((provider: string) => keys[provider] ?? "", [keys]);
  const setKey = useCallback((provider: string, key: string) => {
    setKeys((current) => setCoachKey(current, provider, key));
  }, []);
  const clearKey = useCallback((provider: string) => {
    setKeys((current) => clearCoachKey(current, provider));
  }, []);
  const clearAll = useCallback(() => setKeys({}), []);

  const value = useMemo<CoachKeyValue>(
    () => ({ getKey, setKey, clearKey, clearAll }),
    [getKey, setKey, clearKey, clearAll],
  );

  return <CoachKeyContext.Provider value={value}>{children}</CoachKeyContext.Provider>;
}

export function useCoachKeys(): CoachKeyValue {
  const value = useContext(CoachKeyContext);
  if (!value) {
    throw new Error("useCoachKeys debe usarse dentro de CoachKeyProvider");
  }
  return value;
}
