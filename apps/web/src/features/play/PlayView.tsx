import { useEffect, useRef, useState } from "react";
import type { PieceDropHandlerArgs } from "react-chessboard";
import {
  createClock,
  createGame,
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
  type GameState,
} from "@hearty22/chess-core";
import { getLevel, movetimeFor, type WasmAnalyzer } from "@hearty22/chess-engine";

import { useFlagWatcher } from "../../entities/clock/useFlagWatcher";
import type { EngineStatus } from "../../entities/engine/useEngine";
import { useAuth } from "../auth/auth-context";
import { AnalysisPanel } from "../analysis/AnalysisPanel";
import { BoardPanel } from "./BoardPanel";
import { SettingsPanel } from "../settings/SettingsPanel";
import { gameRepository, LOCAL_OWNER, type SavedGame } from "../../shared/db";
import { pushGame } from "../../shared/games-api";
import { formatResult } from "../../shared/format";
import { DEFAULT_SETTINGS, getTimeControl, type GameSettings } from "../../shared/settings";
import styles from "./PlayView.module.css";

type PromotionPiece = "q" | "r" | "b" | "n";

interface PlayViewProps {
  analyzer: React.RefObject<WasmAnalyzer | null>;
  engineStatus: EngineStatus;
  active: boolean;
  onAnalyzeGame: (gameId: string) => void;
  onGameStatusChange?: (status: { started: boolean; active: boolean }) => void;
}

function opposite(color: Color): Color {
  return color === "white" ? "black" : "white";
}

function statusText(
  game: GameState,
  thinking: boolean,
  playerColor: Color,
  turn: Color,
  started: boolean,
): string {
  if (!started) {
    return "La partida empieza cuando toques Empezar partida.";
  }
  if (game.status === "checkmate") {
    return game.result === (playerColor === "white" ? "1-0" : "0-1")
      ? "Jaque mate. Ganaste."
      : "Jaque mate. Perdiste.";
  }
  if (game.status === "stalemate") return "Ahogado. Tablas.";
  if (game.status === "draw") return "Tablas por material insuficiente.";
  if (game.status === "resigned") return "Te rendiste.";
  if (game.status === "timeout") {
    return game.flaggedBy === playerColor
      ? "Te quedaste sin tiempo."
      : "El rival se quedó sin tiempo.";
  }
  if (thinking) return "El motor está pensando…";
  return turn === playerColor ? "Tu turno." : "Turno del motor…";
}

export function PlayView({
  analyzer,
  engineStatus,
  active,
  onAnalyzeGame,
  onGameStatusChange,
}: PlayViewProps) {
  const { user } = useAuth();
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [started, setStarted] = useState(false);
  const [game, setGame] = useState<GameState>(() => createGame());
  const [clock, setClock] = useState<ClockState | null>(null);
  const [gameId, setGameId] = useState<string>(() => crypto.randomUUID());
  const [startedAt, setStartedAt] = useState(() => new Date().toISOString());
  const [thinking, setThinking] = useState(false);
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedGame, setSavedGame] = useState<SavedGame | null>(null);

  const savedRef = useRef<string | null>(null);
  const engineBusy = useRef(false);
  const gameToken = useRef(0);

  const turn: Color = game.moves.length % 2 === 0 ? "white" : "black";
  const engineColor = opposite(settings.playerColor);
  const ownerId = user?.id ?? LOCAL_OWNER;

  useEffect(() => {
    onGameStatusChange?.({ started, active: game.status === "active" });
  }, [started, game.status, onGameStatusChange]);

  useFlagWatcher(clock, active && started && game.status === "active", (side) => {
    setGame((current) => (current.status === "active" ? flagOnTime(current, side) : current));
  });

  useEffect(() => {
    if (!active) {
      setClock((current) => (current ? pauseClock(current, Date.now()) : current));
      return;
    }
    if (!started || game.status !== "active") {
      return;
    }
    setClock((current) => {
      if (!current || current.running !== null || current.flagged !== null) {
        return current;
      }
      return startClock(current, turn, Date.now());
    });
  }, [active, started, game.status, turn]);

  useEffect(() => {
    if (!active) {
      return;
    }
    if (engineStatus !== "ready" || !analyzer.current) {
      return;
    }
    if (!started || game.status !== "active" || turn !== engineColor || engineBusy.current) {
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
        if (token !== gameToken.current || !active) {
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
  }, [active, engineStatus, analyzer, started, game, turn, engineColor, settings.levelId, clock]);

  useEffect(() => {
    if (!started || game.status === "active" || savedRef.current === gameId) {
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
          await pushGame(record)
            .then(() => gameRepository.markSynced(record.id, new Date().toISOString()))
            .catch(() => undefined);
        }
        setSavedGame(record);
      } catch {
        setNotice("No se pudo guardar la partida");
      }
    })();
  }, [started, game, gameId, settings, startedAt, ownerId, user]);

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
    if (
      !active ||
      !started ||
      !targetSquare ||
      thinking ||
      game.status !== "active" ||
      turn !== settings.playerColor
    ) {
      return false;
    }
    if (needsPromotion(game, sourceSquare, targetSquare)) {
      setPromotion({ from: sourceSquare, to: targetSquare });
      return true;
    }
    return commitMove(`${sourceSquare}${targetSquare}`);
  }

  function handlePromote(piece: PromotionPiece): void {
    if (!promotion) return;
    commitMove(`${promotion.from}${promotion.to}${piece}`);
    setPromotion(null);
  }

  function handleResign(): void {
    if (!started || game.status !== "active") return;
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
    setSavedGame(null);
    setStarted(true);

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

  return (
    <section className={styles.page} aria-label="Jugar contra el motor">
      {!active && started && game.status === "active" && (
        <div className={styles.paused}>
          <strong>Partida pausada.</strong> El reloj y el motor están detenidos.
        </div>
      )}

      <div className={styles.layout}>
        <div className={styles.boardArea}>
          <BoardPanel
            game={game}
            fen={game.fen}
            interactive={active && started && game.status === "active"}
            clock={clock}
            playerColor={settings.playerColor}
            thinking={thinking}
            statusText={statusText(game, thinking, settings.playerColor, turn, started)}
            notice={notice}
            promotion={promotion}
            onDrop={handleDrop}
            onPromote={handlePromote}
            onCancelPromotion={() => setPromotion(null)}
            onResign={handleResign}
            onRetryEngine={() => setNotice(null)}
          />

          <div className={styles.resultRow}>
            <span className={styles.result}>
              {started
                ? `${formatResult(game.result)} · ${game.moves.length} jugadas`
                : "Sin iniciar"}
            </span>
            {savedGame && game.status !== "active" && (
              <button
                type="button"
                className={styles.analyzeLink}
                onClick={() => onAnalyzeGame(savedGame.id)}
              >
                Ver análisis de esta partida →
              </button>
            )}
          </div>
        </div>

        <aside className={styles.sidebar}>
          <SettingsPanel settings={settings} onStart={handleStart} />
          <AnalysisPanel
            analyzer={analyzer}
            fen={game.fen}
            ready={engineStatus === "ready"}
            onNotice={setNotice}
          />
          <section className={styles.note}>
            <p className={styles.noteKicker}>Cómo funciona</p>
            <p>
              La partida no corre hasta que toques <strong>Empezar partida</strong>. Si cambiás a
              Analizar, el reloj se pausa y podés volver cuando quieras.
            </p>
          </section>
          {engineStatus !== "ready" && (
            <p className={styles.engineHint}>
              {engineStatus === "loading"
                ? "Cargando Stockfish…"
                : "El motor no está disponible. Reintentá desde la barra superior."}
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}
