import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const resolvePath = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@hearty22/chess-core": resolvePath("../../packages/chess-core/src/index.ts"),
      "@hearty22/chess-contracts": resolvePath("../../packages/contracts/src/index.ts"),
      "@hearty22/chess-engine": resolvePath("../../packages/engine/src/index.ts"),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
      },
    },
  },
});
