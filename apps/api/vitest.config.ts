import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Los tests de base comparten Postgres y truncan tablas: se ejecutan en serie.
    fileParallelism: false,
  },
});
