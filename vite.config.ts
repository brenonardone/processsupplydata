import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// base relativa: o site funciona na raiz ou numa subpasta (GitHub Pages)
export default defineConfig({
  base: "./",
  plugins: [react()],
  worker: { format: "es" },
  build: { target: "es2022", rollupOptions: { input: ["index.html", "telas.html"] } },
});
