import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/** Pacote do Resumo Mensal e Anual para o HTML exportado: um único .js (IIFE,
 * sem divisão de código) + um .css, que server/export/exportHtml.ts embute
 * inline no arquivo -- abre direto do disco (file://), sem servidor. */
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist-export",
    emptyOutDir: true,
    cssCodeSplit: false,
    rollupOptions: {
      input: "src/export/resumoOffline.tsx",
      output: {
        format: "iife",
        inlineDynamicImports: true,
        entryFileNames: "resumo.js",
        assetFileNames: "resumo.[ext]",
      },
    },
  },
});
