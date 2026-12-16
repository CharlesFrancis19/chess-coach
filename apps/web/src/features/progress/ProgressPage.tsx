import { useEffect, useMemo, useState } from "react";
import type { WeaknessTag } from "@hearty22/chess-core";

import { navigate } from "../../shared/router";
import { useAuth } from "../auth/auth-context";
import {
  gameRepository,
  LOCAL_OWNER,
  reportRepository,
  type SavedGame,
  type SavedReport,
} from "../../shared/db";
import { formatDate, formatResult } from "../../shared/format";
import styles from "./ProgressPage.module.css";

interface Entry {
  game: SavedGame;
  report: SavedReport;
  accuracy: number;
  acpl: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  weaknesses: WeaknessTag[];
}

const RECOMMENDATIONS: Record<string, string> = {
  "missed-mate": "Practicá mates en 1 y en 2 antes de pasar a partidas largas.",
  "blunders-opening":
    "Repasá los primeros 10 movimientos y no muevas dos veces la misma pieza sin motivo.",
  "blunders-middlegame": "Antes de cada jugada, mirá capturas, jaques y amenazas del rival.",
  "blunders-endgame": "Practicá finales de peones y reyes activos.",
  "mistakes-opening": "Desarrollá piezas y enrocá antes de lanzar ataques.",
  "mistakes-middlegame": "Compará tu jugada con la mejor del motor en las posiciones críticas.",
  "mistakes-endgame": "Estudiá la oposición y la técnica de coronación.",
};

