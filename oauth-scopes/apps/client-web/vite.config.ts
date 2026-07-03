import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import legacy from "@vitejs/plugin-legacy";

export default defineConfig({
  plugins: [
    react(),
    legacy({
      targets: ["defaults", "not IE 11"],
      modernPolyfills: true,
    }),
  ],
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
});
