import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The "@/" alias from tsconfig, and an empty "server-only" so server modules can be tested.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./src/test/server-only.ts", import.meta.url)),
    },
  },
});
