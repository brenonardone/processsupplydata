/** Resumo, Telemetria e Administração: a tela vem no hash (telas.html#/resumo).
 * Abre dentro do app, num quadro próprio, para o estilo não se misturar. */
import ReactDOM from "react-dom/client";
import { HashRouter, Route, Routes } from "react-router-dom";
import { useTheme } from "./lib/theme";
import Admin from "./pages/Admin";
import Resumo from "./pages/Resumo";
import Telemetria from "./pages/Telemetria";
import "./styles.css";

function App() {
  useTheme();
  return (
    <HashRouter>
      <Routes>
        <Route path="/resumo" element={<div className="wrap-full"><Resumo /></div>} />
        <Route path="/telemetria" element={<div className="wrap"><Telemetria /></div>} />
        <Route path="/admin" element={<div className="wrap"><Admin /></div>} />
      </Routes>
    </HashRouter>
  );
}
ReactDOM.createRoot(document.getElementById("root")!).render(<App />);
