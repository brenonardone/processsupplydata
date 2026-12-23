import { Router } from "express";
import { requireAdmin, requireAuth } from "../auth.js";
import { asyncHandler } from "../asyncHandler.js";
import { lerConfig, salvarDataInicio, salvarKmFabricaCd } from "../kpis/config.js";
import { aplicarCorte } from "../ingest/corte.js";
import { pool } from "../db/pool.js";

/** Configurações editáveis na tela. Só admin altera. */
export const configRouter = Router();
configRouter.use(requireAuth);

configRouter.get("/", asyncHandler(async (_req, res) => { res.json(await lerConfig()); }));

configRouter.put("/km-fabrica-cd", requireAdmin, asyncHandler(async (req, res) => {
  const km = Number(String(req.body?.km ?? "").replace(",", "."));
  if (!Number.isFinite(km) || km <= 0 || km > 500) {
    res.status(400).json({ error: "Informe a distância de ida em km (entre 0,1 e 500)." });
    return;
  }
  await salvarKmFabricaCd(Math.round(km * 10) / 10);
  res.json(await lerConfig());
}));

/** Data de corte do histórico (vazia = sem corte). Salvar JÁ aplica: remove
 * os registros anteriores à data em todas as tabelas de movimento e devolve
 * quantas linhas saíram. */
configRouter.put("/data-inicio", requireAdmin, asyncHandler(async (req, res) => {
  const raw = String(req.body?.data ?? "").trim();
  if (raw !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    res.status(400).json({ error: "Informe a data no formato AAAA-MM-DD ou deixe vazio para não cortar." });
    return;
  }
  await salvarDataInicio(raw || null);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const removidas = await aplicarCorte(conn);
    await conn.commit();
    res.json({ config: await lerConfig(), removidas, total: Object.values(removidas).reduce((a, b) => a + b, 0) });
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}));
