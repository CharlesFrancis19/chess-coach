export interface InfoUpdate {
  depth?: number;
  seldepth?: number;
  multipv?: number;
  /** Centipeones desde la perspectiva del lado que mueve. */
  cp?: number;
  /** Mate desde la perspectiva del lado que mueve. */
  mate?: number;
  bound?: "lower" | "upper";
  pvUci?: string[];
  nodes?: number;
  nps?: number;
  timeMs?: number;
}

function toInt(value: string | undefined): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? undefined : parsed;
}

/**
 * Parsea una línea `info` de UCI. Devuelve `null` si la línea no es de análisis.
 * Es tolerante: ignora tokens desconocidos y campos incompletos.
 */
export function parseInfo(line: string): InfoUpdate | null {
  const tokens = line.trim().split(/\s+/);
  if (tokens[0] !== "info") {
    return null;
  }

  const update: InfoUpdate = {};

  for (let index = 1; index < tokens.length; index += 1) {
    const token = tokens[index];

    switch (token) {
      case "depth": {
        const value = toInt(tokens[index + 1]);
        if (value !== undefined) {
          update.depth = value;
          index += 1;
        }
        break;
      }
      case "seldepth": {
        const value = toInt(tokens[index + 1]);
        if (value !== undefined) {
          update.seldepth = value;
          index += 1;
        }
        break;
      }
      case "multipv": {
        const value = toInt(tokens[index + 1]);
        if (value !== undefined) {
          update.multipv = value;
          index += 1;
        }
        break;
      }
      case "nodes": {
        const value = toInt(tokens[index + 1]);
        if (value !== undefined) {
          update.nodes = value;
          index += 1;
        }
        break;
      }
      case "nps": {
        const value = toInt(tokens[index + 1]);
        if (value !== undefined) {
          update.nps = value;
          index += 1;
        }
        break;
      }
      case "time": {
        const value = toInt(tokens[index + 1]);
        if (value !== undefined) {
          update.timeMs = value;
          index += 1;
        }
        break;
      }
      case "score": {
        const kind = tokens[index + 1];
        const value = toInt(tokens[index + 2]);
        if ((kind === "cp" || kind === "mate") && value !== undefined) {
          if (kind === "cp") {
            update.cp = value;
          } else {
            update.mate = value;
          }
          index += 2;

          const bound = tokens[index + 1];
          if (bound === "lowerbound") {
            update.bound = "lower";
            index += 1;
          } else if (bound === "upperbound") {
            update.bound = "upper";
            index += 1;
          }
        }
        break;
      }
      case "pv": {
        update.pvUci = tokens.slice(index + 1).filter((move) => move.length > 0);
        index = tokens.length;
        break;
      }
      default:
        break;
    }
  }

  return update;
}

/** Extrae la jugada de una línea `bestmove`. Devuelve `null` si no hay jugada. */
export function parseBestMove(line: string): string | null {
  const match = /^bestmove\s+(\S+)/.exec(line.trim());
  const move = match?.[1];
  if (!move || move === "0000" || move === "(none)") {
    return null;
  }
  return move;
}
