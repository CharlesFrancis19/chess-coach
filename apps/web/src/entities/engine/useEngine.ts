import { useEffect, useRef, useState, type RefObject } from "react";
import type { WasmAnalyzer } from "@hearty22/chess-engine";

import { createAnalyzer } from "../../shared/engine";

export type EngineStatus = "loading" | "ready" | "error";

export interface UseEngineResult {
  analyzer: RefObject<WasmAnalyzer | null>;
  status: EngineStatus;
  error: string | null;
  retry: () => void;
}

/**
 * Inicializa el motor una vez y lo libera al desmontar. Expone `retry` para
 * reintentar cuando el Worker o el WASM no cargan.
 */
export function useEngine(): UseEngineResult {
  const analyzer = useRef<WasmAnalyzer | null>(null);
  const [status, setStatus] = useState<EngineStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const instance = createAnalyzer();
    setStatus("loading");
    setError(null);

    instance
      .init()
      .then(() => {
        if (cancelled) {
          instance.dispose();
          return;
        }
        analyzer.current = instance;
        setStatus("ready");
      })
      .catch((cause: unknown) => {
        if (cancelled) {
          return;
        }
        instance.dispose();
        setStatus("error");
        setError(cause instanceof Error ? cause.message : "No se pudo iniciar el motor");
      });

    return () => {
      cancelled = true;
      analyzer.current?.dispose();
      analyzer.current = null;
    };
  }, [attempt]);

  return {
    analyzer,
    status,
    error,
    retry: () => setAttempt((current) => current + 1),
  };
}
