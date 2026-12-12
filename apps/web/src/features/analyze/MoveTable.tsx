import type { Classification, GameReport, PlyAnalysis } from "@hearty22/chess-core";

import { formatEvalCp } from "../../shared/format";
import styles from "./MoveTable.module.css";

const CLASS: Record<Classification, { label: string; symbol: string }> = {
  best: { label: "Mejor", symbol: "★" },
  good: { label: "Buena", symbol: "✓" },
  inaccuracy: { label: "Inexactitud", symbol: "?!" },
  mistake: { label: "Error", symbol: "?" },
  blunder: { label: "Error grave", symbol: "??" },
};

interface MoveTableProps {
  report: GameReport;
  selectedPly: number | null;
  onSelectPly: (ply: number) => void;
}

export function MoveTable({ report, selectedPly, onSelectPly }: MoveTableProps) {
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

  function cell(ply: PlyAnalysis | undefined) {
    if (!ply) {
      return <span className={styles.empty}>—</span>;
    }
    return (
      <button
        type="button"
        className={[
          styles.move,
          styles[ply.classification],
          selectedPly === ply.ply && styles.selected,
        ]
          .filter(Boolean)
          .join(" ")}
        onClick={() => onSelectPly(ply.ply)}
        aria-pressed={selectedPly === ply.ply}
        title={`${CLASS[ply.classification].label} · ${formatEvalCp(ply.evalAfter)}`}
      >
        <span className={styles.symbol} aria-hidden="true">
          {CLASS[ply.classification].symbol}
        </span>
        <span className={styles.san}>{ply.san}</span>
        <span className={styles.eval}>{formatEvalCp(ply.evalAfter)}</span>
      </button>
    );
  }

  return (
    <div className={styles.table} role="list" aria-label="Jugadas de la partida">
      {rows.map((row) => (
        <div key={row.moveNumber} className={styles.row} role="listitem">
          <span className={styles.number}>{row.moveNumber}.</span>
          {cell(row.white)}
          {cell(row.black)}
        </div>
      ))}
    </div>
  );
}
