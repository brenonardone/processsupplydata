/**
 * Serve as páginas originais (dashboard.html / ritmo_operacional_julagost.html)
 * quase inalteradas -- só a forma de carregar os dados foi trocada (de
 * <script type="application/json"> embutido para fetch() nos endpoints em
 * server/routes/dashboard.ts). Ver server/views/README para o que foi
 * adaptado em cada arquivo.
 */
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";
import { requireAuth } from "../auth.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const viewsDir = join(__dirname, "..", "views");

export const pagesRouter = Router();
pagesRouter.use(requireAuth);

pagesRouter.get("/controle-geral", (_req, res) => {
  res.sendFile(join(viewsDir, "dashboard.html"));
});

// Simulação 3D do galpão (aba Planta do Galpão › "Simulação 3D"): arquivo único
// com a biblioteca 3D embutida, mostrado num iframe. Os campos "Ocupadas hoje"
// ficam guardados no navegador de cada usuário.
pagesRouter.get("/galpao-3d", (_req, res) => {
  res.sendFile(join(viewsDir, "galpao3d.html"));
});

// Aba Tesseract 3D (Armazenagem): arquivo único, mostrado num iframe.
pagesRouter.get("/tesseract-3d", (_req, res) => {
  res.sendFile(join(viewsDir, "tesseract3d.html"));
});

// Aba Marketing App (Armazenagem): app do Estoque de Marketing, mostrado num iframe.
// O saldo vem de /api/dashboard/estoque-marketing/app-dados (último upload "Estoque Marketing").
pagesRouter.get("/estoque-mkt-app", (_req, res) => {
  res.sendFile(join(viewsDir, "estoqueMktApp.html"));
});

// Aba Contagem guiada (Controles): contagem por rua, um endereço por vez, num iframe.
pagesRouter.get("/contagem-guiada", (_req, res) => {
  res.sendFile(join(viewsDir, "contagemGuiada.html"));
});

pagesRouter.get("/ritmo-operacional", (_req, res) => {
  res.sendFile(join(viewsDir, "ritmo.html"));
});
