import type { GameReport } from "@hearty22/chess-core";

import {
  LOCAL_OWNER,
  type GameRepository,
  type ReportRepository,
  type SavedGame,
} from "../../shared/db";
import type { RemoteGame } from "../../shared/games-api";

/** Lo que la sincronización necesita de la API; inyectable para tests. */
export interface LibraryApi {
  pushGame(game: SavedGame): Promise<void>;
  pushReport(gameId: string, report: GameReport): Promise<void>;
  pullGames(): Promise<RemoteGame[]>;
  pullReport(gameId: string): Promise<GameReport | null>;
}

export interface LibraryDeps {
  games: Pick<GameRepository, "list" | "listUnsynced" | "save" | "markSynced">;
  reports: Pick<ReportRepository, "save" | "list">;
  api: LibraryApi;
  now?: () => string;
}

export interface LibrarySnapshot {
  history: SavedGame[];
  reportIds: Set<string>;
  localCount: number;
}

export interface SyncResult {
  library: LibrarySnapshot;
  synced: boolean;
  error: string | null;
}

export const SYNC_ERROR_MESSAGE =
  "No se pudo sincronizar. Las partidas quedan guardadas localmente.";

function nowIso(deps: { now?: () => string }): string {
  return (deps.now ?? (() => new Date().toISOString()))();
}

/** Lee el historial local del usuario, los reportes conocidos y las partidas anónimas. */
export async function loadLocalLibrary(
  deps: Pick<LibraryDeps, "games" | "reports">,
  ownerId: string,
): Promise<LibrarySnapshot> {
  const [history, reports, locals] = await Promise.all([
    deps.games.list(ownerId, 100),
    deps.reports.list(),
    deps.games.list(LOCAL_OWNER, 100),
  ]);

  return {
    history,
    reportIds: new Set(reports.map((entry) => entry.gameId)),
    localCount: locals.length,
  };
}

/**
 * Sincroniza el historial local con la API:
 * 1. Empuja las partidas locales sin sincronizar.
 * 2. Trae las partidas remotas y las guarda localmente.
 * 3. Trae los reportes remotos que falten y empuja los locales que falten en el servidor.
 *
 * Nunca tira: si la red falla devuelve el snapshot local con `synced: false` y un
 * mensaje visible para la UI.
 */
export async function syncLibrary(deps: LibraryDeps, userId: string): Promise<SyncResult> {
  const local = await loadLocalLibrary(deps, userId);

  try {
    for (const pending of await deps.games.listUnsynced(userId)) {
      await deps.api.pushGame(pending);
      await deps.games.markSynced(pending.id, nowIso(deps));
    }

    const remote = await deps.api.pullGames();
    const localReports = await deps.reports.list();
    const nextReportIds = new Set(local.reportIds);

    for (const entry of remote) {
      const { hasReport, ...stored } = entry;
      await deps.games.save({
        ...stored,
        ownerId: userId,
        syncedAt: nowIso(deps),
      });

      const localReport = localReports.find((item) => item.gameId === stored.id);
      if (hasReport) {
        nextReportIds.add(stored.id);
        if (!localReport) {
          const remoteReport = await deps.api.pullReport(stored.id).catch(() => null);
          if (remoteReport) {
            await deps.reports.save({
              gameId: stored.id,
              report: remoteReport,
              createdAt: nowIso(deps),
            });
          }
        }
      } else if (localReport) {
        await deps.api.pushReport(stored.id, localReport.report).catch(() => undefined);
        nextReportIds.add(stored.id);
      }
    }

    return {
      library: {
        history: await deps.games.list(userId, 100),
        reportIds: nextReportIds,
        localCount: local.localCount,
      },
      synced: true,
      error: null,
    };
  } catch {
    return {
      library: {
        ...local,
        history: await deps.games.list(userId, 100),
      },
      synced: false,
      error: SYNC_ERROR_MESSAGE,
    };
  }
}

/** Intenta subir una partida recién guardada; si falla, queda pendiente para el próximo sync. */
export async function pushGameIfOnline(
  deps: Pick<LibraryDeps, "games" | "api" | "now">,
  game: SavedGame,
): Promise<boolean> {
  try {
    await deps.api.pushGame(game);
    await deps.games.markSynced(game.id, nowIso(deps));
    return true;
  } catch {
    return false;
  }
}

/** Pasa las partidas anónimas locales a la cuenta del usuario y las sincroniza. */
export async function claimLocalGames(deps: LibraryDeps, userId: string): Promise<number> {
  const [local, reports] = await Promise.all([
    deps.games.list(LOCAL_OWNER, 100),
    deps.reports.list(),
  ]);

  for (const entry of local) {
    const owned: SavedGame = { ...entry, ownerId: userId };
    await deps.games.save(owned);
    await pushGameIfOnline(deps, owned);
    const storedReport = reports.find((item) => item.gameId === owned.id);
    if (storedReport) {
      await deps.api.pushReport(owned.id, storedReport.report).catch(() => undefined);
    }
  }

  return local.length;
}
