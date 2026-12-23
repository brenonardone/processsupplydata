import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** Demonstração offline do app inteiro (npm run demo): o mesmo React de
 * src/App.tsx num único .js (IIFE) + .css, que abre direto do disco (file://)
 * -- scripts/gerar-demo.mjs junta com as respostas gravadas da API e os
 * painéis exportados. Diferenças só neste build:
 *  - "react-router-dom" -> src/demo/router.ts (HashRouter no lugar do
 *    BrowserRouter);
 *  - iframes do Controle Geral/Ritmo -> paginas/*.html (exportados);
 *  - link da Telemetria -> telemetria/*.html (já geradas).
 * Se algum trecho trocado mudar no código, o build falha (para a demo não
 * quebrar em silêncio). */
const ROUTER = resolve(__dirname, "src/demo/router.ts");
const TROCAS: Record<string, [string, string][]> = {
  "src/pages/ControleGeral.tsx": [['src="/paginas/controle-geral"', 'src="paginas/controle-geral.html"']],
  "src/pages/RitmoOperacional.tsx": [['src="/paginas/ritmo-operacional"', 'src="paginas/ritmo-operacional.html"']],
  "src/pages/Telemetria.tsx": [[
    "return `/api/telemetria?${q.toString()}`;",
    "return (window as unknown as { __demoTelemetria: (f: string, q: URLSearchParams) => string }).__demoTelemetria(fonte, q);",
  ]],
};

const demo: Plugin = {
  name: "glp-demo",
  enforce: "pre",
  resolveId(source, importer) {
    if (source === "react-router-dom" && importer && resolve(importer) !== ROUTER) return ROUTER;
    return null;
  },
  transform(code, id) {
    const arq = Object.keys(TROCAS).find((k) => id.replace(/\\/g, "/").endsWith(k));
    if (!arq) return null;
    let out = code;
    for (const [de, para] of TROCAS[arq]!) {
      if (!out.includes(de)) this.error(`demo: trecho não encontrado em ${arq}: ${de}`);
      out = out.split(de).join(para);
    }
    return out;
  },
};

export default defineConfig({
  plugins: [demo, react()],
  build: {
    outDir: "dist-demo",
    emptyOutDir: true,
    cssCodeSplit: false,
    rollupOptions: {
      input: "src/demo/main.tsx",
      output: {
        format: "iife",
        inlineDynamicImports: true,
        entryFileNames: "assets/demo.js",
        assetFileNames: "assets/[name][extname]",
      },
    },
  },
});
