/** Resumo no HTML exportado: a mesma página, com os dados dos meses
 * escolhidos embutidos em window.__RESUMO_EXPORT__ (src/exportar/paginas.ts). */
import React from "react";
import ReactDOM from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import Resumo from "./pages/Resumo";
import "./styles.css";

const TEMAS = ["clean", "future", "orbital", "im", "falcon"];
let tema = "im";
try { const t = localStorage.getItem("cg-theme"); if (t && TEMAS.includes(t)) tema = t; } catch { /* arquivo local sem storage */ }
document.documentElement.setAttribute("data-theme", tema);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MemoryRouter initialEntries={["/resumo"]}>
      <Resumo />
    </MemoryRouter>
  </React.StrictMode>,
);
