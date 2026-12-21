import { defineConfig, loadEnv } from "vite";
import process from "node:process";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), "VITE_"), ...process.env };
  const demo = env.VITE_DEMO_MODE === "true";
  const apiOrigin = new URL(env.VITE_API_URL || "http://localhost:8000");
  if (demo && !["localhost", "127.0.0.1", "[::1]"].includes(apiOrigin.hostname)) {
    throw new Error("Demo faqat lokal API bilan ishlaydi. VITE_API_URL localhost bo‘lishi kerak.");
  }
  const localSources = `http://localhost:${apiOrigin.port || 8000} http://127.0.0.1:${apiOrigin.port || 8000}`;
  const headers = demo ? {
    "Content-Security-Policy": `default-src 'self'; connect-src 'self' ${localSources} ws://localhost:* ws://127.0.0.1:*; img-src 'self' data: blob: ${localSources}; media-src 'self' blob: ${localSources}; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-src 'self' blob: ${localSources}; worker-src 'self' blob:; object-src 'none'`,
  } : {};
  return {
  plugins: [
    tailwindcss(),
    react({
      babel: {
        plugins: [["babel-plugin-react-compiler"]],
      },
    }),
  ],
  server: {
    host: "127.0.0.1",
    headers,
  },
  preview: { host: "127.0.0.1", headers },
   build: { sourcemap: false },
  };
});
