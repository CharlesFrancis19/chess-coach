import { migrate } from "drizzle-orm/postgres-js/migrator";

import { createDatabase } from "./client.js";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Falta DATABASE_URL para aplicar migraciones");
  process.exit(1);
}

const { db, close } = createDatabase(url);

try {
  await migrate(db, { migrationsFolder: process.env.MIGRATIONS_DIR ?? "drizzle" });
  console.log("Migraciones aplicadas");
} finally {
  await close();
}
