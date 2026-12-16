import { and, desc, eq, inArray } from "drizzle-orm";

import type { Database } from "../../db/client.js";
import { games, reports } from "../../db/schema.js";

export interface GameInput {
  id: string;
  pgn: string;
  result: string;
  levelId: string;
  timeControlId: string;
  playerColor: string;
  moveCount: number;
  createdAt: string;
  finishedAt: string;
}

export interface GameRecord {
  id: string;
  pgn: string;
  result: string;
  levelId: string;
  timeControlId: string;
  playerColor: string;
  moveCount: number;
  createdAt: string;
  finishedAt: string;
}

function toRecord(row: {
  id: string;
  pgn: string;
  result: string;
  levelId: string;
  timeControlId: string;
  playerColor: string;
  moveCount: number;
  createdAt: Date;
  finishedAt: Date;
}): GameRecord {
  return {
    id: row.id,
    pgn: row.pgn,
    result: row.result,
    levelId: row.levelId,
    timeControlId: row.timeControlId,
    playerColor: row.playerColor,
    moveCount: row.moveCount,
    createdAt: row.createdAt.toISOString(),
    finishedAt: row.finishedAt.toISOString(),
  };
}

export async function insertGame(
  db: Database,
  userId: string,
  input: GameInput,
): Promise<{ game: GameRecord } | { conflict: true }> {
  const [inserted] = await db
    .insert(games)
    .values({
      id: input.id,
      userId,
      pgn: input.pgn,
      result: input.result,
      levelId: input.levelId,
      timeControlId: input.timeControlId,
      playerColor: input.playerColor,
      moveCount: input.moveCount,
      createdAt: new Date(input.createdAt),
      finishedAt: new Date(input.finishedAt),
    })
    .onConflictDoNothing({ target: games.id })
    .returning();

  if (inserted) {
    return { game: toRecord(inserted) };
  }

  // Otro request insertó el mismo id: si es del mismo usuario, es idempotente.
  const [existing] = await db.select().from(games).where(eq(games.id, input.id)).limit(1);
  if (!existing || existing.userId !== userId) {
    return { conflict: true };
  }

  return { game: toRecord(existing) };
}

export async function listGames(
  db: Database,
  userId: string,
  limit = 20,
): Promise<Array<GameRecord & { hasReport: boolean }>> {
  const rows = await db
    .select()
    .from(games)
    .where(eq(games.userId, userId))
    .orderBy(desc(games.finishedAt))
    .limit(limit);

  if (rows.length === 0) {
    return [];
  }

  const ids = rows.map((row) => row.id);
  const withReports = await db
    .select({ gameId: reports.gameId })
    .from(reports)
    .where(inArray(reports.gameId, ids));
  const reportIds = new Set(withReports.map((row) => row.gameId));

  return rows.map((row) => ({ ...toRecord(row), hasReport: reportIds.has(row.id) }));
}

export async function findGame(
  db: Database,
  userId: string,
  gameId: string,
): Promise<GameRecord | null> {
  const [row] = await db
    .select()
    .from(games)
    .where(and(eq(games.id, gameId), eq(games.userId, userId)))
    .limit(1);

  return row ? toRecord(row) : null;
}

/**
 * Guarda o reemplaza el reporte solo si la partida pertenece al usuario.
 * La verificación de dueño y el upsert viven en la misma transacción.
 */
export async function saveReport(
  db: Database,
  userId: string,
  gameId: string,
  report: unknown,
  engine: unknown,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [owned] = await tx
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.id, gameId), eq(games.userId, userId)))
      .limit(1);

    if (!owned) {
      return false;
    }

    await tx
      .insert(reports)
      .values({ gameId, report, engine })
      .onConflictDoUpdate({ target: reports.gameId, set: { report, engine } });

    return true;
  });
}

export async function findReport(
  db: Database,
  userId: string,
  gameId: string,
): Promise<{ report: unknown; engine: unknown; createdAt: string } | null> {
  const [row] = await db
    .select({
      report: reports.report,
      engine: reports.engine,
      createdAt: reports.createdAt,
    })
    .from(reports)
    .innerJoin(games, eq(games.id, reports.gameId))
    .where(and(eq(reports.gameId, gameId), eq(games.userId, userId)))
    .limit(1);

  return row ? { ...row, createdAt: row.createdAt.toISOString() } : null;
}
