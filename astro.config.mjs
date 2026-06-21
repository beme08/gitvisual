import { defineConfig } from "astro/config";
import node from "@astrojs/node";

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
    ssr: {
      noExternal: ["d3-hierarchy", "d3-scale", "d3-scale-chromatic"],
    },
  },
});
