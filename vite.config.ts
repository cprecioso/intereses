import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    nitro({
      static: true,
      prerender: { routes: ["/"], failOnError: true },
    }),
    react({ compiler: true }),
  ],
  environments: {
    client: {
      build: {
        rolldownOptions: { input: "./src/entry-client.tsx" },
      },
    },
  },
});
