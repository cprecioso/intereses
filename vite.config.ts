import babel from "@rolldown/plugin-babel";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    react(),
    // Needs Babel 7: with Babel 8, React Compiler 1.0 silently skips the components that give default values to props.
    babel({ presets: [reactCompilerPreset()] }),
  ],
  test: { include: ["src/**/*.test.ts"] },
});
