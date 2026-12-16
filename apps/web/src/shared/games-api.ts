import {
  coachSettingsSchema,
  gameInputSchema,
  gameReportResponseSchema,
  gameReportSchema,
  gamesResponseSchema,
  settingsResponseSchema,
  type CoachSettings,
  type RemoteGame as RemoteGameContract,
} from "@hearty22/chess-contracts";
import type { GameReport } from "@hearty22/chess-core";

import { apiFetch, expectOk, parseResponse } from "./api";
import type { SavedGame } from "./db";

export type RemoteGame = RemoteGameContract;

export async function pushGame(game: SavedGame): Promise<void> {
  const body = gameInputSchema.parse({
    id: game.id,
    pgn: game.pgn,
    result: game.result,
    levelId: game.levelId,
    timeControlId: game.timeControlId,
    playerColor: game.playerColor,
    moveCount: game.moveCount,
    createdAt: game.createdAt,
    finishedAt: game.finishedAt,
  });

  const response = await apiFetch("/api/games", {
    method: "POST",
    body: JSON.stringify(body),
  });

  await expectOk(response, "No se pudo sincronizar la partida");
}

export async function pushReport(gameId: string, report: GameReport): Promise<void> {
  const body = gameReportSchema.parse(report);
  const response = await apiFetch(`/api/games/${gameId}/report`, {
    method: "PUT",
    body: JSON.stringify(body),
  });

  await expectOk(response, "No se pudo sincronizar el reporte");
}

export async function pullGames(): Promise<RemoteGame[]> {
  const response = await apiFetch("/api/games?limit=20");
  const payload = await parseResponse(
    response,
    gamesResponseSchema,
    "No se pudo leer el historial",
  );
  return payload.games;
}

export async function pullReport(gameId: string): Promise<GameReport | null> {
  const response = await apiFetch(`/api/games/${gameId}/report`);
  if (response.status === 404) {
    return null;
  }
  const payload = await parseResponse(
    response,
    gameReportResponseSchema,
    "No se pudo leer el reporte",
  );
  return payload.report;
}

export async function pullSettings(): Promise<CoachSettings> {
  const response = await apiFetch("/api/settings");
  const payload = await parseResponse(
    response,
    settingsResponseSchema,
    "No se pudieron leer los ajustes",
  );
  return payload.settings;
}

export async function pushSettings(settings: CoachSettings): Promise<CoachSettings> {
  const body = coachSettingsSchema.parse(settings);
  const response = await apiFetch("/api/settings", {
    method: "PUT",
    body: JSON.stringify(body),
  });
  const payload = await parseResponse(
    response,
    settingsResponseSchema,
    "No se pudieron guardar los ajustes",
  );
  return payload.settings;
}
