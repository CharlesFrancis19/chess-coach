import type { GameReport, PlyAnalysis } from "@hearty22/chess-core";

import { formatEvaluation } from "../../shared/format";
import styles from "./ReportPanel.module.css";

interface ReportPanelProps {
  report: GameReport;
  selectedPly: number | null;
  onSelectPly: (ply: number) => void;
}

const CLASS_LABEL = {
  best: "Mejor",
  good: "Buena",
  inaccuracy: "Inexactitud",
  mistake: "Error",
  blunder: "Error grave",
} as const;

const CLASS_TONE = {
  best: styles.best,
  good: styles.good,
  inaccuracy: styles.inaccuracy,
  mistake: styles.mistake,
  blunder: styles.blunder,
} as const;

const GRAPH_LIMIT = 800;

function graphPoints(plies: readonly PlyAnalysis[]): string {
  if (plies.length === 0) {
    return "";
  }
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

function evalLabel(ply: PlyAnalysis): string {
  return formatEvaluation(ply.evalAfter, undefined);
}

function MoveRows({ report, selectedPly, onSelectPly }: ReportPanelProps) {
  const rows: { moveNumber: number; white?: PlyAnalysis; black?: PlyAnalysis }[] = [];

  for (const ply of report.plies) {
    let row = rows.find((candidate) => candidate.moveNumber === ply.moveNumber);
    if (!row) {
      row = { moveNumber: ply.moveNumber };
      rows.push(row);
    }
    if (ply.color === "white") {
      row.white = ply;
    } else {
      row.black = ply;
    }
  }

  const cell = (ply: PlyAnalysis | undefined) => {
    if (!ply) {
      return <span className={styles.empty}>—</span>;
    }
    return (
      <button
        type="button"
        className={[
          styles.move,
          CLASS_TONE[ply.classification],
          selectedPly === ply.ply ? styles.selected : "",
        ]
          .filter(Boolean)
          .join(" ")}
        onClick={() => onSelectPly(ply.ply)}
        title={`${CLASS_LABEL[ply.classification]} · ${evalLabel(ply)}`}
      >
        <span className={styles.san}>{ply.san}</span>
        <span className={styles.moveEval}>{evalLabel(ply)}</span>
      </button>
    );
  };

  return (
    <div className={styles.moves}>
      {rows.map((row) => (
        <div key={row.moveNumber} className={styles.moveRow}>
          <span className={styles.moveNumber}>{row.moveNumber}.</span>
          {cell(row.white)}
          {cell(row.black)}
        </div>
      ))}
    </div>
  );
}

export function ReportPanel({ report, selectedPly, onSelectPly }: ReportPanelProps) {
  return (
    <section className={styles.panel} aria-labelledby="report-title">
      <header className={styles.header}>
        <div>
          <p className={styles.kicker}>Informe</p>
          <h2 id="report-title" className={styles.title}>
            Análisis de la partida
          </h2>
        </div>
        <p className={styles.engine}>
          {report.engine.name} {report.engine.version} · prof. {report.engine.depth}
          {report.engine.deepDepth ? `/${report.engine.deepDepth}` : ""}
        </p>
      </header>

      <div className={styles.metrics}>
        <div className={styles.metric}>
          <span className={styles.metricLabel}>Precisión blancas</span>
          <span className={styles.metricValue}>{report.metrics.white.accuracy}%</span>
          <span className={styles.metricMeta}>ACPL {report.metrics.white.acpl}</span>
        </div>
        <div className={styles.metric}>
          <span className={styles.metricLabel}>Precisión negras</span>
          <span className={styles.metricValue}>{report.metrics.black.accuracy}%</span>
          <span className={styles.metricMeta}>ACPL {report.metrics.black.acpl}</span>
        </div>
        <div className={styles.metric}>
          <span className={styles.metricLabel}>Jugadas</span>
          <span className={styles.metricValue}>{report.plies.length}</span>
          <span className={styles.metricMeta}>analizadas</span>
        </div>
      </div>

      <div className={styles.graphWrap}>
        <svg
          className={styles.graph}
          viewBox="0 0 100 40"
          preserveAspectRatio="none"
          role="img"
          aria-label="Gráfico de evaluación"
        >
          <line x1="0" y1="20" x2="100" y2="20" className={styles.zeroLine} />
          <polyline points={graphPoints(report.plies)} className={styles.evalLine} />
        </svg>
        <span className={styles.graphHint}>Evaluación desde blancas</span>
      </div>

      <MoveRows report={report} selectedPly={selectedPly} onSelectPly={onSelectPly} />

      {report.weaknesses.length > 0 && (
        <div className={styles.weaknesses}>
          <p className={styles.kicker}>Debilidades</p>
          <ul className={styles.chips}>
            {report.weaknesses.map((tag) => (
              <li key={tag.id} className={styles.chip}>
                {tag.label} <span>×{tag.count}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
