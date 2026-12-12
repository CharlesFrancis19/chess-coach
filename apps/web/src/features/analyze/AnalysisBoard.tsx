import { Chessboard } from "react-chessboard";
import type { Color } from "@hearty22/chess-core";

import styles from "./AnalysisBoard.module.css";

interface AnalysisBoardProps {
  fen: string;
  orientation: Color;
  whiteName?: string;
  blackName?: string;
  bestUci?: string;
  playedUci?: string;
}

function arrowFor(uci: string | undefined, color: string) {
  if (!uci || uci.length < 4) return [];
  return [
    {
      startSquare: uci.slice(0, 2),
      endSquare: uci.slice(2, 4),
      color,
    },
  ];
}

function playedSquares(uci: string | undefined) {
  if (!uci || uci.length < 4) return {};
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  return {
    [from]: { boxShadow: "inset 0 0 0 3px rgb(178 58 43 / 55%)" },
    [to]: { boxShadow: "inset 0 0 0 3px rgb(178 58 43 / 75%)" },
  };
}

export function AnalysisBoard({
  fen,
  orientation,
  whiteName,
  blackName,
  bestUci,
  playedUci,
}: AnalysisBoardProps) {
  const top: Color = orientation === "white" ? "black" : "white";
  const bottom: Color = orientation;
  const nameFor = (color: Color) =>
    (color === "white" ? whiteName : blackName) ?? (color === "white" ? "Blancas" : "Negras");

  return (
    <section className={styles.wrap} aria-label="Tablero de análisis">
      <div className={styles.playerRow}>
        <span className={styles.player}>{nameFor(top)}</span>
        <span className={styles.side}>{top === "white" ? "Blancas" : "Negras"}</span>
      </div>
      <div className={styles.board}>
        <Chessboard
          options={{
            position: fen,
            boardOrientation: orientation,
            allowDragging: false,
            arrows: arrowFor(bestUci, "rgb(44 92 131 / 85%)"),
            squareStyles: playedSquares(playedUci),
            animationDurationInMs: 160,
            boardStyle: { borderRadius: "4px", overflow: "hidden" },
            darkSquareStyle: { backgroundColor: "var(--board-dark)" },
            lightSquareStyle: { backgroundColor: "var(--board-light)" },
            darkSquareNotationStyle: { color: "rgb(242 236 223 / 55%)", fontSize: "0.56rem" },
            lightSquareNotationStyle: { color: "rgb(23 25 21 / 45%)", fontSize: "0.56rem" },
          }}
        />
      </div>
      <div className={styles.playerRow}>
        <span className={styles.player}>{nameFor(bottom)}</span>
        <span className={styles.side}>{bottom === "white" ? "Blancas" : "Negras"}</span>
      </div>
    </section>
  );
}
