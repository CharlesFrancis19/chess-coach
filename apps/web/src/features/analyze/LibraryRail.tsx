import type { SavedGame } from "../../shared/db";
import { formatDate, formatResult } from "../../shared/format";
import styles from "./LibraryRail.module.css";

interface LibraryRailProps {
  games: readonly SavedGame[];
  reportGameIds: ReadonlySet<string>;
  localCount: number;
  importing: boolean;
  onImport: () => void;
  onImportLocal: () => void;
  onOpenGame: (id: string) => void;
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

export function LibraryRail({
  games,
  reportGameIds,
  localCount,
  importing,
  onImport,
  onImportLocal,
  onOpenGame,
}: LibraryRailProps) {
  return (
    <section className={styles.panel} aria-labelledby="library-title">
      <header className={styles.head}>
        <div>
          <p className={styles.kicker}>Biblioteca</p>
          <h2 id="library-title" className={styles.title}>
            Partidas
          </h2>
        </div>
        <button type="button" className={styles.add} onClick={onImport}>
          + PGN
        </button>
      </header>

      {localCount > 0 && (
        <div className={styles.local}>
          <span>
            {localCount} {localCount === 1 ? "local" : "locales"}
          </span>
          <button type="button" onClick={onImportLocal} disabled={importing}>
            {importing ? "Importando…" : "Traer"}
          </button>
        </div>
      )}

      {games.length === 0 ? (
        <p className={styles.empty}>Todavía no hay partidas guardadas.</p>
      ) : (
        <ul className={styles.list}>
          {games.map((game) => (
            <li key={game.id} className={styles.item}>
              <button type="button" className={styles.open} onClick={() => onOpenGame(game.id)}>
                <span className={styles.result}>{formatResult(game.result)}</span>
                {game.levelId === "imported" && <span className={styles.badge}>Importada</span>}
                <span className={styles.meta}>
                  {formatDate(game.finishedAt)} · {game.moveCount} jugadas
                </span>
                <span className={styles.openLabel}>Abrir →</span>
              </button>
              <div className={styles.actions}>
                {reportGameIds.has(game.id) && <span className={styles.report}>Con reporte</span>}
                <button type="button" className={styles.mini} onClick={() => download(game)}>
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
