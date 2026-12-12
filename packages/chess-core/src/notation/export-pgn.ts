import { defaultGame, extend, makePgn, type PgnNodeData } from "chessops/pgn";

export interface ExportPgnInput {
  moves: readonly { san: string }[];
  headers?: Record<string, string>;
  /** Resultado PGN: 1-0, 0-1, 1/2-1/2 o *. */
  result?: string;
}

/**
 * Serializa una partida a PGN. Los encabezados por defecto se completan con
 * los provistos y el resultado se escribe en el token final.
 */
export function exportPgn(input: ExportPgnInput): string {
  const game = defaultGame<PgnNodeData>(() => new Map(Object.entries(input.headers ?? {})));

  for (const [key, value] of Object.entries(input.headers ?? {})) {
    game.headers.set(key, value);
  }
  game.headers.set("Result", input.result ?? "*");

  // `extend` muta el nodo raíz y devuelve el último hijo: no se reasigna.
  extend(
    game.moves,
    input.moves.map((move) => ({ san: move.san })),
  );

  return makePgn(game);
}
