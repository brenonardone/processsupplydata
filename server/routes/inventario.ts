/**
 * Inventário por posição de baixa (aba Controles > Contagem) -- ver
 * server/kpis/inventarioContagem.ts. Qualquer usuário logado vê e lança a
 * contagem (quem conta no galpão); criar, finalizar/reabrir e excluir
 * contagens é só de administrador.
 */
import { Router } from "express";
import multer from "multer";
import { requireAdmin, requireAuth } from "../auth.js";
import { asyncHandler } from "../asyncHandler.js";
import { padronizarNome } from "../nomes.js";
import { relatorioContagemHtml } from "../export/inventarioHtml.js";
import { dadosDashboardContagens } from "../kpis/inventarioDashboard.js";
import {
  ErroInventario, POSICAO_RE, criarContagem, excluirContagem, fichaXlsx, importarFicha, lancarContagem, lerHora,
  listarContagens, listarPosicoesBaixa, mudarStatus, obterContagem, posicoesDaFaixa, salvarDados, type DadosContagem,
} from "../kpis/inventarioContagem.js";

export const inventarioRouter = Router();
inventarioRouter.use(requireAuth);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 }, defParamCharset: "utf8" }); // nome do arquivo em UTF-8
const quem = (req: any) => String(req.user?.name || req.user?.email || "—");
const idDe = (req: any) => { const n = Number(req.params.id); return Number.isInteger(n) && n > 0 ? n : null; };
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// erros de regra (400/404) com a mensagem pra tela
const comErro = (fn: (req: any, res: any) => Promise<void>) => asyncHandler(async (req, res) => {
  try { await fn(req, res); } catch (e) {
    if (e instanceof ErroInventario) { res.status(e.status).json({ error: e.message }); return; }
    throw e;
  }
});

inventarioRouter.get("/posicoes", asyncHandler(async (_req, res) => { res.json({ posicoes: await listarPosicoesBaixa() }); }));

// dashboard geral das contagens: as fichas em forma bruta (as contas e os
// filtros de período/status ficam na tela -- ivdCalcular no dashboard.html)
inventarioRouter.get("/dashboard", asyncHandler(async (_req, res) => {
  res.json(await dadosDashboardContagens());
}));

inventarioRouter.get("/contagens", asyncHandler(async (req, res) => {
  res.json({ contagens: await listarContagens(), podeAdministrar: req.user?.role === "admin" });
}));

// { posicoes: ["A01","A07","B15"], data? } -- posições avulsas, em qualquer
// ordem; também aceita { de, ate } (faixa) por compatibilidade
inventarioRouter.post("/contagens", requireAdmin, comErro(async (req, res) => {
  const data = String(req.body?.data ?? "").trim();
  if (data && !ISO.test(data)) { res.status(400).json({ error: "Data da contagem inválida." }); return; }
  let posicoes: string[];
  if (Array.isArray(req.body?.posicoes)) {
    posicoes = req.body.posicoes.map((p: unknown) => String(p ?? "").trim().toUpperCase());
    if (posicoes.length > 500 || posicoes.some((p) => !POSICAO_RE.test(p))) { res.status(400).json({ error: "Lista de posições de baixa inválida." }); return; }
  } else {
    const de = String(req.body?.de ?? "").trim().toUpperCase(), ate = String(req.body?.ate ?? "").trim().toUpperCase();
    if (!POSICAO_RE.test(de) || !POSICAO_RE.test(ate)) { res.status(400).json({ error: "Escolha as posições de baixa da contagem." }); return; }
    posicoes = await posicoesDaFaixa(de, ate);
  }
  const id = await criarContagem(posicoes, data || null, quem(req));
  res.status(201).json(await obterContagem(id));
}));

inventarioRouter.get("/contagens/:id", asyncHandler(async (req, res) => {
  const id = idDe(req);
  const c = id ? await obterContagem(id) : null;
  if (!c) { res.status(404).json({ error: "Contagem não encontrada." }); return; }
  res.json({ ...c, podeAdministrar: req.user?.role === "admin" });
}));

inventarioRouter.get("/contagens/:id/ficha.xlsx", asyncHandler(async (req, res) => {
  const id = idDe(req);
  const f = id ? await fichaXlsx(id) : null;
  if (!f) { res.status(404).json({ error: "Contagem não encontrada." }); return; }
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${f.arquivo}"`);
  res.send(f.buffer);
}));

