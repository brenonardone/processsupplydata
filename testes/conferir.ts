import { base } from "../src/dados/tabelas";
import { gerarExemplo } from "../src/exemplo";
import { runIngestionFromRows } from "../src/ingest/registry";
import * as motor from "../src/motor";
import { buildDashboardBundle } from "../src/kpis/bundle";
import { buildCube } from "../src/kpis/cube";
import { atender } from "../src/api";

/** Confere os painéis contra somas feitas direto nas planilhas fictícias. */
let falhas = 0;
function igual(nome: string, obtido: unknown, esperado: unknown) {
  const ok = typeof obtido === "number" && typeof esperado === "number" ? Math.abs(obtido - esperado) < 0.01 : obtido === esperado;
  if (!ok) falhas++;
  console.log(`${ok ? "ok   " : "FALHA"} ${nome}: ${obtido}${ok ? "" : ` (esperado ${esperado})`}`);
}
const planilhas = gerarExemplo();
const rows = (kind: string) => planilhas.filter((p) => p.kind === kind).flatMap((p) => p.rows);
const soma = (l: Record<string, any>[], c: string) => l.reduce((t, r) => t + (Number(r[c]) || 0), 0);

await motor.carregarExemplo("2026-12-01 08:00");
const d = await buildDashboardBundle(), c = await buildCube();
const ped = rows("expedicao_pedidos"), cap = rows("armazenagem_capacidade");
igual("pedidos", d.expedicao.pedidos_recebidos, ped.length);
igual("pedidos faturados", d.expedicao.pedidos_faturados, ped.filter((p) => String(p["STATUS.PEDIDO"]).startsWith("FATURADO")).length);
igual("pedidos no cubo", soma(c.expedicao, "pedidos"), ped.length);
igual("carretas", d.recebimento.total_carretas, new Set(rows("recebimento").map((r) => r["NFT"])).size);
igual("unidades recebidas", d.recebimento.qtd_total_enviada, soma(rows("recebimento"), "QTD. ENVIADA"));
igual("posições livres", d.armazenagem.posicoes_livres, cap.filter((x) => !x["Ocupado"] && !x["Inoperante (marque X)"]).length);
igual("movimentações", d.movimentacao.total_movimentacoes, rows("movimentacao").length);
igual("devoluções", d.devolucao.qtd_total_recebida, soma(rows("devolucao"), "QUANTIDADE RECEBIDA"));
igual("avarias", d.avarias.qtd_total, soma(rows("avarias"), "QUANTIDADE"));
igual("avarias no cubo", soma(c.avarias, "qtd"), soma(rows("avarias"), "QUANTIDADE"));

// telas que consultam os dados na hora, pelas mesmas rotas que as páginas usam
const api = async (url: string, metodo = "GET", corpo?: unknown): Promise<any> => {
  const r = await atender({ metodo, url: `/api${url}`, corpo, site: "http://app/" } as Parameters<typeof atender>[0]);
  if (r.status !== 200) throw new Error(`${url}: ${JSON.stringify(r.json)}`);
  return r.arquivo ?? r.json;
};
const est = rows("armazenagem_estoque"), t3 = await api("/dashboard/tesseract-3d"), sit = t3.rows.map((r: { s: string }) => r.s).join("");
igual("tesseract: posições", sit.replaceAll("X", "").length, cap.length);
igual("tesseract: livres", sit.split("L").length - 1, d.armazenagem.posicoes_livres);
igual("tesseract: inoperantes", sit.split("I").length - 1, cap.filter((x) => x["Inoperante (marque X)"]).length);
igual("tesseract: unidades", t3.rows.flatMap((r: { q: number[] }) => r.q).reduce((a: number, b: number) => a + b, 0), soma(est, "Quantidade"));
const cor = (await api("/dashboard/mapa-armazenagem/corredores")).corredores;
igual("planta: posições", soma(cor, "total"), cap.length);
const mk = await api("/dashboard/estoque-marketing/app-dados");
igual("marketing app: saldo", soma(mk.items, "q"), soma(rows("mkt_estoque_atual"), "Saldo Atual"));
igual("marketing app: medidas", Object.keys(mk.med).length, rows("mkt_medidas").length);
const alvo = ped.find((p) => p["CLIENTE"] !== "0")!;
igual("buscar pedido", (await api(`/dashboard/buscar-pedido?q=${alvo["PEDIDO"]}`)).resultados.length, 1);
const cod = String(est[0]!["Codigo do produto"]), prod = (await api(`/dashboard/buscar-estoque?q=${cod}`)).resultados.find((p: { codigo: string }) => p.codigo === cod);
igual("buscar estoque", prod.quantidade, soma(est.filter((e) => String(e["Codigo do produto"]) === cod), "Quantidade") + soma(rows("arm40_unidades").filter((e) => String(e["CÓDIGO"]) === cod), "QUANTIDADE"));
const fichas = (await api("/inventario/contagens")).contagens;
igual("contagens: fichas", fichas.length, 2);
const ruaG = (await api("/contagem-guiada/ruas")).ruas[0];
igual("contagem guiada: contados", ruaG.contados, 20);
const ano = (await api("/resumo/periodos")).anos.at(-1), mes = ano.meses.at(-1);
await api(`/resumo/mes/${mes.ano}/${mes.mes}`); await api(`/resumo/ano/${ano.ano}`);
for (const k of ["mkt_medidas", "fichas_palete", "armazenagem_estoque"]) igual(`exportar ${k}`, (await api(`/uploads/${k}/export`)).dados.length > 1000, true);
igual("ficha em Excel", (await api(`/inventario/contagens/${fichas[0].id}/ficha.xlsx`)).dados.length > 1000, true);
igual("telemetria", String((await api("/telemetria?fonte=resumo&mes=2026-11")).dados).includes("</html>"), true);

// reenviar a mesma planilha não pode duplicar o histórico
for (const k of ["expedicao_pedidos", "expedicao_itens", "movimentacao", "recebimento", "devolucao"] as const) {
  await runIngestionFromRows(k, base, rows(k));
}
const d2 = await buildDashboardBundle();
igual("reenvio: pedidos", d2.expedicao.pedidos_recebidos, d.expedicao.pedidos_recebidos);
igual("reenvio: movimentações", d2.movimentacao.total_movimentacoes, d.movimentacao.total_movimentacoes);
igual("reenvio: carretas", d2.recebimento.total_carretas, d.recebimento.total_carretas);
igual("reenvio: devoluções", d2.devolucao.qtd_total_recebida, d.devolucao.qtd_total_recebida);

// Capacidade e Estoque enviados no mesmo minuto: a foto do Resumo tem de sair com os dois
{
  const csv = (l: Record<string, any>[]) => { const k = Object.keys(l[0]!); return new TextEncoder().encode([k, ...l.map((r) => k.map((c) => r[c] ?? ""))].map((x) => x.join(";")).join("\n")); };
  await motor.importar("armazenagem_capacidade", "capacidade.csv", csv(cap), "2026-12-01 09:00");
  await motor.importar("armazenagem_estoque", "estoque.csv", csv(est), "2026-12-01 09:00");
  igual("foto da armazenagem: unidades", base.linhas("armazenagem_fotos").at(-1)!.unidades, soma(est, "Quantidade"));
}

if (falhas) throw new Error(`${falhas} conferência(s) falharam`);
