import { defineConfig } from "vite";

// base relativa: o site funciona na raiz ou numa subpasta (GitHub Pages)
export default defineConfig({ base: "./", worker: { format: "es" }, build: { target: "es2022" } });
