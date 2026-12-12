import { useEffect, useRef, useState, type RefObject } from "react";
import type { WasmAnalyzer } from "@hearty22/chess-engine";
import { pvToSan } from "@hearty22/chess-core";

import { formatEvaluation } from "../../shared/format";
import styles from "./AnalysisPanel.module.css";

interface AnalysisPanelProps {
  analyzer: RefObject<WasmAnalyzer | null>;
  fen: string;
  ready: boolean;
  onNotice: (message: string | null) => void;
}

interface AnalysisResult {
  depth: number;
  cp?: number;
  mate?: number;
  lineSan: string[];
}

const DEPTH = 12;

export function AnalysisPanel({ analyzer, fen, ready, onNotice }: AnalysisPanelProps) {
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    setResult(null);
  }, [fen]);

  useEffect(() => {
    return () => controller.current?.abort();
  }, []);

  async function analyze() {
    const instance = analyzer.current;
    if (!instance || busy) {
      return;
    }

    setBusy(true);
    setResult(null);
    onNotice(null);

    const abort = new AbortController();
    controller.current = abort;

    try {
      let last = null;
      for await (const point of instance.analyze(fen, { depth: DEPTH, signal: abort.signal })) {
        last = point;
      }
      if (abort.signal.aborted || !last) {
        return;
      }
      const line = last.lines[0];
      setResult({
        depth: last.depth,
        ...(line?.cp !== undefined ? { cp: line.cp } : {}),
        ...(line?.mate !== undefined ? { mate: line.mate } : {}),
        lineSan: line ? pvToSan(fen, line.pvUci) : [],
      });
    } catch (cause) {
      if (!abort.signal.aborted) {
        onNotice(cause instanceof Error ? cause.message : "No se pudo analizar la posición");
      }
    } finally {
      setBusy(false);
      controller.current = null;
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="analysis-title">
      <header className={styles.header}>
        <div>
          <p className={styles.kicker}>Stockfish</p>
          <h2 id="analysis-title" className={styles.title}>
            Análisis
          </h2>
        </div>
        {busy ? (
          <button
            type="button"
            className={styles.secondary}
            onClick={() => controller.current?.abort()}
          >
            Cancelar
          </button>
        ) : (
          <button
            type="button"
            className={styles.primary}
            onClick={() => void analyze()}
            disabled={!ready}
          >
            Analizar
          </button>
        )}
      </header>

      {!ready && <p className={styles.hint}>El motor todavía no está listo.</p>}

      {result ? (
        <div className={styles.result}>
          <div className={styles.eval}>
            <span className={styles.value}>{formatEvaluation(result.cp, result.mate)}</span>
            <span className={styles.meta}>profundidad {result.depth}</span>
          </div>
          {result.lineSan.length > 0 && (
            <ol className={styles.line}>
              {result.lineSan.map((san, index) => (
                <li key={`${san}-${index}`}>{san}</li>
              ))}
            </ol>
          )}
        </div>
      ) : (
        <p className={styles.hint}>
          {busy ? "Analizando la posición…" : "Analizá la posición actual para ver la mejor línea."}
        </p>
      )}
    </section>
  );
}
