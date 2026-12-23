import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** Resumo num único .js + .css, embutidos no HTML que se baixa em
 * Administração > Exportar dados (abre do disco, sem o app). */
export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: "dist/exportar", emptyOutDir: true, cssCodeSplit: false,
    rollupOptions: { input: "src/telas/resumoOffline.tsx", output: { format: "iife", inlineDynamicImports: true, entryFileNames: "resumo.js", assetFileNames: "resumo.[ext]" } },
  },
});
