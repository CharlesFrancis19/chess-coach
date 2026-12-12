import { useEffect, useMemo, useRef, useState } from "react";
import type { GameReport } from "@hearty22/chess-core";

import { askCoach, fetchCoachConfig, type CoachConfig, type CoachResponse } from "./coach-client";
import { useAuth } from "../auth/auth-context";
import { useCoachKeys } from "./coach-key-context";
import { secretRepository } from "../../shared/db";
import { pullSettings, pushSettings } from "../../shared/games-api";
import styles from "./CoachPanel.module.css";

interface CoachPanelProps {
  report: GameReport;
  onSelectPly: (ply: number) => void;
  onNotice: (message: string | null) => void;
}

const SECRET_KEYS = {
  provider: "coach.provider",
  model: "coach.model",
  reasoning: "coach.reasoning",
} as const;

function candidatePlies(report: GameReport): number[] {
  return [...report.plies]
    .filter((ply) => ["inaccuracy", "mistake", "blunder"].includes(ply.classification))
    .sort((left, right) => right.cpLoss - left.cpLoss)
    .slice(0, 5)
    .map((ply) => ply.ply);
}

export function CoachPanel({ report, onSelectPly, onNotice }: CoachPanelProps) {
  const { user } = useAuth();
  const { getKey, setKey, clearKey } = useCoachKeys();
  const [config, setConfig] = useState<CoachConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [provider, setProvider] = useState("deepseek");
  const [model, setModel] = useState("deepseek-v4-flash");
  const [reasoning, setReasoning] = useState("medium");
  const [question, setQuestion] = useState("");
  const apiKey = getKey(provider);
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CoachResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const hydrated = useRef(false);

  const candidates = useMemo(() => candidatePlies(report), [report]);
  const providerConfig = config?.providers.find((entry) => entry.id === provider);
  const models = providerConfig?.models ?? [];
  const recommended = models.find((entry) => entry.recommended) ?? models[0];

  useEffect(() => {
    const controller = new AbortController();
    fetchCoachConfig(controller.signal)
      .then(setConfig)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setConfigError(cause instanceof Error ? cause.message : "API no disponible");
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let active = true;
    hydrated.current = false;

    void (async () => {
      const [storedProvider, storedModel, storedReasoning] = await Promise.all([
        secretRepository.get(SECRET_KEYS.provider),
        secretRepository.get(SECRET_KEYS.model),
        secretRepository.get(SECRET_KEYS.reasoning),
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

      if (active) hydrated.current = true;
    })();

    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!hydrated.current) {
      return;
    }

    void secretRepository.set(SECRET_KEYS.provider, provider);
    void secretRepository.set(SECRET_KEYS.model, model);
    void secretRepository.set(SECRET_KEYS.reasoning, reasoning);

    if (!user) {
      return;
    }

    const timer = setTimeout(() => {
      void pushSettings({ provider, model, reasoning }).catch(() => undefined);
    }, 600);

    return () => clearTimeout(timer);
  }, [provider, model, reasoning, user]);

  useEffect(() => {
    setSelected(candidates.slice(0, 3));
    setResult(null);
    setError(null);
  }, [candidates]);

  useEffect(() => {
    return () => abort.current?.abort();
  }, []);

  function changeProvider(next: string): void {
    setProvider(next);
    const definition = config?.providers.find((entry) => entry.id === next);
    const nextModel =
      definition?.models.find((entry) => entry.recommended) ?? definition?.models[0];
    if (nextModel) {
      setModel(nextModel.id);
      void secretRepository.set(SECRET_KEYS.model, nextModel.id);
    }
    void secretRepository.set(SECRET_KEYS.provider, next);
  }

  function togglePly(ply: number): void {
    setSelected((current) => {
      if (current.includes(ply)) {
        return current.filter((entry) => entry !== ply);
      }
      if (current.length >= 3) {
        return current;
      }
      return [...current, ply];
    });
  }

  async function submit(): Promise<void> {
    if (busy || selected.length === 0) {
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setError(null);
    setResult(null);
    onNotice(null);

    try {
      const response = await askCoach({
        apiKey,
        provider,
        model: model.trim(),
        reasoning,
        report,
        plies: selected,
        ...(question.trim() ? { question: question.trim() } : {}),
        signal: controller.signal,
      });
      setResult(response);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : "El coach no pudo responder");
      }
    } finally {
      setBusy(false);
      abort.current = null;
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="coach-title">
      <header className={styles.header}>
        <div>
          <p className={styles.kicker}>Coach</p>
          <h2 id="coach-title" className={styles.title}>
            Preguntale al coach
          </h2>
        </div>
        {busy ? (
          <button type="button" className={styles.secondary} onClick={() => abort.current?.abort()}>
            Cancelar
          </button>
        ) : (
          <button
            type="button"
            className={styles.primary}
            onClick={() => void submit()}
            disabled={selected.length === 0 || (config?.mode === "byok" && apiKey.length < 10)}
          >
            Consultar
          </button>
        )}
      </header>

      {configError && <p className={styles.error}>API del coach: {configError}</p>}

      {config && (
        <>
          <div className={styles.settings}>
            <label className={styles.field}>
              <span>Proveedor</span>
              <select value={provider} onChange={(event) => changeProvider(event.target.value)}>
                {config.providers.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </label>

            <label className={styles.field}>
              <span>Modelo</span>
              <input
                list="coach-models"
                value={model}
                onChange={(event) => {
                  setModel(event.target.value);
                  void secretRepository.set(SECRET_KEYS.model, event.target.value);
                }}
              />
              <datalist id="coach-models">
                {models.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </datalist>
            </label>

            <label className={styles.field}>
              <span>Razonamiento</span>
              <select
                value={reasoning}
                onChange={(event) => {
                  setReasoning(event.target.value);
                  void secretRepository.set(SECRET_KEYS.reasoning, event.target.value);
                }}
              >
                {(providerConfig?.reasoning ?? ["low", "medium", "high"]).map((level) => (
                  <option key={level} value={level}>
                    {level === "low" ? "Bajo" : level === "high" ? "Alto" : "Medio"}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {config.mode === "byok" && (
            <div className={styles.field}>
              <span>API key (solo en esta pestaña)</span>
              <div className={styles.keyRow}>
                <input
                  type="password"
                  value={apiKey}
                  placeholder="sk-..."
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => setKey(provider, event.target.value)}
                />
                {apiKey.length > 0 && (
                  <button
                    type="button"
                    className={styles.forget}
                    onClick={() => clearKey(provider)}
                  >
                    Olvidar
                  </button>
                )}
              </div>
              <p className={styles.keyHint}>
                No se guarda. Al recargar o cerrar la pestaña tenés que pegarla de nuevo.
              </p>
            </div>
          )}

          {recommended && (
            <p className={styles.hint}>
              Recomendado en {providerConfig?.label}: {recommended.label}
            </p>
          )}

          <div className={styles.mistakes}>
            <span className={styles.label}>Errores a explicar (máximo 3)</span>
            {candidates.length === 0 ? (
              <p className={styles.hint}>No hay errores marcados en esta partida.</p>
            ) : (
              <div className={styles.chips}>
                {candidates.map((ply) => {
                  const analysis = report.plies.find((entry) => entry.ply === ply);
                  const active = selected.includes(ply);
                  return (
                    <button
                      key={ply}
                      type="button"
                      className={active ? styles.chipActive : styles.chip}
                      onClick={() => togglePly(ply)}
                    >
                      {analysis?.san ?? `#${ply + 1}`}
                      <span>{analysis?.cpLoss ?? 0}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <label className={styles.field}>
            <span>Pregunta (opcional)</span>
            <textarea
              value={question}
              maxLength={config.limits.question}
              rows={2}
              placeholder="¿Por qué era mejor desarrollar el caballo?"
              onChange={(event) => setQuestion(event.target.value)}
            />
          </label>
        </>
      )}

      {error && <p className={styles.error}>{error}</p>}

      {result && (
        <div className={styles.answer}>
          <p className={styles.summary}>{result.answer.summary}</p>
          <ul className={styles.claims}>
            {result.answer.claims.map((claim) => (
              <li key={claim.id}>
                <span>{claim.text}</span>
                <span className={styles.citations}>
                  {claim.plies.map((ply) => (
                    <button
                      key={ply}
                      type="button"
                      className={styles.citation}
                      onClick={() => onSelectPly(ply)}
                    >
                      #{ply + 1}
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          {result.answer.drill && (
            <p className={styles.drill}>
              <strong>Ejercicio:</strong> {result.answer.drill.theme} — {result.answer.drill.why}
            </p>
          )}
          {!result.check.ok && (
            <p className={styles.warning}>
              El coach citó jugadas que no están en el reporte. Revisalo con cuidado.
            </p>
          )}
          <p className={styles.meta}>
            {result.provider} · {result.model} · {result.reasoning}
            {result.retried ? " · reintentado" : ""}
          </p>
        </div>
      )}
    </section>
  );
}
