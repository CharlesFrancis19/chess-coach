import Dexie, { type Table } from "dexie";
import type { PgnResult } from "@hearty22/chess-core";

export interface SavedGame {
  id: string;
  createdAt: string;
  finishedAt: string;
  result: PgnResult;
  pgn: string;
  levelId: string;
  timeControlId: string;
  playerColor: "white" | "black";
  moveCount: number;
}

export interface GameRepository {
  save(game: SavedGame): Promise<void>;
  list(limit?: number): Promise<SavedGame[]>;
  get(id: string): Promise<SavedGame | null>;
}

class ChessCoachDatabase extends Dexie {
  games!: Table<SavedGame, string>;

  constructor() {
    super("chess-coach");
    this.version(1).stores({
      games: "id, finishedAt, result",
    });
  }
}

export const db = new ChessCoachDatabase();

export class DexieGameRepository implements GameRepository {
  constructor(private readonly database: ChessCoachDatabase = db) {}

  async save(game: SavedGame): Promise<void> {
    await this.database.games.put(game);
  }

  async list(limit = 10): Promise<SavedGame[]> {
    return this.database.games.orderBy("finishedAt").reverse().limit(limit).toArray();
  }

  async get(id: string): Promise<SavedGame | null> {
    return (await this.database.games.get(id)) ?? null;
  }
}

export class MemoryGameRepository implements GameRepository {
  private readonly games = new Map<string, SavedGame>();

  async save(game: SavedGame): Promise<void> {
    this.games.set(game.id, game);
  }

  async list(limit = 10): Promise<SavedGame[]> {
    return [...this.games.values()]
      .sort((left, right) => right.finishedAt.localeCompare(left.finishedAt))
      .slice(0, limit);
  }

  async get(id: string): Promise<SavedGame | null> {
    return this.games.get(id) ?? null;
  }
}

export const gameRepository: GameRepository = new DexieGameRepository();
