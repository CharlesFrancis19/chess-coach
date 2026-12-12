import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { afterAll, describe, expect, it } from "vitest";

import { createDatabase } from "../src/db/client.js";

const url = process.env.DATABASE_URL;
const suite = url ? describe : describe.skip;

suite("migraciones", () => {
  const handle = url ? createDatabase(url) : null;

  afterAll(async () => {
    await handle?.close();
  });

  it("aplica el esquema y crea las tablas", async () => {
    if (!handle) return;
    await migrate(handle.db, { migrationsFolder: "drizzle" });

    const result = await handle.db.execute<{ table_name: string }>(
      sql`select table_name from information_schema.tables where table_schema = 'public'`,
    );
    const tables = result.map((row) => row.table_name);

    expect(tables).toEqual(
      expect.arrayContaining([
        "users",
        "oauth_accounts",
        "sessions",
        "user_settings",
        "games",
        "reports",
      ]),
    );
  });
});
