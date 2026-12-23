/* Entrada da demonstração offline (npm run demo): instala a API simulada
 * (mockApi) ANTES do app e mostra uma faixa avisando que é demonstração.
 * O app é o mesmo de src/App.tsx; o build (vite.demo.config.ts) só troca o
 * roteador por HashRouter e aponta os iframes/telemetria para os arquivos
 * locais. */
import "./mockApi";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "../App";
import "../styles.css";

const faixa = document.createElement("div");
faixa.textContent = "Demonstração · dados do ambiente de teste · nada é gravado";
faixa.setAttribute("role", "note");
faixa.style.cssText = "position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:3000;background:rgba(34,26,22,.88);color:#fff;" +
  "font:600 11.5px/1.2 Inter,system-ui,sans-serif;padding:6px 14px;border-radius:999px;pointer-events:none;letter-spacing:.02em;white-space:nowrap";
document.body.appendChild(faixa);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
