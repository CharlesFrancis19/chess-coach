import { useEffect, useRef, useState } from "react";
import type { PieceDropHandlerArgs } from "react-chessboard";
import {
  createClock,
  createGame,
  createGameFromPgn,
  exportPgn,
  flagOnTime,
  needsPromotion,
  pauseClock,
  playUci,
  resign,
  startClock,
  switchTurn,
  type ClockState,
  type Color,
  type GameMeta,
  type GameReport,
  type GameState,
} from "@hearty22/chess-core";
import { getLevel, movetimeFor } from "@hearty22/chess-engine";

import { analyzeGame } from "../entities/analysis/analyze-game";
import { useFlagWatcher } from "../entities/clock/useFlagWatcher";
import { useEngine } from "../entities/engine/useEngine";
import { AnalysisPanel } from "../features/analysis/AnalysisPanel";
import { HistoryPanel } from "../features/history/HistoryPanel";
import { ImportPgnDialog, type ImportPgnInput } from "../features/import/ImportPgnDialog";
import { CoachPanel } from "../features/coach/CoachPanel";
import { useAuth } from "../features/auth/auth-context";
import { ReportPanel } from "../features/report/ReportPanel";
import { BoardPanel } from "../features/play/BoardPanel";
import { SettingsPanel } from "../features/settings/SettingsPanel";
import {
  evalCache,
  gameRepository,
  LOCAL_OWNER,
  reportRepository,
  type SavedGame,
} from "../shared/db";
import { pullGames, pullReport, pushGame, pushReport } from "../shared/games-api";
import { formatResult } from "../shared/format";
import { DEFAULT_SETTINGS, getTimeControl, type GameSettings } from "../shared/settings";
import { navigate } from "./router";
import styles from "./App.module.css";

type PromotionPiece = "q" | "r" | "b" | "n";

function opposite(color: Color): Color {
  return color === "white" ? "black" : "white";
}

