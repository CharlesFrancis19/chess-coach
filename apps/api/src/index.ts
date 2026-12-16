import { loadConfig } from "./config.js";
import { createDatabase } from "./db/client.js";
import { buildServer } from "./server.js";

try {
  process.loadEnvFile();
} catch {
  // Sin .env: las variables vienen del entorno (Docker, Vercel) o hay defaults.
}

const config = loadConfig();
const database = config.databaseUrl ? createDatabase(config.databaseUrl) : null;
const app = buildServer({ config, ...(database ? { db: database.db } : {}) });
const port = config.port ?? 3001;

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
