import { Router } from "express";
import { requireAdmin, requireAuth } from "../auth.js";
import { abasExportaveis, buildControleGeralExportHtml, buildResumoExportHtml, buildRitmoExportHtml, type AbaExportavel, type PaginaExport } from "../export/exportHtml.js";
import { asyncHandler } from "../asyncHandler.js";
import { randomBytes } from "node:crypto";
import { pool } from "../db/pool.js";
import type { RowDataPacket, ResultSetHeader } from "mysql2";

/** Gera um HTML estático (dados atuais já embutidos, sem precisar de
 * servidor/login pra abrir) das páginas do dashboard -- botão "Exportar
 * HTML" na Administração. Só admin: monta o bundle completo do banco
 * (incluindo TODAS as posições do Mapa do Galpão/Mapa das Prateleiras,
 * não só as top-N que aparecem nos gráficos), o que é mais pesado que uma
 * consulta normal de dashboard. */
export const exportRouter = Router();
exportRouter.use(requireAuth, requireAdmin);

// Abas de cada página que podem ir no HTML (pra montar a seleção na
// Administração).
exportRouter.get("/abas", asyncHandler(async (_req, res) => {
  const [controle_geral, ritmo, resumo] = await Promise.all([abasExportaveis("controle_geral"), abasExportaveis("ritmo"), abasExportaveis("resumo")]);
  res.json({ controle_geral, ritmo, resumo });
}));

/** Monta o HTML da página pedida (mesma função para download e link). */
function montar(pagina: PaginaExport, abas?: string[]) {
  return pagina === "ritmo" ? buildRitmoExportHtml(abas) : pagina === "resumo" ? buildResumoExportHtml(abas) : buildControleGeralExportHtml(abas);
}
const ROTAS: Record<string, PaginaExport> = { "controle-geral": "controle_geral", "ritmo-operacional": "ritmo", "resumo-mensal": "resumo" };
const ARQUIVOS: Record<PaginaExport, string> = { controle_geral: "controle-geral-glp", ritmo: "ritmo-operacional", resumo: "resumo" };

function abasDaQuery(q: unknown): string[] | undefined {
  return typeof q === "string" ? q.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
}

/** Nome do arquivo diz o recorte: todas = sem sufixo; 1 aba = o id;
 * várias = "N-abas". */
function nomeArquivo(base: string, abas: AbaExportavel[], total: number, unidade = "abas"): string {
  const sufixo = abas.length === total ? "" : abas.length === 1 ? `_${abas[0].id}` : `_${abas.length}-${unidade}`;
  return `${base}_${new Date().toISOString().slice(0, 10)}${sufixo}.html`;
}

// `?abas=id1,id2` exporta só essas abas; sem o parâmetro, todas.
exportRouter.get("/:pagina(controle-geral|ritmo-operacional|resumo-mensal).html", asyncHandler(async (req, res) => {
  const pagina: PaginaExport = ROTAS[req.params.pagina] ?? "controle_geral";
  const abasPedidas = abasDaQuery(req.query.abas);
  const disponiveis = await abasExportaveis(pagina);
  if (abasPedidas && !disponiveis.some((a) => abasPedidas.includes(a.id))) {
    res.status(400).json({ error: "Escolha pelo menos uma aba para exportar." });
    return;
  }
  const { html, abas } = await montar(pagina, abasPedidas);
  const base = ARQUIVOS[pagina];
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${nomeArquivo(base, abas, disponiveis.length, pagina === "resumo" ? "periodos" : "abas")}"`);
  res.send(html);
}));

// ---------------------------------------------------------------------------
// Links compartilháveis: guarda uma "foto" do HTML no banco e serve em
// /c/<token> sem login (ver publicLinkRouter). Pra quem não abre .html anexo
// (iPhone/WhatsApp): o link abre direto no navegador, com gráficos e abas.
// ---------------------------------------------------------------------------
const TITULOS: Record<PaginaExport, string> = { controle_geral: "Controle Geral", ritmo: "Ritmo Operacional", resumo: "Resumo" };

exportRouter.post("/links", asyncHandler(async (req, res) => {
  const pagina: PaginaExport = req.body?.pagina === "ritmo" ? "ritmo" : req.body?.pagina === "resumo" ? "resumo" : "controle_geral";
  const abasPedidas = Array.isArray(req.body?.abas) ? (req.body.abas as unknown[]).filter((a): a is string => typeof a === "string") : undefined;
  const dias = Math.min(90, Math.max(1, Math.floor(Number(req.body?.dias) || 7)));
  const disponiveis = await abasExportaveis(pagina);
  if (abasPedidas && !disponiveis.some((a) => abasPedidas.includes(a.id))) {
    res.status(400).json({ error: "Escolha pelo menos uma aba para compartilhar." });
    return;
  }
  const { html, abas } = await montar(pagina, abasPedidas);
  const recorte = abas.length === disponiveis.length ? "completo" : abas.map((a) => a.label).join(", ");
  const rotulo = `${TITULOS[pagina]} — ${recorte}`.slice(0, 200);
  const token = randomBytes(24).toString("base64url");
  // Limpeza oportunista dos vencidos.
  await pool.query("DELETE FROM links_compartilhados WHERE expira_em < NOW()");
  await pool.query(
    "INSERT INTO links_compartilhados (token, pagina, rotulo, html, criado_por, expira_em) VALUES (?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))",
    [token, pagina, rotulo, html, req.user?.email ?? null, dias],
  );
  res.json({ url: `${req.protocol}://${req.get("host")}/c/${token}`, rotulo, dias });
}));

exportRouter.get("/links", asyncHandler(async (req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT id, token, rotulo, criado_por, criado_em, expira_em, acessos, LENGTH(html) AS bytes FROM links_compartilhados WHERE expira_em >= NOW() ORDER BY id DESC LIMIT 50",
  );
  const base = `${req.protocol}://${req.get("host")}`;
  res.json({ links: rows.map((r) => ({ ...r, token: undefined, url: `${base}/c/${r.token}` })) });
}));

exportRouter.delete("/links/:id", asyncHandler(async (req, res) => {
  const [r] = await pool.query<ResultSetHeader>("DELETE FROM links_compartilhados WHERE id = ?", [Number(req.params.id)]);
  res.json({ ok: r.affectedRows > 0 });
}));

/** Público (sem login): quem tem o link vê o snapshot até o vencimento. */
export const publicLinkRouter = Router();
publicLinkRouter.get("/:token", asyncHandler(async (req, res) => {
  const token = String(req.params.token);
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT id, html FROM links_compartilhados WHERE token = ? AND expira_em >= NOW()",
    [token],
  );
  const r = rows[0];
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cache-Control", "private, no-store");
  if (!r) {
    res.status(404).type("html").send(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Link expirado</title><body style="font-family:sans-serif;max-width:420px;margin:20vh auto;padding:0 20px;text-align:center"><h2>Link expirado ou inexistente</h2><p>Peça um novo link a quem compartilhou.</p></body>',
    );
    return;
  }
  await pool.query("UPDATE links_compartilhados SET acessos = acessos + 1 WHERE id = ?", [r.id]);
  res.type("html").send(r.html);
}));
