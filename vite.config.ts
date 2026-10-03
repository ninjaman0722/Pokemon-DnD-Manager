/// <reference types="vitest" />
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dirname = typeof __dirname !== 'undefined'
  ? __dirname
  : path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    watch: {
      ignored: ["**/.tmp.driveupload/**", "**/.tmp.drivedownload/**"],
    },
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/setupTests.ts",
    projects: [
      {
        extends: true,
        test: {
          name: "storybook",
        },
        plugins: [storybookTest({ configDir: path.join(dirname, ".storybook") })],
      },
      {
        extends: true,
        test: {
          name: "app",
          include: ["src/**/*.test.tsx", "src/**/*.test.ts"],
          exclude: ["**/*.stories.*"],
          environment: "jsdom",
          setupFiles: ["./src/setupTests.ts"],
        }
      }
    ],
  },
});
