import { defineConfig } from "astro/config";
import node from "@astrojs/node";
import { loadEnv } from "vite";

const RUNTIME_ENV_KEYS = [
  "APP_ORIGIN",
  "GITHUB_APP_CLIENT_ID",
  "GITHUB_APP_CLIENT_SECRET",
  "SESSION_SECRET",
];

function loadRuntimeEnvInDev() {
  return {
    name: "load-runtime-env-in-dev",
    config(_config, { command, mode }) {
      if (command !== "serve") return;
      const env = loadEnv(mode, process.cwd(), "");
      for (const key of RUNTIME_ENV_KEYS) {
        if (process.env[key] === undefined && env[key] !== undefined) {
          process.env[key] = env[key];
        }
      }
    },
  };
}

// Hybrid output: pages can opt in to server rendering, and /api/* endpoints
// run on the Node adapter so they can use OAuth and sessions.
export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
  server: {
    port: 4321,
    host: true,
  },
  vite: {
    plugins: [loadRuntimeEnvInDev()],
    ssr: {
      noExternal: ["d3-hierarchy", "d3-scale", "d3-scale-chromatic"],
    },
  },
});
