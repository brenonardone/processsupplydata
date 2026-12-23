/** Tema visual (Clean/Future/Orbital) -- mesma chave de localStorage
 * usada pelas páginas estáticas (dashboard.html / ritmo.html), então
 * trocar o tema em qualquer lugar do app aplica em todas as telas
 * (mesma origem = mesmo localStorage). Só troca custom properties CSS
 * via data-theme no <html>, não mexe em nenhuma lógica de página. */
import { useEffect, useState } from "react";

export type ThemeName = "clean" | "future" | "orbital" | "im" | "falcon";
const THEMES: ThemeName[] = ["clean", "future", "orbital", "im", "falcon"];
const STORAGE_KEY = "cg-theme";

function normalize(value: string | null): ThemeName {
  return (THEMES as string[]).includes(value ?? "") ? (value as ThemeName) : "im";
}

function applyTheme(theme: ThemeName) {
  document.documentElement.setAttribute("data-theme", theme);
}

export function useTheme(): [ThemeName, (t: ThemeName) => void] {
  const [theme, setThemeState] = useState<ThemeName>(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(STORAGE_KEY); } catch { /* ignora */ }
    return normalize(saved);
  });

  useEffect(() => { applyTheme(theme); }, [theme]);
  // o seletor fica no menu do app, fora deste quadro
  useEffect(() => {
    const ouvir = (e: StorageEvent) => { if (e.key === STORAGE_KEY) setThemeState(normalize(e.newValue)); };
    window.addEventListener("storage", ouvir);
    return () => window.removeEventListener("storage", ouvir);
  }, []);

  function setTheme(t: ThemeName) {
    setThemeState(t);
    try { localStorage.setItem(STORAGE_KEY, t); } catch { /* ignora */ }
  }

  return [theme, setTheme];
}
