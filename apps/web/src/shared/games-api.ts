import type { GameReport } from "@hearty22/chess-core";

import type { SavedGame } from "../shared/db";
import { apiFetch } from "../shared/api";

export interface RemoteGame extends SavedGame {
  hasReport: boolean;
}

async function errorMessage(response: Response, fallback: string): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { error?: string } | null;
  return payload?.error ?? fallback;
}

export async function pushGame(game: SavedGame): Promise<void> {
  const response = await apiFetch("/api/games", {
    method: "POST",
    body: JSON.stringify({
      id: game.id,
      pgn: game.pgn,
      result: game.result,
      levelId: game.levelId,
      timeControlId: game.timeControlId,
      playerColor: game.playerColor,
      moveCount: game.moveCount,
      createdAt: game.createdAt,
      finishedAt: game.finishedAt,
    }),
  });

  if (!response.ok) {
    throw new Error(await errorMessage(response, "No se pudo sincronizar la partida"));
  }
}

export async function pushReport(gameId: string, report: GameReport): Promise<void> {
  const response = await apiFetch(`/api/games/${gameId}/report`, {
    method: "PUT",
    body: JSON.stringify(report),
  });

  if (!response.ok) {
    throw new Error(await errorMessage(response, "No se pudo sincronizar el reporte"));
  }
}

export async function pullGames(): Promise<RemoteGame[]> {
  const response = await apiFetch("/api/games?limit=20");
  if (!response.ok) {
    throw new Error(await errorMessage(response, "No se pudo leer el historial"));
  }
  const payload = (await response.json()) as { games: RemoteGame[] };
  return payload.games;
}

export async function pullReport(gameId: string): Promise<GameReport | null> {
  const response = await apiFetch(`/api/games/${gameId}/report`);
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(await errorMessage(response, "No se pudo leer el reporte"));
  }
  const payload = (await response.json()) as { report: GameReport };
  return payload.report;
}

export interface CoachSettings {
  provider: string;
  model: string;
  reasoning: string;
}

export async function pullSettings(): Promise<CoachSettings | null> {
  const response = await apiFetch("/api/settings");
  if (!response.ok) {
    return null;
  }
  const payload = (await response.json()) as { settings: CoachSettings };
  return payload.settings;
}

export async function pushSettings(settings: CoachSettings): Promise<void> {
  await apiFetch("/api/settings", {
    method: "PUT",
    body: JSON.stringify(settings),
  });
}
