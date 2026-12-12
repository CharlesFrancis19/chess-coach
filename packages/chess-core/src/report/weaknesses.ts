import type { Phase } from "../model/index.js";
import type { PlyAnalysis, WeaknessTag } from "./types.js";

const PHASE_LABEL: Record<Phase, string> = {
  opening: "la apertura",
  middlegame: "el medio juego",
  endgame: "el final",
};

/** Agrupa errores en etiquetas con la lista de jugadas que las sostienen. */
export function computeWeaknesses(plies: readonly PlyAnalysis[]): WeaknessTag[] {
  const tags = new Map<string, WeaknessTag>();

  const add = (id: string, label: string, ply: number) => {
    const current = tags.get(id);
    if (current) {
      current.plies.push(ply);
      current.count += 1;
      return;
    }
    tags.set(id, { id, label, plies: [ply], count: 1 });
  };

  for (const ply of plies) {
    if (ply.classification === "blunder") {
      add(`blunders-${ply.phase}`, `Errores graves en ${PHASE_LABEL[ply.phase]}`, ply.ply);
    } else if (ply.classification === "mistake") {
      add(`mistakes-${ply.phase}`, `Errores en ${PHASE_LABEL[ply.phase]}`, ply.ply);
    }

    if (ply.mateBefore !== undefined && ply.mateBefore > 0) {
      add("missed-mate", "Mate disponible no encontrado", ply.ply);
    }
  }

  return [...tags.values()].sort((left, right) => {
    if (right.count !== left.count) {
      return right.count - left.count;
    }
    return left.id.localeCompare(right.id);
  });
}
