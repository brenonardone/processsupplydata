/**
 * Aba Telemetria: gera a telemetria (HTML único, abre sem sistema) a partir
 * da fonte escolhida -- ver server/export/telemetriaHtml.ts (Resumo mensal,
 * 7 capítulos) e server/export/telemetriaCapitulos.ts (Controle Geral por
 * áreas e Ritmo Operacional por período).
 */
import { Router } from "express";
import { requireAuth } from "../auth.js";
import { asyncHandler } from "../asyncHandler.js";
import { mesValido, periodosResumo } from "../kpis/resumo.js";
import { buildTelemetriaHtml } from "../export/telemetriaHtml.js";
import { AREAS_CG, AREAS_RITMO, MAX_DIAS_RITMO, buildTelemetriaAreas, buildTelemetriaRitmo, ultimaFotoArmazenagem } from "../export/telemetriaCapitulos.js";

export const telemetriaRouter = Router();
telemetriaRouter.use(requireAuth);

const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const ISO = /^\d{4}-\d{2}-\d{2}$/;

telemetriaRouter.get("/opcoes", asyncHandler(async (_req, res) => {
  const p = periodosResumo();
  const foto = await ultimaFotoArmazenagem();
  res.json({
    meses: p.anos.flatMap((a) => a.meses).map((m) => ({ id: `${m.ano}-${String(m.mes).padStart(2, "0")}`, ano: m.ano, mes: m.mes, parcial: m.parcial })),
    areas: AREAS_CG, ritmo: AREAS_RITMO, maxDiasRitmo: MAX_DIAS_RITMO, hoje: hojeISO(),
    ultimaFotoArmazenagem: foto?.data ?? null, // a armazenagem usa sempre a última foto, não o mês
  });
}));

// ?fonte=resumo&mes=AAAA-MM | ?fonte=areas&areas=a,b&mes=AAAA-MM | ?fonte=ritmo&areas=a,b&de=AAAA-MM-DD&ate=AAAA-MM-DD
// &baixar=1 devolve como arquivo.
telemetriaRouter.get("/", asyncHandler(async (req, res) => {
  const fonte = String(req.query.fonte ?? "");
  const lista = (validas: readonly { id: string }[]) => {
    const pedidas = String(req.query.areas ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    return validas.map((a) => a.id).filter((id) => pedidas.includes(id));
  };
  const mesDe = () => { const s = String(req.query.mes ?? ""); return { ano: Number(s.slice(0, 4)), mes: Number(s.slice(5, 7)) }; };
  let r: { html: string; arquivo: string };
  if (fonte === "resumo" || fonte === "areas") {
    const m = mesDe();
    const ids = fonte === "areas" ? lista(AREAS_CG) : [];
    const soArmazenagem = ids.length === 1 && ids[0] === "armazenagem"; // última foto: o mês é opcional
    if (fonte === "areas" && !ids.length) { res.status(400).json({ error: "Escolha pelo menos uma área." }); return; }
    if (!mesValido(m) && !(soArmazenagem && !req.query.mes)) { res.status(400).json({ error: "Escolha um mês do histórico (a partir de setembro de 2026)." }); return; }
    r = fonte === "resumo" ? await buildTelemetriaHtml(m) : await buildTelemetriaAreas(ids, mesValido(m) ? m : null);
  } else if (fonte === "ritmo") {
    const de = String(req.query.de ?? ""), ate = String(req.query.ate ?? "");
    const ids = lista(AREAS_RITMO);
    if (!ISO.test(de) || !ISO.test(ate) || de > ate) { res.status(400).json({ error: "Período inválido: informe as datas De e Até." }); return; }
    if (ate > hojeISO()) { res.status(400).json({ error: "A data final não pode ser depois de hoje." }); return; }
    const dias = Math.round((Date.parse(`${ate}T12:00:00`) - Date.parse(`${de}T12:00:00`)) / 86400000) + 1;
    if (dias > MAX_DIAS_RITMO) { res.status(400).json({ error: `Período máximo de ${MAX_DIAS_RITMO} dias.` }); return; }
    if (!ids.length) { res.status(400).json({ error: "Escolha pelo menos uma área do Ritmo." }); return; }
    r = await buildTelemetriaRitmo(ids, de, ate);
  } else {
    res.status(400).json({ error: "Fonte inválida (resumo, areas ou ritmo)." });
    return;
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  if (req.query.baixar) res.setHeader("Content-Disposition", `attachment; filename="${r.arquivo}"`);
  res.send(r.html);
}));
