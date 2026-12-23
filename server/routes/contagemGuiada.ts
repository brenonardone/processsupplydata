/**
 * Contagem guiada por rua (aba Controles > Contagem guiada) -- ver
 * server/kpis/contagemGuiada.ts. Qualquer usuário logado conta; zerar a rua
 * é só de administrador.
 */
import { Router } from "express";
import { requireAdmin, requireAuth } from "../auth.js";
import { asyncHandler } from "../asyncHandler.js";
import { padronizarNome } from "../nomes.js";
import { RUA_RE, dadosDaRua, gravarResultados, listarRuasGuiada, zerarRua, type LancamentoGuiado } from "../kpis/contagemGuiada.js";

export const contagemGuiadaRouter = Router();
contagemGuiadaRouter.use(requireAuth);

const ruaDe = (req: any, res: any): string | null => {
  const r = String(req.params.rua ?? "").toUpperCase();
  if (!RUA_RE.test(r)) { res.status(400).json({ error: "Rua inválida (uma letra, ex.: A)." }); return null; }
  return r;
};

contagemGuiadaRouter.get("/ruas", asyncHandler(async (_req, res) => {
  res.json({ ruas: await listarRuasGuiada() });
}));

contagemGuiadaRouter.get("/rua/:rua", asyncHandler(async (req: any, res) => {
  const rua = ruaDe(req, res); if (!rua) return;
  res.json({ ...(await dadosDaRua(rua)), usuario: String(req.user?.name || req.user?.email || ""), admin: req.user?.role === "admin" });
}));

contagemGuiadaRouter.put("/rua/:rua/resultados", asyncHandler(async (req: any, res) => {
  const rua = ruaDe(req, res); if (!rua) return;
  const lista: LancamentoGuiado[] = Array.isArray(req.body?.lista) ? req.body.lista.slice(0, 500) : [];
  const padrao = padronizarNome(String(req.user?.name || req.user?.email || "")) ?? "";
  const lancamentos = lista.map((x) => ({ ...x, by: x.by ? (padronizarNome(String(x.by)) ?? "") : "" }));
  res.json({ gravados: await gravarResultados(rua, lancamentos, padrao) });
}));

contagemGuiadaRouter.delete("/rua/:rua/resultados", requireAdmin, asyncHandler(async (req: any, res) => {
  const rua = ruaDe(req, res); if (!rua) return;
  res.json({ apagados: await zerarRua(rua) });
}));