function recommendationFor(label: string): string {
  if (label.includes("Mate disponible")) {
    return RECOMMENDATIONS["missed-mate"] as string;
  }

  const phase = label.includes("apertura")
    ? "opening"
    : label.includes("medio juego")
      ? "middlegame"
      : label.includes("final")
        ? "endgame"
        : null;

  if (phase) {
    const kind = label.includes("graves") ? "blunders" : "mistakes";
    return (
      RECOMMENDATIONS[`${kind}-${phase}`] ??
      "Repasá las jugadas marcadas y practicá posiciones similares."
    );
  }

  return "Repasá las jugadas marcadas y practicá posiciones similares.";
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function ProgressPage({ embedded = false }: { embedded?: boolean }) {
  const { user } = useAuth();
  const ownerId = user?.id ?? LOCAL_OWNER;
  const [games, setGames] = useState<SavedGame[]>([]);
  const [reports, setReports] = useState<SavedReport[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void (async () => {
      const [storedGames, storedReports] = await Promise.all([
        gameRepository.list(ownerId, 100),
        reportRepository.list(),
      ]);
      if (!active) return;
      setGames(storedGames);
      setReports(storedReports);
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [ownerId]);

  const entries = useMemo<Entry[]>(() => {
    const byId = new Map(games.map((game) => [game.id, game]));
    return reports
      .flatMap((report) => {
        const game = byId.get(report.gameId);
        if (!game) return [];
        const metrics = report.report.metrics[game.playerColor];
        const playerPlies = report.report.plies.filter((ply) => ply.color === game.playerColor);
        return [
          {
            game,
            report,
            accuracy: metrics.accuracy,
            acpl: metrics.acpl,
            blunders: playerPlies.filter((ply) => ply.classification === "blunder").length,
            mistakes: playerPlies.filter((ply) => ply.classification === "mistake").length,
            inaccuracies: playerPlies.filter((ply) => ply.classification === "inaccuracy").length,
            weaknesses: report.report.weaknesses,
          },
        ];
      })
      .slice(0, 20);
  }, [games, reports]);

  const summary = useMemo(() => {
    const accuracies = entries.map((entry) => entry.accuracy);
    const weaknessCount = new Map<string, { label: string; count: number }>();
    for (const entry of entries) {
      const seen = new Set<string>();
      for (const tag of entry.weaknesses) {
        if (seen.has(tag.label)) continue;
        seen.add(tag.label);
        const current = weaknessCount.get(tag.label);
        weaknessCount.set(tag.label, {
          label: tag.label,
          count: (current?.count ?? 0) + 1,
        });
      }
    }

    return {
      count: entries.length,
      averageAccuracy: average(accuracies),
      averageAcpl: average(entries.map((entry) => entry.acpl)),
      blunders: entries.reduce((sum, entry) => sum + entry.blunders, 0),
      mistakes: entries.reduce((sum, entry) => sum + entry.mistakes, 0),
      weaknesses: [...weaknessCount.values()]
        .sort((left, right) => right.count - left.count)
        .slice(0, 5),
    };
  }, [entries]);

  const trend = useMemo(() => entries.slice(0, 10).reverse(), [entries]);

  return (
    <section className={embedded ? styles.embedded : styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.kicker}>Tus partidas</p>
          <h1 className={styles.title}>Progreso</h1>
        </div>
        {!embedded && (
          <button type="button" className={styles.back} onClick={() => navigate("/")}>
            Volver al tablero
          </button>
        )}
      </header>

      {loading ? (
        <p className={styles.hint}>Cargando reportes…</p>
      ) : entries.length === 0 ? (
        <section className={styles.empty}>
          <h2 className={styles.cardTitle}>Todavía no hay reportes</h2>
          <p className={styles.hint}>
            Jugá o importá una partida y analizala con Stockfish. Después volvé acá para ver tus
            patrones y qué practicar.
          </p>
          <button type="button" className={styles.primary} onClick={() => navigate("/")}>
            Ir al tablero
          </button>
        </section>
      ) : (
        <>
          <section className={styles.stats} aria-label="Resumen">
            <article className={styles.stat}>
              <span className={styles.statValue}>{summary.count}</span>
              <span className={styles.statLabel}>partidas analizadas</span>
            </article>
            <article className={styles.stat}>
              <span className={styles.statValue}>{summary.averageAccuracy.toFixed(1)}%</span>
              <span className={styles.statLabel}>precisión media</span>
            </article>
            <article className={styles.stat}>
              <span className={styles.statValue}>{summary.averageAcpl.toFixed(0)}</span>
              <span className={styles.statLabel}>ACPL medio</span>
            </article>
            <article className={styles.stat}>
              <span className={styles.statValue}>{summary.blunders}</span>
              <span className={styles.statLabel}>errores graves</span>
            </article>
            <article className={styles.stat}>
              <span className={styles.statValue}>{summary.mistakes}</span>
              <span className={styles.statLabel}>errores</span>
            </article>
          </section>

          <div className={styles.grid}>
            <section className={styles.card} aria-labelledby="trend-title">
              <h2 id="trend-title" className={styles.cardTitle}>
                Precisión reciente
              </h2>
              <div className={styles.trend}>
                {trend.map((entry) => (
                  <div key={entry.report.gameId} className={styles.trendItem}>
                    <div className={styles.trendBarWrap}>
                      <div
                        className={styles.trendBar}
                        style={{ height: `${Math.max(entry.accuracy, 4)}%` }}
                        title={`${entry.accuracy.toFixed(1)}%`}
                      />
                    </div>
                    <span className={styles.trendValue}>{entry.accuracy.toFixed(0)}%</span>
                    <span className={styles.trendDate}>{formatDate(entry.game.finishedAt)}</span>
                  </div>
                ))}
              </div>
              <p className={styles.hint}>
                Últimas {trend.length} partidas, de izquierda a derecha.
              </p>
            </section>

            <section className={styles.card} aria-labelledby="weaknesses-title">
              <h2 id="weaknesses-title" className={styles.cardTitle}>
                Qué mejorar
              </h2>
              {summary.weaknesses.length === 0 ? (
                <p className={styles.hint}>No hay debilidades repetidas en estas partidas.</p>
              ) : (
                <ol className={styles.weaknesses}>
                  {summary.weaknesses.map((weakness) => (
                    <li key={weakness.label} className={styles.weakness}>
                      <div className={styles.weaknessHead}>
                        <strong>{weakness.label}</strong>
                        <span className={styles.weaknessCount}>
                          {weakness.count} {weakness.count === 1 ? "partida" : "partidas"}
                        </span>
                      </div>
                      <p className={styles.hint}>{recommendationFor(weakness.label)}</p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>

          <section className={styles.card} aria-labelledby="recent-title">
            <h2 id="recent-title" className={styles.cardTitle}>
              Partidas recientes
            </h2>
            <ul className={styles.list}>
              {entries.slice(0, 8).map((entry) => (
                <li key={entry.report.gameId} className={styles.item}>
                  <div>
                    <span className={styles.result}>{formatResult(entry.game.result)}</span>
                    <span className={styles.meta}>
                      {formatDate(entry.game.finishedAt)} · {entry.game.moveCount} jugadas
                      {entry.game.levelId === "imported" ? " · importada" : ""}
                    </span>
                  </div>
                  <div className={styles.itemMetrics}>
                    <span>{entry.accuracy.toFixed(1)}%</span>
                    <span className={styles.meta}>ACPL {entry.acpl.toFixed(0)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </section>
  );
}
