/** Resumo Mensal e Anual (página /resumo) -- ver server/kpis/resumo.ts. */
import { Router } from "express";
import { requireAuth } from "../auth.js";
import { asyncHandler } from "../asyncHandler.js";
import { mesValido, periodosResumo, resumoDoAno, resumoDoMes } from "../kpis/resumo.js";

export const resumoRouter = Router();
resumoRouter.use(requireAuth);

resumoRouter.get("/periodos", (_req, res) => {
  res.json(periodosResumo());
});

resumoRouter.get("/mes/:ano/:mes", asyncHandler(async (req, res) => {
  const m = { ano: Number(req.params.ano), mes: Number(req.params.mes) };
  if (!mesValido(m)) { res.status(400).json({ error: "Mês fora do período do resumo." }); return; }
  res.json(await resumoDoMes(m));
}));

resumoRouter.get("/ano/:ano", asyncHandler(async (req, res) => {
  const ano = Number(req.params.ano);
  if (!periodosResumo().anos.some((a) => a.ano === ano)) { res.status(400).json({ error: "Ano fora do período do resumo." }); return; }
  res.json(await resumoDoAno(ano));
}));
