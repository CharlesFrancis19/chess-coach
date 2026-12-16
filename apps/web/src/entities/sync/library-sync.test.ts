import type { GameReport } from "@hearty22/chess-core";
import { describe, expect, it } from "vitest";

import {
  LOCAL_OWNER,
  MemoryGameRepository,
  MemoryReportRepository,
  type SavedGame,
} from "../../shared/db";
import type { RemoteGame } from "../../shared/games-api";
import {
  claimLocalGames,
  loadLocalLibrary,
  pushGameIfOnline,
  syncLibrary,
  SYNC_ERROR_MESSAGE,
  type LibraryApi,
  type LibraryDeps,
} from "./library-sync";

const USER = "user-1";
const NOW = "2026-01-02T00:00:00.000Z";

function game(id: string, overrides: Partial<SavedGame> = {}): SavedGame {
  return {
    id,
    createdAt: "2026-01-01T10:00:00.000Z",
    finishedAt: "2026-01-01T10:05:00.000Z",
    result: "*",
    pgn: "1. e4 e5 *",
    levelId: "imported",
    timeControlId: "imported",
    playerColor: "white",
    moveCount: 2,
    ...overrides,
  };
}

function remote(entry: SavedGame, hasReport = false): RemoteGame {
  return { ...entry, hasReport };
}

function report(): GameReport {
  return {
    version: 1,
    engine: { name: "stockfish-19-lite", version: "19.0.2", depth: 12 },
    game: { headers: {}, result: "*", plies: 0 },
    plies: [],
    metrics: {
      white: { accuracy: 100, acpl: 0, moves: 0 },
      black: { accuracy: 100, acpl: 0, moves: 0 },
    },
    weaknesses: [],
    generatedAt: "2026-01-01T10:06:00.000Z",
  };
}

function setup(
  options: {
    api?: Partial<LibraryApi>;
    games?: SavedGame[];
    reports?: Array<{ gameId: string; report?: GameReport }>;
  } = {},
) {
  const games = new MemoryGameRepository();
  const reports = new MemoryReportRepository();
  const pushedGames: SavedGame[] = [];
  const pushedReports: Array<{ gameId: string; report: GameReport }> = [];

  const api: LibraryApi = {
    async pushGame(entry) {
      pushedGames.push(entry);
    },
    async pushReport(gameId, entry) {
      pushedReports.push({ gameId, report: entry });
    },
    async pullGames() {
      return [];
    },
    async pullReport() {
      return null;
    },
    ...options.api,
  };

  const deps: LibraryDeps = { games, reports, api, now: () => NOW };

  return {
    deps,
    games,
    reports,
    api,
    pushedGames,
    pushedReports,
    async seed() {
      for (const entry of options.games ?? []) {
        await games.save(entry);
      }
      for (const stored of options.reports ?? []) {
        await reports.save({
          gameId: stored.gameId,
          report: stored.report ?? report(),
          createdAt: "2026-01-01T10:07:00.000Z",
        });
      }
    },
  };
}

describe("loadLocalLibrary", () => {
  it("separa el historial del usuario, los reportes y las partidas anónimas", async () => {
    const ctx = setup({
      games: [
        game("3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e61", { ownerId: USER }),
        game("3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e62", { ownerId: LOCAL_OWNER }),
        game("3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e63", { ownerId: "otro" }),
      ],
      reports: [{ gameId: "3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e61" }],
    });
    await ctx.seed();

    const snapshot = await loadLocalLibrary(ctx.deps, USER);

    expect(snapshot.history.map((entry) => entry.id)).toEqual([
      "3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e61",
    ]);
    expect(snapshot.localCount).toBe(1);
    expect(snapshot.reportIds.has("3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e61")).toBe(true);
  });
});

