import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// `npm run dev` serves the website and passes /api on to the local server.
// It never reads .env.production, so it cannot reach the live server.
const BACKEND_ORIGIN = process.env.VITE_BACKEND_ORIGIN || "http://localhost:4000";

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": BACKEND_ORIGIN } },
  preview: { proxy: { "/api": BACKEND_ORIGIN } },
  test: {
    environment: "jsdom",
    setupFiles: ["test/setup.ts"],
    include: ["test/**/*.test.{ts,tsx}"],
    env: { VITE_API_BASE_URL: "", TZ: "America/New_York" },
  },
});
