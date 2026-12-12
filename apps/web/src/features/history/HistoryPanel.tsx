import type { SavedGame } from "../../shared/db";
import { formatDate, formatResult } from "../../shared/format";
import styles from "./HistoryPanel.module.css";

interface HistoryPanelProps {
  games: readonly SavedGame[];
  reportGameIds: ReadonlySet<string>;
  onOpenReport: (gameId: string) => void;
}

function download(game: SavedGame): void {
  const blob = new Blob([game.pgn], { type: "application/x-chess-pgn" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `chess-coach-${game.id.slice(0, 8)}.pgn`;
  link.click();
  URL.revokeObjectURL(url);
}

export function HistoryPanel({ games, reportGameIds, onOpenReport }: HistoryPanelProps) {
  return (
    <section className={styles.panel} aria-labelledby="history-title">
      <header>
        <p className={styles.kicker}>Guardadas</p>
        <h2 id="history-title" className={styles.title}>
          Historial
        </h2>
      </header>

      {games.length === 0 ? (
        <p className={styles.hint}>Todavía no terminaste ninguna partida.</p>
      ) : (
        <ul className={styles.list}>
          {games.map((game) => (
            <li key={game.id} className={styles.item}>
              <div className={styles.info}>
                <span className={styles.result}>{formatResult(game.result)}</span>
                <span className={styles.meta}>
                  {formatDate(game.finishedAt)} · {game.moveCount} jugadas · {game.timeControlId}
                </span>
              </div>
              <div className={styles.actions}>
                {reportGameIds.has(game.id) && (
                  <button
                    type="button"
                    className={styles.download}
                    onClick={() => onOpenReport(game.id)}
                  >
                    Ver
                  </button>
                )}
                <button type="button" className={styles.download} onClick={() => download(game)}>
                  PGN
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
