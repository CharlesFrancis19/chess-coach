import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { CitationCheck, CoachAnswer, GameReport } from "@hearty22/chess-core";

import { navigate } from "../../shared/router";
import {
  askCoach,
  fetchCoachConfig,
  type CoachConfig,
  type CoachHistoryEntry,
  type CoachResponse,
} from "./coach-client";
import { useCoachKeys } from "./coach-key-context";
import { formatEvalCp, formatLoss } from "../../shared/format";
import { useCoachSettings } from "./use-coach-settings";
import styles from "./CoachPanel.module.css";

interface CoachPanelProps {
  report: GameReport;
  selectedPly?: number | null;
  onSelectPly: (ply: number) => void;
}

interface ChatMessage {
  id: string;
  role: "user" | "coach";
  text: string;
  claims?: CoachAnswer["claims"];
  drill?: CoachAnswer["drill"];
  check?: CitationCheck;
  meta?: { provider: string; model: string; reasoning: string; retried: boolean };
}

function candidatePlies(report: GameReport): number[] {
  return [...report.plies]
    .filter((ply) => ["inaccuracy", "mistake", "blunder"].includes(ply.classification))
    .sort((left, right) => right.cpLoss - left.cpLoss)
    .slice(0, 5)
    .map((ply) => ply.ply);
}

function toHistory(messages: ChatMessage[]): CoachHistoryEntry[] {
  return messages.slice(-8).map((message) => {
    const text =
      message.role === "coach" && message.claims
        ? [message.text, ...message.claims.map((claim) => claim.text)].join(" ")
        : message.text;
    return { role: message.role, text: text.slice(0, 900) };
  });
}

function coachMessage(response: CoachResponse): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: "coach",
    text: response.answer.summary,
    claims: response.answer.claims,
    ...(response.answer.drill ? { drill: response.answer.drill } : {}),
    check: response.check,
    meta: {
      provider: response.provider,
      model: response.model,
      reasoning: response.reasoning,
      retried: response.retried,
    },
  };
}

