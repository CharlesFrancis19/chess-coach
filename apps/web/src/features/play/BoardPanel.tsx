import { Chessboard, type PieceDropHandlerArgs } from "react-chessboard";
import { remaining, type ClockState, type Color, type GameState } from "@hearty22/chess-core";

import { useNow } from "../../entities/clock/useNow";
import { formatClock } from "../../shared/format";
import styles from "./BoardPanel.module.css";

interface BoardPanelProps {
  game: GameState;
  fen: string;
  interactive: boolean;
  clock: ClockState | null;
  playerColor: Color;
  whiteName?: string;
  blackName?: string;
  thinking: boolean;
  statusText: string;
  notice: string | null;
  promotion: { from: string; to: string } | null;
  onDrop: (args: PieceDropHandlerArgs) => boolean;
  onPromote: (piece: "q" | "r" | "b" | "n") => void;
  onCancelPromotion: () => void;
  onResign: () => void;
  onRetryEngine: () => void;
}

function remainingFor(clock: ClockState | null, side: Color, now: number): number | null {
  if (!clock) {
    return null;
  }
  return remaining(clock, side, now);
}

function Clock({
  clock,
  side,
  active,
}: {
  clock: ClockState | null;
  side: Color;
  active: boolean;
}) {
  const now = useNow(active);
  const label = clock ? formatClock(remainingFor(clock, side, now) ?? 0) : "Sin reloj";
  return <span className={active ? styles.clockActive : styles.clock}>{label}</span>;
}

export function BoardPanel({
  game,
  fen,
  interactive,
  clock,
  playerColor,
  whiteName,
  blackName,
  thinking,
  statusText,
  notice,
  promotion,
  onDrop,
  onPromote,
  onCancelPromotion,
  onResign,
  onRetryEngine,
}: BoardPanelProps) {
  const topColor: Color = playerColor === "white" ? "black" : "white";
  const bottomColor: Color = playerColor;
  const canMove = !thinking && game.status === "active";

  const activeSide = clock?.running ?? null;
  const nameFor = (color: Color): string =>
    (color === "white" ? whiteName : blackName) ?? (color === "white" ? "Blancas" : "Negras");

  return (
    <section className={styles.panel} aria-labelledby="board-title">
      <h2 id="board-title" className={styles.srOnly}>
        Tablero
      </h2>

      <div className={styles.playerRow}>
        <span className={styles.playerName}>{nameFor(topColor)}</span>
        <Clock clock={clock} side={topColor} active={activeSide === topColor} />
      </div>

      <div className={styles.boardWrap}>
        <Chessboard
          options={{
            position: fen,
            boardOrientation: playerColor,
            allowDragging: interactive && canMove,
            onPieceDrop: onDrop,
            animationDurationInMs: 150,
            boardStyle: { borderRadius: "10px", overflow: "hidden" },
            darkSquareStyle: { backgroundColor: "var(--board-dark)" },
            lightSquareStyle: { backgroundColor: "var(--board-light)" },
            alphaNotationStyle: { color: "rgb(22 22 22 / 45%)", fontSize: "0.62rem" },
            numericNotationStyle: { color: "rgb(22 22 22 / 45%)", fontSize: "0.62rem" },
          }}
        />

        {promotion && (
          <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Elegir pieza">
            <div className={styles.promotionCard}>
              <p>Promocionar a</p>
              <div className={styles.promotionButtons}>
                {(
                  [
                    ["q", "♕"],
                    ["r", "♖"],
                    ["b", "♗"],
                    ["n", "♘"],
                  ] as const
                ).map(([piece, symbol]) => (
                  <button
                    key={piece}
                    type="button"
                    onClick={() => onPromote(piece)}
                    aria-label={`Promocionar a ${piece}`}
                  >
                    {symbol}
                  </button>
                ))}
              </div>
              <button type="button" className={styles.cancel} onClick={onCancelPromotion}>
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      <div className={styles.playerRow}>
        <span className={styles.playerName}>{nameFor(bottomColor)}</span>
        <Clock clock={clock} side={bottomColor} active={activeSide === bottomColor} />
      </div>

      <div className={styles.statusRow}>
        <p className={styles.status}>
          {thinking && <span className={styles.dot} aria-hidden="true" />}
          {statusText}
        </p>
        <button
          type="button"
          className={styles.resign}
          onClick={onResign}
          disabled={game.status !== "active"}
        >
          Rendirse
        </button>
      </div>

      {notice && (
        <p className={styles.notice} role="alert">
          {notice}
          <button type="button" className={styles.retry} onClick={onRetryEngine}>
            Reintentar
          </button>
        </p>
      )}
    </section>
  );
}
