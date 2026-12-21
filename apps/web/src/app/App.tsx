import { useEffect, useRef, useState } from "react";
import type { PieceDropHandlerArgs } from "react-chessboard";
import {
  createClock,
  createGame,
  exportPgn,
  flagOnTime,
  isFlagged,
  needsPromotion,
  pauseClock,
  playUci,
  resign,
  startClock,
  switchTurn,
  type ClockState,
  type Color,
  type GameState,
} from "@hearty22/chess-core";
import { getLevel, movetimeFor } from "@hearty22/chess-engine";

import { useNow } from "../entities/clock/useNow";
import { useEngine } from "../entities/engine/useEngine";
import { AnalysisPanel } from "../features/analysis/AnalysisPanel";
import { HistoryPanel } from "../features/history/HistoryPanel";
import { BoardPanel } from "../features/play/BoardPanel";
import { SettingsPanel } from "../features/settings/SettingsPanel";
import { gameRepository, type SavedGame } from "../shared/db";
import { formatResult } from "../shared/format";
import { DEFAULT_SETTINGS, getTimeControl, type GameSettings } from "../shared/settings";
import styles from "./App.module.css";

type PromotionPiece = "q" | "r" | "b" | "n";

function opposite(color: Color): Color {
  return color === "white" ? "black" : "white";
}

function statusTextFor(
  game: GameState,
  thinking: boolean,
  playerColor: Color,
  turn: Color,
): string {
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
  const [gameId, setGameId] = useState(() => crypto.randomUUID());
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString());
  const [thinking, setThinking] = useState(false);
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<SavedGame[]>([]);
  const [engineAttempt, setEngineAttempt] = useState(0);

  const savedRef = useRef<string | null>(null);
  const engineBusy = useRef(false);
  const gameToken = useRef(0);

  const turn: Color = game.moves.length % 2 === 0 ? "white" : "black";
  const engineColor = opposite(settings.playerColor);
  const clockActive = Boolean(clock && clock.running && game.status === "active");
  const now = useNow(clockActive);

  useEffect(() => {
    void gameRepository
      .list()
      .then(setHistory)
      .catch(() => setNotice("No se pudo leer el historial"));
  }, []);

  useEffect(() => {
    if (!clock || game.status !== "active" || !clock.running) {
      return;
    }
    if (!isFlagged(clock, clock.running, now)) {
      return;
    }
    setGame(flagOnTime(game, clock.running));
  }, [now, clock, game]);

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
    };

    void gameRepository
      .save(record)
      .then(() => gameRepository.list())
      .then(setHistory)
      .catch(() => setNotice("No se pudo guardar la partida"));
  }, [game, gameId, settings, startedAt]);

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

  function handleStart(next: GameSettings): void {
    gameToken.current += 1;
    savedRef.current = null;
    setSettings(next);
    setGame(createGame());
    setGameId(crypto.randomUUID());
    setStartedAt(new Date().toISOString());
    setPromotion(null);
    setNotice(null);
    setThinking(false);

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
        <div className={styles.engine}>
          <span className={`${styles.badge} ${styles[engineStatus]}`}>{engineLabel}</span>
          {engineError && (
            <button type="button" className={styles.retry} onClick={retry}>
              Reintentar
            </button>
          )}
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.boardArea}>
          <BoardPanel
            game={game}
            clock={clock}
            now={now}
            playerColor={settings.playerColor}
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
          <p className={styles.resultLine}>
            {formatResult(game.result)} · {game.moves.length} jugadas
          </p>
        </div>

        <aside className={styles.sidebar}>
          <SettingsPanel settings={settings} onStart={handleStart} />
          <AnalysisPanel
            analyzer={analyzer}
            fen={game.fen}
            ready={engineStatus === "ready"}
            onNotice={setNotice}
          />
          <HistoryPanel games={history} />
        </aside>
      </main>

      <footer className={styles.footer}>
        <span>Stockfish 19 · lite single-threaded · GPL-3.0</span>
        <span>Datos locales en IndexedDB. Nada se envía a un servidor.</span>
      </footer>
    </div>
  );
}
