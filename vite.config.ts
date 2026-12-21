import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    nitro({
      static: true,
      prerender: { routes: ["/"], failOnError: true },
    }),
    react(),
  ],
  environments: {
    client: {
      build: {
        rolldownOptions: { input: "./src/entry-client.tsx" },
      },
    },
  },
  test: { include: ["src/**/*.test.ts"] },
});
