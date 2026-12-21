import { buildServer } from "./server.js";
import { loadConfig } from "./config.js";
import { createDatabase } from "./db/client.js";

try {
  process.loadEnvFile();
} catch {
  // Sin .env: las variables vienen del entorno (Docker, Vercel) o hay defaults.
}

const config = loadConfig();
const database = config.DATABASE_URL ? createDatabase(config.DATABASE_URL) : null;
const app = buildServer({ ...(database ? { db: database.db } : {}) });
const port = config.PORT ?? 3001;

async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, "shutting down");
  await app.close();
  await database?.close();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

app.listen({ port, host: "0.0.0.0" }).catch((error: unknown) => {
  app.log.error(error);
  process.exit(1);
});