function dateFromPgn(value: string | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4})[-.](\d{2})[-.](\d{2})/.exec(value);
  if (!match) return null;
  const date = new Date(`${match[1]}-${match[2]}-${match[3]}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function statusTextFor(
  game: GameState,
  thinking: boolean,
  playerColor: Color,
  turn: Color,
): string {
  if (game.status === "imported") {
    return `Partida importada · ${formatResult(game.result)}`;
  }
  if (game.status === "checkmate") {
    return game.result === (playerColor === "white" ? "1-0" : "0-1")
      ? "Jaque mate. Ganaste."
      : "Jaque mate. Perdiste.";
  }
  if (game.status === "stalemate") {
    return "Ahogado. Tablas.";
  }
  if (game.status === "draw") {
    return "Tablas por material insuficiente.";
  }
  if (game.status === "resigned") {
    return "Te rendiste.";
  }
  if (game.status === "timeout") {
    return game.flaggedBy === playerColor
      ? "Te quedaste sin tiempo."
      : "El rival se quedó sin tiempo.";
  }
  if (thinking) {
    return "El motor está pensando…";
  }
  return turn === playerColor ? "Tu turno." : "Turno del motor…";
}

export function App() {
  const { analyzer, status: engineStatus, error: engineError, retry } = useEngine();
  const { user, loading: authLoading, logout } = useAuth();
  const ownerId = user?.id ?? LOCAL_OWNER;
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [game, setGame] = useState<GameState>(() => createGame());
  const [clock, setClock] = useState<ClockState | null>(() => {
    const control = getTimeControl(DEFAULT_SETTINGS.timeControlId);
    if (control.initialMs <= 0) {
      return null;
    }
    return startClock(
      createClock({ initialMs: control.initialMs, incrementMs: control.incrementMs }),
      "white",
      Date.now(),
    );
  });
  const [gameId, setGameId] = useState<string>(() => crypto.randomUUID());
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString());
  const [thinking, setThinking] = useState(false);
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<SavedGame[]>([]);
  const [engineAttempt, setEngineAttempt] = useState(0);
  const [report, setReport] = useState<GameReport | null>(null);
  const [reportGameId, setReportGameId] = useState<string | null>(null);
  const [reportGameIds, setReportGameIds] = useState<Set<string>>(() => new Set());
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState<{
    phase: "base" | "deep";
    done: number;
    total: number;
  } | null>(null);
  const [reviewPly, setReviewPly] = useState<number | null>(null);
  const [localCount, setLocalCount] = useState(0);
  const [importing, setImporting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [currentPgn, setCurrentPgn] = useState<string | null>(null);
  const [players, setPlayers] = useState<{ white?: string; black?: string }>({});

  const savedRef = useRef<string | null>(null);
  const engineBusy = useRef(false);
  const gameToken = useRef(0);
  const analysisAbort = useRef<AbortController | null>(null);

  const turn: Color = game.moves.length % 2 === 0 ? "white" : "black";
  const engineColor = opposite(settings.playerColor);

  useEffect(() => {
    let active = true;

    const loadLocal = async (): Promise<void> => {
      const games = await gameRepository.list(ownerId);
      const local = await gameRepository.list(LOCAL_OWNER, 100);
      const entries = await reportRepository.list();
      if (!active) return;
      setHistory(games);
      setLocalCount(local.length);
      setReportGameIds(new Set(entries.map((entry) => entry.gameId)));
    };

    const sync = async (): Promise<void> => {
      await loadLocal();
      if (!user) return;

      try {
        for (const game of await gameRepository.listUnsynced(user.id)) {
          await pushGame(game);
          await gameRepository.markSynced(game.id, new Date().toISOString());
        }

        const remote = await pullGames();
        const localReports = await reportRepository.list();
        const reportIds = new Set(localReports.map((report) => report.gameId));

        for (const entry of remote) {
          const { hasReport, ...game } = entry;
          await gameRepository.save({
            ...game,
            ownerId: user.id,
            syncedAt: new Date().toISOString(),
          });
          const hasLocalReport = localReports.some((report) => report.gameId === game.id);
          if (hasReport) {
            reportIds.add(game.id);
            if (!hasLocalReport) {
              const remoteReport = await pullReport(game.id).catch(() => null);
              if (remoteReport) {
                await reportRepository.save({
                  gameId: game.id,
                  report: remoteReport,
                  createdAt: new Date().toISOString(),
                });
              }
            }
          } else {
            const localReport = localReports.find((report) => report.gameId === game.id);
            if (localReport) {
              await pushReport(game.id, localReport.report).catch(() => undefined);
              reportIds.add(game.id);
            }
          }
        }

        if (active) {
          setHistory(await gameRepository.list(user.id));
          setReportGameIds(reportIds);
        }
      } catch {
        if (active) {
          setNotice("No se pudo sincronizar. Las partidas quedan guardadas localmente.");
        }
      }
    };

    void sync().catch(() => {
      if (active) setNotice("No se pudo leer el historial");
    });

    return () => {
      active = false;
    };
  }, [user, ownerId]);

  useFlagWatcher(clock, game.status === "active", (side) => {
    setGame((current) => (current.status === "active" ? flagOnTime(current, side) : current));
  });

  useEffect(() => {
    if (engineStatus !== "ready" || !analyzer.current) {
      return;
    }
    if (game.status !== "active" || turn !== engineColor || engineBusy.current) {
      return;
    }

    engineBusy.current = true;
    setThinking(true);
    const token = gameToken.current;

    const run = async () => {
      try {
        const level = getLevel(settings.levelId);
        const remainingMs = clock
          ? clock[engineColor === "white" ? "whiteMs" : "blackMs"]
          : Infinity;
        const movetimeMs = Number.isFinite(remainingMs)
          ? movetimeFor(level, remainingMs)
          : level.movetimeMs;

        const uci = await analyzer.current!.bestMove(game.fen, {
          skill: level.skill,
          movetimeMs,
        });

        if (token !== gameToken.current) {
          return;
        }

        const next = playUci(game, uci);
        setGame(next);
        setClock((current) =>
          current
            ? switchTurn(current, next.moves.length % 2 === 0 ? "white" : "black", Date.now())
            : current,
        );
      } catch (cause) {
        if (token === gameToken.current) {
          setNotice(cause instanceof Error ? cause.message : "El motor no pudo jugar");
        }
      } finally {
        engineBusy.current = false;
        setThinking(false);
      }
    };

    void run();
  }, [engineStatus, analyzer, game, turn, engineColor, settings.levelId, clock, engineAttempt]);

  useEffect(() => {
    if (game.status === "active" || savedRef.current === gameId) {
      return;
    }
    savedRef.current = gameId;
    setClock((current) => (current ? pauseClock(current, Date.now()) : current));

    const pgn = exportPgn({
      moves: game.moves,
      headers: {
        Event: "Chess Coach",
        White: settings.playerColor === "white" ? "Jugador" : `Motor (${settings.levelId})`,
        Black: settings.playerColor === "black" ? "Jugador" : `Motor (${settings.levelId})`,
        Date: startedAt.slice(0, 10).replace(/-/g, "."),
      },
      result: game.result,
    });

    const record: SavedGame = {
      id: gameId,
      createdAt: startedAt,
      finishedAt: new Date().toISOString(),
      result: game.result,
      pgn,
      levelId: settings.levelId,
      timeControlId: settings.timeControlId,
      playerColor: settings.playerColor,
      moveCount: game.moves.length,
      ownerId,
    };

    void (async () => {
      try {
        await gameRepository.save(record);
        if (user) {
          try {
            await pushGame(record);
            await gameRepository.markSynced(record.id, new Date().toISOString());
          } catch {
            setNotice("Partida guardada localmente. Se sincroniza al volver a entrar.");
          }
        }
        setHistory(await gameRepository.list(ownerId));
      } catch {
        setNotice("No se pudo guardar la partida");
      }
    })();
  }, [game, gameId, settings, startedAt, ownerId, user]);

  function commitMove(uci: string): boolean {
    try {
      const next = playUci(game, uci);
      setGame(next);
      setNotice(null);
      setClock((current) =>
        current
          ? switchTurn(current, next.moves.length % 2 === 0 ? "white" : "black", Date.now())
          : current,
      );
      return true;
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Jugada inválida");
      return false;
    }
  }

  function handleDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean {
    if (!targetSquare || thinking || game.status !== "active" || turn !== settings.playerColor) {
      return false;
    }
    if (needsPromotion(game, sourceSquare, targetSquare)) {
      setPromotion({ from: sourceSquare, to: targetSquare });
      return true;
    }
    return commitMove(`${sourceSquare}${targetSquare}`);
  }

  function handlePromote(piece: PromotionPiece): void {
    if (!promotion) {
      return;
    }
    commitMove(`${promotion.from}${promotion.to}${piece}`);
    setPromotion(null);
  }

  function handleResign(): void {
    if (game.status !== "active") {
      return;
    }
    setGame(resign(game, settings.playerColor));
    setPromotion(null);
  }

  async function showGame(record: SavedGame, loaded: GameState, meta: GameMeta): Promise<void> {
    gameToken.current += 1;
    savedRef.current = record.id;
    analysisAbort.current?.abort();

    setSettings({
      levelId: record.levelId === "imported" ? DEFAULT_SETTINGS.levelId : record.levelId,
      timeControlId:
        record.timeControlId === "imported" ? DEFAULT_SETTINGS.timeControlId : record.timeControlId,
      playerColor: record.playerColor,
    });
    setGame(loaded);
    setGameId(record.id);
    setStartedAt(record.createdAt);
    setCurrentPgn(record.pgn);
    setPlayers({ white: meta.white, black: meta.black });
    setClock(null);
    setPromotion(null);
    setNotice(null);
    setThinking(false);
    setReport(null);
    setReportGameId(null);
    setReviewPly(null);
    setAnalyzing(false);
    setProgress(null);

    let saved = await reportRepository.get(record.id);

    if (!saved && user) {
      try {
        const remote = await pullReport(record.id);
        if (remote) {
          saved = { gameId: record.id, report: remote, createdAt: new Date().toISOString() };
          await reportRepository.save(saved);
          setReportGameIds((current) => new Set(current).add(record.id));
        }
      } catch {
        // Sin red: la partida se abre igual y se puede analizar de nuevo.
      }
    }

    if (saved && savedRef.current === record.id) {
      setReport(saved.report);
      setReportGameId(record.id);
      setReviewPly(saved.report.plies.length > 0 ? saved.report.plies.length - 1 : null);
    }
  }

  async function loadRecord(record: SavedGame): Promise<void> {
    const { game: loaded, meta } = createGameFromPgn(record.pgn);
    await showGame(record, loaded, meta);
  }

  async function handleImportPgn(input: ImportPgnInput): Promise<void> {
    const normalized = input.pgn.trim();
    const existing = (await gameRepository.list(ownerId, 100)).find(
      (game) => game.pgn.trim() === normalized,
    );

    if (existing) {
      await loadRecord(existing);
      setNotice("Esa partida ya estaba importada.");
      return;
    }

    const finishedAt = dateFromPgn(input.meta.headers.Date) ?? new Date().toISOString();
    const record: SavedGame = {
      id: crypto.randomUUID(),
      createdAt: finishedAt,
      finishedAt,
      result: input.game.result,
      pgn: normalized,
      levelId: "imported",
      timeControlId: "imported",
      playerColor: input.playerColor,
      moveCount: input.game.moves.length,
      ownerId,
    };

    await gameRepository.save(record);

    let syncError: string | null = null;
    if (user) {
      try {
        await pushGame(record);
        await gameRepository.markSynced(record.id, new Date().toISOString());
      } catch {
        syncError = "Partida importada localmente. Se sincroniza al volver a entrar.";
      }
    }

    setHistory(await gameRepository.list(ownerId));
    await showGame(record, input.game, input.meta);
    if (syncError) {
      setNotice(syncError);
    }
  }

  async function handleOpenGame(id: string): Promise<void> {
    const record = await gameRepository.get(id);
    if (!record) {
      setNotice("No se encontró la partida");
      return;
    }

    try {
      await loadRecord(record);
    } catch {
      setNotice("No se pudo abrir la partida");
    }
  }

  function handleStart(next: GameSettings): void {
    gameToken.current += 1;
    savedRef.current = null;
    setCurrentPgn(null);
    setPlayers({});
    setSettings(next);
    analysisAbort.current?.abort();
    setGame(createGame());
    setGameId(crypto.randomUUID());
    setStartedAt(new Date().toISOString());
    setPromotion(null);
    setNotice(null);
    setThinking(false);
    setReport(null);
    setReportGameId(null);
    setReviewPly(null);
    setAnalyzing(false);
    setProgress(null);

    const control = getTimeControl(next.timeControlId);
    if (control.initialMs > 0) {
      setClock(
        startClock(
          createClock({ initialMs: control.initialMs, incrementMs: control.incrementMs }),
          "white",
          Date.now(),
        ),
      );
    } else {
      setClock(null);
    }
  }

  function handleRetryEngine(): void {
    setNotice(null);
    setEngineAttempt((current) => current + 1);
  }

  async function handleAnalyzeGame(): Promise<void> {
    const instance = analyzer.current;
    if (!instance || analyzing) {
      return;
    }

    const controller = new AbortController();
    analysisAbort.current = controller;
    setAnalyzing(true);
    setProgress(null);
    setNotice(null);
    setReviewPly(null);

    try {
      const next = await analyzeGame({
        game,
        ...(currentPgn ? { pgn: currentPgn } : {}),
        analyzer: instance,
        cache: evalCache,
        depth: 12,
        deepDepth: 18,
        deepCount: 8,
        signal: controller.signal,
        onProgress: setProgress,
      });
      if (controller.signal.aborted) {
        return;
      }
      setReport(next);
      setReportGameId(gameId);
      await reportRepository.save({
        gameId,
        report: next,
        createdAt: new Date().toISOString(),
      });
      setReportGameIds((current) => new Set(current).add(gameId));
      if (user) {
        await pushReport(gameId, next).catch(() => {
          setNotice("Reporte guardado localmente. Se sincroniza al volver a entrar.");
        });
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setNotice(cause instanceof Error ? cause.message : "No se pudo analizar la partida");
      }
    } finally {
      setAnalyzing(false);
      setProgress(null);
      analysisAbort.current = null;
    }
  }

  async function handleOpenReport(id: string): Promise<void> {
    let saved = await reportRepository.get(id);

    if (!saved && user) {
      try {
        const remote = await pullReport(id);
        if (remote) {
          saved = { gameId: id, report: remote, createdAt: new Date().toISOString() };
          await reportRepository.save(saved);
          setReportGameIds((current) => new Set(current).add(id));
        }
      } catch {
        // Si falla la red se muestra el aviso de abajo.
      }
    }

    if (!saved) {
      setNotice("No se encontró el reporte");
      return;
    }
    setReport(saved.report);
    setReportGameId(id);
    setReviewPly(saved.report.plies.length > 0 ? saved.report.plies.length - 1 : null);
  }

  async function handleImportLocal(): Promise<void> {
    if (!user || importing || localCount === 0) {
      return;
    }

    setImporting(true);
    setNotice(null);

    try {
      const local = await gameRepository.list(LOCAL_OWNER, 100);
      const reports = await reportRepository.list();

      for (const game of local) {
        const owned: SavedGame = { ...game, ownerId: user.id };
        await gameRepository.save(owned);
        try {
          await pushGame(owned);
          await gameRepository.markSynced(owned.id, new Date().toISOString());
          const localReport = reports.find((report) => report.gameId === owned.id);
          if (localReport) {
            await pushReport(owned.id, localReport.report);
          }
        } catch {
          // Queda sin syncedAt para el próximo intento.
        }
      }

      setLocalCount(0);
      setHistory(await gameRepository.list(user.id));
      setNotice("Partidas locales importadas a tu cuenta.");
    } finally {
      setImporting(false);
    }
  }

  async function handleLogout(): Promise<void> {
    await logout();
    navigate("/");
  }

  function handleExitReview(): void {
    setReviewPly(null);
    if (reportGameId !== gameId) {
      setReport(null);
      setReportGameId(null);
    }
  }

  const reviewing = reviewPly !== null && report !== null;
  const displayFen =
    reviewing && report && reviewPly !== null
      ? (report.plies[reviewPly]?.fenAfter ?? game.fen)
      : game.fen;
  const reportForCurrentGame = report !== null && reportGameId === gameId;

  const engineLabel =
    engineStatus === "ready"
      ? "Motor listo"
      : engineStatus === "loading"
        ? "Cargando motor…"
        : "Motor no disponible";

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <p className={styles.kicker}>Chess Coach</p>
          <h1 className={styles.title}>Análisis con evidencia</h1>
        </div>
        <div className={styles.headerRight}>
          <div className={styles.engine}>
            <span className={`${styles.badge} ${styles[engineStatus]}`}>{engineLabel}</span>
            {engineError && (
              <button type="button" className={styles.retry} onClick={retry}>
                Reintentar
              </button>
            )}
          </div>
          <button type="button" className={styles.importButton} onClick={() => setImportOpen(true)}>
            Importar PGN
          </button>
          <button
            type="button"
            className={styles.accountButton}
            onClick={() => navigate("/progress")}
          >
            Progreso
          </button>
          <button
            type="button"
            className={styles.accountButton}
            onClick={() => navigate("/settings")}
          >
            Configuración
          </button>
          {!authLoading &&
            (user ? (
              <div className={styles.account}>
                <span className={styles.email} title={user.email}>
                  {user.email}
                </span>
                <button
                  type="button"
                  className={styles.accountButton}
                  onClick={() => void handleLogout()}
                >
                  Salir
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={styles.accountButton}
                onClick={() => navigate("/login")}
              >
                Entrar
              </button>
            ))}
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.boardArea}>
          <BoardPanel
            game={game}
            fen={displayFen}
            interactive={!reviewing && game.status === "active"}
            clock={clock}
            playerColor={settings.playerColor}
            whiteName={players.white}
            blackName={players.black}
            thinking={thinking}
            statusText={statusTextFor(game, thinking, settings.playerColor, turn)}
            notice={notice}
            promotion={promotion}
            onDrop={handleDrop}
            onPromote={handlePromote}
            onCancelPromotion={() => setPromotion(null)}
            onResign={handleResign}
            onRetryEngine={handleRetryEngine}
          />
          <div className={styles.resultRow}>
            <p className={styles.resultLine}>
              {formatResult(game.result)} · {game.moves.length} jugadas
            </p>
            {reviewing && report && (
              <button type="button" className={styles.reviewExit} onClick={handleExitReview}>
                Volver {reportGameId === gameId ? "a la partida" : "al tablero"}
              </button>
            )}
          </div>

          {game.status !== "active" && !reportForCurrentGame && (
            <div className={styles.analyzeBar}>
              {analyzing ? (
                <>
                  <span className={styles.progress}>
                    {progress
                      ? `${progress.phase === "deep" ? "Profundizando" : "Analizando"} ${progress.done}/${progress.total}`
                      : "Preparando análisis…"}
                  </span>
                  <button
                    type="button"
                    className={styles.cancelAnalysis}
                    onClick={() => analysisAbort.current?.abort()}
                  >
                    Cancelar
                  </button>
                </>
              ) : (
                <>
                  <span className={styles.progress}>Profundidad 12 · 18 en los peores errores</span>
                  <button
                    type="button"
                    className={styles.analyzeButton}
                    onClick={() => void handleAnalyzeGame()}
                    disabled={engineStatus !== "ready"}
                  >
                    Analizar partida
                  </button>
                </>
              )}
            </div>
          )}

          {reviewing && report && (
            <p className={styles.reviewHint}>
              Revisando jugada {Math.floor((reviewPly ?? 0) / 2) + 1} ·{" "}
              {report.plies[reviewPly ?? 0]?.san ?? ""}
            </p>
          )}

          {report && (
            <>
              <ReportPanel
                report={report}
                selectedPly={reviewPly}
                onSelectPly={(ply) => setReviewPly(ply)}
              />
              <CoachPanel report={report} onSelectPly={(ply) => setReviewPly(ply)} />
            </>
          )}
        </div>

        <aside className={styles.sidebar}>
          <SettingsPanel settings={settings} onStart={handleStart} />
          <AnalysisPanel
            analyzer={analyzer}
            fen={game.fen}
            ready={engineStatus === "ready"}
            onNotice={setNotice}
          />
          <HistoryPanel
            games={history}
            reportGameIds={reportGameIds}
            localCount={user ? localCount : 0}
            importing={importing}
            onImportLocal={() => void handleImportLocal()}
            onOpenReport={(id) => void handleOpenReport(id)}
            onOpenGame={(id) => void handleOpenGame(id)}
          />
        </aside>
      </main>

      <ImportPgnDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={handleImportPgn}
      />

      <footer className={styles.footer}>
        <span>Stockfish 19 · lite single-threaded · GPL-3.0</span>
        <span>
          Partidas locales en IndexedDB; con cuenta también en el servidor. La API key nunca sale de
          tu navegador salvo hacia el proveedor elegido.
        </span>
      </footer>
    </div>
  );
}
