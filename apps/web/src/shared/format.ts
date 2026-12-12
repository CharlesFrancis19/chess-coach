import type { PgnResult } from "@hearty22/chess-core";

/** Reloj en formato mm:ss; bajo 20 segundos muestra décimas. */
export function formatClock(ms: number): string {
  const safe = Math.max(0, ms);
  if (safe < 20_000) {
    return (safe / 1000).toFixed(1);
  }

  const totalSeconds = Math.floor(safe / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Evaluación en peones, o mate. */
export function formatEvaluation(cp: number | undefined, mate: number | undefined): string {
  if (mate !== undefined) {
    return mate > 0 ? `#${mate}` : `#-${Math.abs(mate)}`;
  }
  if (cp === undefined) {
    return "—";
  }
  const pawns = cp / 100;
  return `${pawns >= 0 ? "+" : ""}${pawns.toFixed(2)}`;
}

export function formatResult(result: PgnResult): string {
  switch (result) {
    case "1-0":
      return "Ganaron blancas";
    case "0-1":
      return "Ganaron negras";
    case "1/2-1/2":
      return "Tablas";
    default:
      return "En curso";
  }
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
