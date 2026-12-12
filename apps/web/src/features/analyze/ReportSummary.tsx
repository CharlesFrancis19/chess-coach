import type { GameReport, PlyAnalysis } from "@hearty22/chess-core";

import { formatEvalCp } from "../../shared/format";
import styles from "./ReportSummary.module.css";

const GRAPH_LIMIT = 800;

function graphPoints(plies: readonly PlyAnalysis[]): string {
  if (plies.length === 0) return "";
  const width = 100;
  const height = 40;
  const step = plies.length > 1 ? width / (plies.length - 1) : width;
  return plies
    .map((ply, index) => {
      const clamped = Math.max(-GRAPH_LIMIT, Math.min(GRAPH_LIMIT, ply.evalAfter));
      const x = index * step;
      const y = height / 2 - (clamped / GRAPH_LIMIT) * (height / 2);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
}

function countFor(report: GameReport, color: "white" | "black", classification: string): number {
  return report.plies.filter((ply) => ply.color === color && ply.classification === classification)
    .length;
}

export function ReportSummary({ report }: { report: GameReport }) {
  const last = report.plies[report.plies.length - 1];

  return (
    <div className={styles.summary}>
      <div className={styles.metrics}>
        <div className={styles.metric}>
          <span className={styles.metricLabel}>Blancas</span>
          <span className={styles.metricValue}>{report.metrics.white.accuracy.toFixed(1)}%</span>
          <span className={styles.metricMeta}>ACPL {report.metrics.white.acpl}</span>
          <span className={styles.metricMeta}>
            {countFor(report, "white", "blunder")} graves · {countFor(report, "white", "mistake")}{" "}
            errores
          </span>
        </div>
        <div className={styles.metric}>
          <span className={styles.metricLabel}>Negras</span>
          <span className={styles.metricValue}>{report.metrics.black.accuracy.toFixed(1)}%</span>
          <span className={styles.metricMeta}>ACPL {report.metrics.black.acpl}</span>
          <span className={styles.metricMeta}>
            {countFor(report, "black", "blunder")} graves · {countFor(report, "black", "mistake")}{" "}
            errores
          </span>
        </div>
        <div className={styles.metric}>
          <span className={styles.metricLabel}>Final</span>
          <span className={styles.metricValue}>{last ? formatEvalCp(last.evalAfter) : "—"}</span>
          <span className={styles.metricMeta}>
            {report.engine.name} · prof. {report.engine.depth}
            {report.engine.deepDepth ? `/${report.engine.deepDepth}` : ""}
          </span>
        </div>
      </div>

      <div className={styles.graphWrap}>
        <div className={styles.graphHead}>
          <span className={styles.kicker}>Evaluación</span>
          <span className={styles.graphHint}>Desde blancas</span>
        </div>
        <svg
          className={styles.graph}
          viewBox="0 0 100 40"
          preserveAspectRatio="none"
          role="img"
          aria-label="Gráfico de evaluación"
        >
          <line x1="0" y1="20" x2="100" y2="20" className={styles.zero} />
          <polyline points={graphPoints(report.plies)} className={styles.line} />
        </svg>
      </div>

      {report.weaknesses.length > 0 && (
        <div className={styles.weaknesses}>
          <span className={styles.kicker}>Debilidades</span>
          <ul className={styles.chips}>
            {report.weaknesses.map((tag) => (
              <li key={tag.id} className={styles.chip}>
                {tag.label} <span>×{tag.count}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