// relatório em HTML (um arquivo só, abre sem login) -- só da contagem finalizada
inventarioRouter.get("/contagens/:id/relatorio.html", asyncHandler(async (req, res) => {
  const id = idDe(req);
  const r = id ? await relatorioContagemHtml(id) : null;
  if (!r) { res.status(404).json({ error: "Contagem não encontrada." }); return; }
  if (r.status !== "finalizada") { res.status(409).json({ error: "Finalize a contagem para baixar o relatório em HTML." }); return; }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${r.arquivo}"`);
  res.send(r.html);
}));

// { itens: [{id, contado?: number|null, obs?: string|null}],
//   dados?: {conferente?, hora_inicio?: "HH:MM"|null, hora_termino?: "HH:MM"|null} }
inventarioRouter.put("/contagens/:id/itens", comErro(async (req, res) => {
  const id = idDe(req);
  if (!id) { res.status(404).json({ error: "Contagem não encontrada." }); return; }
  const lista = Array.isArray(req.body?.itens) ? req.body.itens : [];
  if (lista.length > 5000) { res.status(400).json({ error: "Lista de itens grande demais." }); return; }
  const bruto = req.body?.dados && typeof req.body.dados === "object" ? req.body.dados : null;
  const dados: DadosContagem = {};
  if (bruto) {
    // grava o nome padronizado ("johnata" -> "Johnata"): a mesma pessoa não vira duas no dashboard
    if ("conferente" in bruto) dados.conferente = bruto.conferente === null || !String(bruto.conferente).trim() ? null : String(padronizarNome(String(bruto.conferente).slice(0, 150)));
    for (const k of ["hora_inicio", "hora_termino"] as const) {
      if (!(k in bruto)) continue;
      const h = lerHora(bruto[k]);
      if (h === undefined) { res.status(400).json({ error: `Horário de ${k === "hora_inicio" ? "início" : "término"} inválido (use HH:MM).` }); return; }
      dados[k] = h;
    }
  }
  const itens = [];
  for (const it of lista) {
    const itemId = Number(it?.id);
    if (!Number.isInteger(itemId)) { res.status(400).json({ error: "Item inválido." }); return; }
    const novo: { id: number; contado?: number | null; obs?: string | null } = { id: itemId };
    if ("contado" in it) {
      if (it.contado === null || it.contado === "") novo.contado = null;
      else {
        const n = Number(it.contado);
        if (!Number.isFinite(n) || n < 0 || n > 1e9) { res.status(400).json({ error: "Quantidade contada inválida (use número, 0 ou mais)." }); return; }
        novo.contado = n;
      }
    }
    if ("obs" in it) novo.obs = it.obs === null ? null : String(it.obs).slice(0, 255);
    itens.push(novo);
  }
  const alterados = itens.length ? await lancarContagem(id, itens, quem(req)) : 0;
  if (Object.keys(dados).length) await salvarDados(id, dados);
  res.json({ alterados, contagem: await obterContagem(id) });
}));

inventarioRouter.post("/contagens/:id/ficha", upload.single("file"), comErro(async (req, res) => {
  const id = idDe(req);
  if (!id) { res.status(404).json({ error: "Contagem não encontrada." }); return; }
  if (!req.file) { res.status(400).json({ error: "Escolha o arquivo da ficha preenchida (.xlsx)." }); return; }
  let r;
  try { r = await importarFicha(id, req.file.buffer, quem(req)); }
  catch (e) {
    if (e instanceof ErroInventario) throw e;
    res.status(400).json({ error: "Não consegui ler a planilha: envie a ficha em .xlsx." }); return;
  }
  res.json({ ...r, contagem: await obterContagem(id) });
}));

inventarioRouter.post("/contagens/:id/status", requireAdmin, comErro(async (req, res) => {
  const id = idDe(req), status = req.body?.status;
  if (!id || (status !== "aberta" && status !== "finalizada")) { res.status(400).json({ error: "Status inválido." }); return; }
  if (!(await mudarStatus(id, status, quem(req)))) { res.status(404).json({ error: "Contagem não encontrada." }); return; }
  res.json(await obterContagem(id));
}));

inventarioRouter.delete("/contagens/:id", requireAdmin, asyncHandler(async (req, res) => {
  const id = idDe(req);
  if (!id || !(await excluirContagem(id))) { res.status(404).json({ error: "Contagem não encontrada." }); return; }
  res.json({ ok: true });
}));
