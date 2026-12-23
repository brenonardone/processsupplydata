/** Entrada do HTML exportado do Resumo Mensal e Anual (Administração ›
 * Exportar): a mesma página, sem login nem servidor -- os dados dos meses
 * escolhidos vêm embutidos em window.__RESUMO_EXPORT__ (ver
 * server/export/exportHtml.ts, buildResumoExportHtml). Empacotado à parte por
 * vite.export.config.ts num único .js (IIFE), que o servidor embute no HTML. */
import React from "react";
import ReactDOM from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import Resumo from "../pages/Resumo";
import "../styles.css";

const TEMAS = ["clean", "future", "orbital", "im", "falcon"];
let tema = "im";
try { const t = localStorage.getItem("glp-theme"); if (t && TEMAS.includes(t)) tema = t; } catch { /* arquivo local sem storage */ }
document.documentElement.setAttribute("data-theme", tema);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MemoryRouter initialEntries={["/resumo"]}>
      <Resumo />
    </MemoryRouter>
  </React.StrictMode>,
);
