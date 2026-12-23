import { base } from "../src/dados/tabelas";
import { gerarExemplo } from "../src/exemplo";
import { runIngestionFromRows } from "../src/ingest/registry";
import * as motor from "../src/motor";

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
const { DATA: d, CUBE: c } = await motor.dadosControleGeral();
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

// reenviar a mesma planilha não pode duplicar o histórico
for (const k of ["expedicao_pedidos", "expedicao_itens", "movimentacao", "recebimento", "devolucao"] as const) {
  await runIngestionFromRows(k, base, rows(k));
}
const d2 = (await motor.dadosControleGeral()).DATA;
igual("reenvio: pedidos", d2.expedicao.pedidos_recebidos, d.expedicao.pedidos_recebidos);
igual("reenvio: movimentações", d2.movimentacao.total_movimentacoes, d.movimentacao.total_movimentacoes);
igual("reenvio: carretas", d2.recebimento.total_carretas, d.recebimento.total_carretas);
igual("reenvio: devoluções", d2.devolucao.qtd_total_recebida, d.devolucao.qtd_total_recebida);

if (falhas) throw new Error(`${falhas} conferência(s) falharam`);