export function CoachPanel({ report, selectedPly = null, onSelectPly }: CoachPanelProps) {
  const { provider, model, reasoning, setProvider, setModel, setReasoning } = useCoachSettings();
  const { getKey, setKey, clearKey } = useCoachKeys();
  const [config, setConfig] = useState<CoachConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<CoachResponse | null>(null);
  const [explanationError, setExplanationError] = useState<string | null>(null);
  const [explaining, setExplaining] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const explanationAbort = useRef<AbortController | null>(null);
  const explanationCache = useRef<Map<number, CoachResponse>>(new Map());
  const logRef = useRef<HTMLDivElement | null>(null);
  const apiKey = getKey(provider);

  const candidates = useMemo(() => candidatePlies(report), [report]);
  const providerConfig = config?.providers.find((entry) => entry.id === provider);
  const models = providerConfig?.models ?? [];
  const recommended = models.find((entry) => entry.recommended) ?? models[0];
  const effectivePlies =
    selected.length > 0 ? selected : report.plies.slice(0, 3).map((ply) => ply.ply);
  const canAsk =
    config !== null &&
    effectivePlies.length > 0 &&
    !busy &&
    (config.mode !== "byok" || apiKey.length >= 10);
  const selectedMove =
    selectedPly === null ? null : (report.plies.find((ply) => ply.ply === selectedPly) ?? null);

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
    setSelected(candidates.slice(0, 3));
    setMessages([]);
    setError(null);
    setQuestion("");
    explanationCache.current.clear();
    setExplanation(null);
    setExplanationError(null);
  }, [report, candidates]);

  useEffect(() => {
    if (selectedPly === null) {
      setExplanation(null);
      setExplanationError(null);
      return;
    }
    setExplanation(explanationCache.current.get(selectedPly) ?? null);
    setExplanationError(null);
  }, [selectedPly]);

  useEffect(() => {
    const node = logRef.current;
    if (node) {
      node.scrollTop = node.scrollHeight;
    }
  }, [messages, busy]);

  useEffect(() => {
    return () => {
      abort.current?.abort();
      explanationAbort.current?.abort();
    };
  }, []);

  function changeProvider(next: string): void {
    setProvider(next);
    const definition = config?.providers.find((entry) => entry.id === next);
    const nextModel =
      definition?.models.find((entry) => entry.recommended) ?? definition?.models[0];
    if (nextModel) {
      setModel(nextModel.id);
    }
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

  async function send(text: string): Promise<void> {
    const trimmed = text.trim();
    if (!canAsk || trimmed.length === 0) {
      return;
    }

    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setError(null);
    setQuestion("");

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: trimmed,
    };
    const history = toHistory(messages);
    setMessages((current) => [...current, userMessage]);

    try {
      const response = await askCoach({
        apiKey,
        provider,
        model: model.trim(),
        reasoning,
        report,
        plies: effectivePlies,
        question: trimmed,
        history,
        signal: controller.signal,
      });
      setMessages((current) => [...current, coachMessage(response)]);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : "El coach no pudo responder");
      }
    } finally {
      setBusy(false);
      abort.current = null;
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void send(question);
  }

  async function explainSelected(): Promise<void> {
    if (!selectedMove || !canAsk || explaining) {
      return;
    }
    if (explanationCache.current.has(selectedMove.ply)) {
      setExplanation(explanationCache.current.get(selectedMove.ply) ?? null);
      return;
    }

    const controller = new AbortController();
    explanationAbort.current = controller;
    setExplaining(true);
    setExplanationError(null);

    try {
      const response = await askCoach({
        apiKey,
        provider,
        model: model.trim(),
        reasoning,
        report,
        plies: [selectedMove.ply],
        question: `¿Por qué ${selectedMove.san} fue ${selectedMove.classification === "blunder" ? "un error grave" : selectedMove.classification === "mistake" ? "un error" : "una jugada mejorable"} y qué era mejor?`,
        signal: controller.signal,
      });
      explanationCache.current.set(selectedMove.ply, response);
      setExplanation(response);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setExplanationError(
          cause instanceof Error ? cause.message : "El coach no pudo explicar la jugada",
        );
      }
    } finally {
      setExplaining(false);
      explanationAbort.current = null;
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
        <div className={styles.headerActions}>
          {busy && (
            <button
              type="button"
              className={styles.secondary}
              onClick={() => abort.current?.abort()}
            >
              Cancelar
            </button>
          )}
          <button type="button" className={styles.linkButton} onClick={() => navigate("/settings")}>
            Configuración
          </button>
        </div>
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
                onChange={(event) => setModel(event.target.value)}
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
              <select value={reasoning} onChange={(event) => setReasoning(event.target.value)}>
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

          {candidates.length > 0 && (
            <div className={styles.mistakes}>
              <span className={styles.label}>Errores a explicar (máximo 3)</span>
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
            </div>
          )}
        </>
      )}

      {selectedMove && (
        <div className={styles.context}>
          <div className={styles.contextHead}>
            <div>
              <span className={styles.contextKicker}>Jugada seleccionada</span>
              <strong className={styles.contextMove}>
                {selectedMove.moveNumber}
                {selectedMove.color === "white" ? "." : "..."} {selectedMove.san}
              </strong>
            </div>
            <span className={styles[selectedMove.classification]}>
              {selectedMove.classification === "blunder"
                ? "Error grave"
                : selectedMove.classification === "mistake"
                  ? "Error"
                  : selectedMove.classification === "inaccuracy"
                    ? "Inexactitud"
                    : selectedMove.classification === "best"
                      ? "Mejor"
                      : "Buena"}
            </span>
          </div>
          <p className={styles.contextData}>
            Evaluación {formatEvalCp(selectedMove.evalBefore)} →{" "}
            {formatEvalCp(selectedMove.evalAfter)} · pérdida {formatLoss(selectedMove.cpLoss)}
            {selectedMove.bestLineSan[0] ? ` · mejor ${selectedMove.bestLineSan[0]}` : ""}
          </p>
          {selectedMove.bestLineSan.length > 0 && (
            <p className={styles.contextLine}>{selectedMove.bestLineSan.slice(0, 6).join(" ")}</p>
          )}
          <button
            type="button"
            className={styles.explain}
            onClick={() => void explainSelected()}
            disabled={!canAsk || explaining}
          >
            {explaining
              ? "Pensando…"
              : selectedMove.classification === "blunder" ||
                  selectedMove.classification === "mistake"
                ? "¿Por qué fue un error?"
                : "Explicar esta jugada"}
          </button>

          {explanationError && <p className={styles.error}>{explanationError}</p>}
          {explanation && (
            <div className={styles.explanation}>
              <p className={styles.summary}>{explanation.answer.summary}</p>
              <ul className={styles.claims}>
                {explanation.answer.claims.map((claim) => (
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
              {explanation.answer.drill && (
                <p className={styles.drill}>
                  <strong>Ejercicio:</strong> {explanation.answer.drill.theme} —{" "}
                  {explanation.answer.drill.why}
                </p>
              )}
              {!explanation.check.ok && (
                <p className={styles.warning}>
                  El coach citó jugadas que no están en el reporte. Revisalo con cuidado.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <div className={styles.chat} ref={logRef} role="log" aria-live="polite">
        {messages.length === 0 && !busy && (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>Pedile un resumen de la partida</p>
            <p className={styles.hint}>
              El coach solo puede hablar de las jugadas de este reporte. Cada respuesta cita la
              jugada que la sostiene.
            </p>
            {report.plies.length === 0 ? (
              <p className={styles.hint}>Esta partida no tiene jugadas para analizar.</p>
            ) : (
              <div className={styles.suggestions}>
                <button
                  type="button"
                  className={styles.suggestion}
                  onClick={() => void send("Resumí mis errores principales y dame un ejercicio.")}
                  disabled={!canAsk}
                >
                  Resumir la partida
                </button>
                <button
                  type="button"
                  className={styles.suggestion}
                  onClick={() => void send("¿Qué patrón ves en mis errores?")}
                  disabled={!canAsk}
                >
                  ¿Qué patrón ves?
                </button>
                <button
                  type="button"
                  className={styles.suggestion}
                  onClick={() => void send("¿Cuál fue el error más grave y por qué?")}
                  disabled={!canAsk}
                >
                  ¿Cuál fue el peor error?
                </button>
              </div>
            )}
          </div>
        )}

        {messages.map((message) => (
          <article
            key={message.id}
            className={message.role === "user" ? styles.messageUser : styles.messageCoach}
          >
            <p className={styles.author}>{message.role === "user" ? "Vos" : "Coach"}</p>
            <p className={styles.summary}>{message.text}</p>

            {message.claims && message.claims.length > 0 && (
              <ul className={styles.claims}>
                {message.claims.map((claim) => (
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
            )}

            {message.drill && (
              <p className={styles.drill}>
                <strong>Ejercicio:</strong> {message.drill.theme} — {message.drill.why}
              </p>
            )}

            {message.check && !message.check.ok && (
              <p className={styles.warning}>
                El coach citó jugadas que no están en el reporte. Revisalo con cuidado.
              </p>
            )}

            {message.meta && (
              <p className={styles.meta}>
                {message.meta.provider} · {message.meta.model} · {message.meta.reasoning}
                {message.meta.retried ? " · reintentado" : ""}
              </p>
            )}
          </article>
        ))}

        {busy && (
          <div className={styles.messageCoach}>
            <p className={styles.author}>Coach</p>
            <p className={styles.summary}>Pensando…</p>
          </div>
        )}
      </div>

      {error && <p className={styles.error}>{error}</p>}

      <form className={styles.composer} onSubmit={handleSubmit}>
        <textarea
          rows={2}
          value={question}
          maxLength={config?.limits.question ?? 500}
          placeholder="Preguntá por una jugada, un patrón o pedí un ejercicio…"
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void send(question);
            }
          }}
        />
        <button
          type="submit"
          className={styles.primary}
          disabled={!canAsk || question.trim().length === 0}
        >
          Enviar
        </button>
      </form>

      {config?.mode === "byok" && apiKey.length < 10 && (
        <p className={styles.hint}>
          Pegá tu API key arriba o configurala en{" "}
          <button type="button" className={styles.inlineLink} onClick={() => navigate("/settings")}>
            Configuración
          </button>
          . No se guarda en el servidor.
        </p>
      )}
    </section>
  );
}