describe("syncLibrary", () => {
  it("empuja pendientes, trae remotas y baja los reportes que faltan", async () => {
    const localId = "3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e61";
    const remoteId = "3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e62";
    const remoteGame = game(remoteId);
    const ctx = setup({
      games: [game(localId, { ownerId: USER })],
      api: {
        async pullGames() {
          return [remote(remoteGame, true)];
        },
        async pullReport(gameId) {
          return gameId === remoteId ? report() : null;
        },
      },
    });
    await ctx.seed();

    const result = await syncLibrary(ctx.deps, USER);

    expect(result.synced).toBe(true);
    expect(result.error).toBeNull();
    expect(ctx.pushedGames.map((entry) => entry.id)).toEqual([localId]);
    expect((await ctx.games.get(localId))?.syncedAt).toBe(NOW);

    const storedRemote = await ctx.games.get(remoteId);
    expect(storedRemote).toMatchObject({ ownerId: USER, syncedAt: NOW });
    expect(await ctx.reports.get(remoteId)).not.toBeNull();
    expect([...result.library.reportIds]).toContain(remoteId);
    expect(result.library.history.map((entry) => entry.id).sort()).toEqual(
      [localId, remoteId].sort(),
    );
  });

  it("empuja un reporte local cuando la partida remota no lo tiene", async () => {
    const id = "3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e61";
    const storedReport = report();
    const ctx = setup({
      games: [game(id, { ownerId: USER, syncedAt: NOW })],
      reports: [{ gameId: id, report: storedReport }],
      api: {
        async pullGames() {
          return [remote(game(id), false)];
        },
      },
    });
    await ctx.seed();

    const result = await syncLibrary(ctx.deps, USER);

    expect(result.synced).toBe(true);
    expect(ctx.pushedReports).toHaveLength(1);
    expect(ctx.pushedReports[0]?.gameId).toBe(id);
    expect(result.library.reportIds.has(id)).toBe(true);
  });

  it("no pisa el reporte local si el remoto ya existe", async () => {
    const id = "3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e61";
    const localReport = { ...report(), generatedAt: "2026-01-01T10:06:00.000Z" };
    let pulled = 0;
    const ctx = setup({
      games: [game(id, { ownerId: USER, syncedAt: NOW })],
      reports: [{ gameId: id, report: localReport }],
      api: {
        async pullGames() {
          return [remote(game(id), true)];
        },
        async pullReport() {
          pulled += 1;
          return report();
        },
      },
    });
    await ctx.seed();

    const result = await syncLibrary(ctx.deps, USER);

    expect(result.synced).toBe(true);
    expect(pulled).toBe(0);
    expect((await ctx.reports.get(id))?.report.generatedAt).toBe(localReport.generatedAt);
    expect(ctx.pushedReports).toHaveLength(0);
  });

  it("si la red falla devuelve el snapshot local con error visible", async () => {
    const id = "3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e61";
    const ctx = setup({
      games: [game(id, { ownerId: USER, syncedAt: NOW })],
      api: {
        async pullGames() {
          throw new Error("offline");
        },
      },
    });
    await ctx.seed();

    const result = await syncLibrary(ctx.deps, USER);

    expect(result.synced).toBe(false);
    expect(result.error).toBe(SYNC_ERROR_MESSAGE);
    expect(result.library.history.map((entry) => entry.id)).toEqual([id]);
  });
});

describe("claimLocalGames y pushGameIfOnline", () => {
  it("pasa las partidas anónimas a la cuenta y sube juego y reporte", async () => {
    const id = "3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e61";
    const ctx = setup({
      games: [game(id, { ownerId: LOCAL_OWNER })],
      reports: [{ gameId: id }],
    });
    await ctx.seed();

    const claimed = await claimLocalGames(ctx.deps, USER);

    expect(claimed).toBe(1);
    expect(await ctx.games.get(id)).toMatchObject({ ownerId: USER, syncedAt: NOW });
    expect(ctx.pushedGames.map((entry) => entry.id)).toEqual([id]);
    expect(ctx.pushedReports.map((entry) => entry.gameId)).toEqual([id]);

    const snapshot = await loadLocalLibrary(ctx.deps, USER);
    expect(snapshot.localCount).toBe(0);
  });

  it("pushGameIfOnline marca synced solo si la API responde bien", async () => {
    const id = "3f2f0c1e-7a4b-4c2d-9e8f-1a2b3c4d5e61";
    const ok = setup();
    await ok.games.save(game(id, { ownerId: USER }));

    expect(await pushGameIfOnline(ok.deps, game(id, { ownerId: USER }))).toBe(true);
    expect((await ok.games.get(id))?.syncedAt).toBe(NOW);

    const failing = setup({
      api: {
        async pushGame() {
          throw new Error("offline");
        },
      },
    });
    await failing.games.save(game(id, { ownerId: USER }));

    expect(await pushGameIfOnline(failing.deps, game(id, { ownerId: USER }))).toBe(false);
    expect((await failing.games.get(id))?.syncedAt).toBeUndefined();
  });
});
