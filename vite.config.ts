import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    // The page is the same for everyone, so the build renders it once and there is no server to deploy.
    nitro({ static: true, prerender: { routes: ["/"], failOnError: true } }),
    react(),
  ],
  environments: {
    client: { build: { rolldownOptions: { input: "./src/entry-client.tsx" } } },
  },
  test: { include: ["src/**/*.test.ts"] },
});
