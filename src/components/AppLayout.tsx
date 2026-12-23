import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useTheme, type ThemeName } from "../lib/theme";
import { ChatWidget } from "./ChatWidget";

export function AppLayout({ children, fullBleed }: { children: ReactNode; fullBleed?: boolean }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [theme, setTheme] = useTheme();

  async function onLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">Controle Geral GLP</div>
        <nav>
          <NavLink to="/dashboard" className={({ isActive }) => (isActive ? "active" : "")}>
            Controle Geral
          </NavLink>
          <NavLink to="/ritmo" className={({ isActive }) => (isActive ? "active" : "")}>
            Ritmo Operacional
          </NavLink>
          <NavLink to="/resumo" className={({ isActive }) => (isActive ? "active" : "")}>
            Resumo
          </NavLink>
          <NavLink to="/telemetria" className={({ isActive }) => (isActive ? "active" : "")}>
            Telemetria
          </NavLink>
          {user?.role === "admin" && (
            <NavLink to="/admin" className={({ isActive }) => (isActive ? "active" : "")}>
              Administração
            </NavLink>
          )}
        </nav>
        <div className="user-info">
          <select
            className="theme-select"
            aria-label="Tema visual"
            value={theme}
            onChange={(e) => setTheme(e.target.value as ThemeName)}
          >
            <option value="clean">Tema: Clean</option>
            <option value="future">Tema: Future</option>
            <option value="orbital">Tema: Orbital</option>
            <option value="im">Tema: IM</option>
            <option value="falcon">Tema: Falcon</option>
          </select>
          <span>{user?.name}</span>
          <button className="btn" onClick={onLogout}>Sair</button>
        </div>
      </header>
      <div className={fullBleed ? "wrap-full" : "wrap"}>{children}</div>
      <ChatWidget />
    </div>
  );
}
