import { pool } from "../db/pool.js";
import { padronizarNome } from "../nomes.js";
import { countBy, dailySeries, dateFilterSql, mean, median, percentile, type DateRange } from "./util.js";

const STATUS_ATRASADOS = new Set(["ENTREGUE COM ATRASO", "EM TRANSPORTE ATRASADO"]);
const STATUS_CONCLUIDOS = new Set(["ENTREGUE", "ENTREGUE COM ATRASO"]);

export async function kpiExpedicao(range: DateRange) {
  const { clause, params } = dateFilterSql("ped_emissao", range);
  const [pedidos] = await pool.query<any[]>(
    `SELECT pedido, cliente, cliente_nome, canal, status_pedido, status_entrega, qtd_pedido,
            qtd_entregue, ped_emissao, ciclo_emissao_romaneio_dias, ciclo_emissao_entrega_dias
     FROM pedidos ${clause}`,
    params
  );

  const total = pedidos.length;
  const comStatus = pedidos.filter((p) => p.status_entrega).length;
  const atrasados = pedidos.filter((p) => STATUS_ATRASADOS.has(p.status_entrega)).length;
  // Entregues SEM atraso: concluídos que não estão entre os atrasados. (Antes
  // era concluídos - atrasados, que misturava "entregue com atraso" com
  // "em transporte atrasado" e dava sempre 0.)
  const entreguesOk = pedidos.filter((p) => STATUS_CONCLUIDOS.has(p.status_entrega) && !STATUS_ATRASADOS.has(p.status_entrega)).length;
  const faturados = pedidos.filter((p) => ["FATURADO", "FATURADO-PARCIAL"].includes(p.status_pedido)).length;

  const porCliente = new Map<string, { nome: string; count: number }>();
  for (const p of pedidos) {
    if (!p.cliente || p.cliente === "0") continue;
    const cur = porCliente.get(p.cliente) ?? { nome: p.cliente_nome ?? p.cliente, count: 0 };
    cur.count += 1;
    if (p.cliente_nome) cur.nome = p.cliente_nome;
    porCliente.set(p.cliente, cur);
  }
  const topClientes = [...porCliente.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 20)
    .map(([cliente, v]) => ({ cliente, nome: v.nome, pedidos: v.count }));

  const dateInicioClause = dateFilterSql("data_geracao", { inicio: range.inicio, fim: range.fim });
  const [itens] = await pool.query<any[]>(
    `SELECT produto, desc_prod, qtd_liberada FROM itens_separacao ${dateInicioClause.clause}`,
    dateInicioClause.params
  );
  const porProduto = new Map<string, { desc: string; qtd: number }>();
  for (const it of itens) {
    if (!it.produto) continue;
    const cur = porProduto.get(it.produto) ?? { desc: it.desc_prod ?? "", qtd: 0 };
    cur.qtd += Number(it.qtd_liberada ?? 0);
    porProduto.set(it.produto, cur);
  }
  const produtosMaisPedidos = [...porProduto.entries()]
    .sort((a, b) => b[1].qtd - a[1].qtd)
    .slice(0, 20)
    .map(([produto, v]) => ({ produto, descricao: v.desc, qtd: v.qtd }));

  const [complexidadeRows] = await pool.query<any[]>(
    `SELECT pedido, COUNT(DISTINCT produto) AS itens_distintos
     FROM itens_separacao
     WHERE pedido IS NOT NULL
     GROUP BY pedido
     ORDER BY itens_distintos DESC
     LIMIT 20`
  );
  const pedidosMaiorComplexidade = complexidadeRows.map((r) => ({
    pedido: r.pedido,
    itens_distintos: Number(r.itens_distintos),
  }));

  return {
    pedidos_recebidos: total,
    pedidos_por_canal: countBy(pedidos, (p) => p.canal),
    pedidos_faturados: faturados,
    pedidos_pendentes_faturamento: total - faturados,
    pedidos_com_status_transporte: comStatus,
    pedidos_atrasados: atrasados,
    pct_no_prazo_sobre_com_status: comStatus ? 1 - atrasados / comStatus : null,
    pedidos_entregues_ok: entreguesOk,
    tempo_ciclo_emissao_romaneio_dias: {
      media: mean(pedidos.map((p) => p.ciclo_emissao_romaneio_dias)),
      mediana: median(pedidos.map((p) => p.ciclo_emissao_romaneio_dias)),
      p90: percentile(pedidos.map((p) => p.ciclo_emissao_romaneio_dias), 0.9),
    },
    tempo_ciclo_emissao_entrega_dias: {
      media: mean(pedidos.map((p) => p.ciclo_emissao_entrega_dias)),
      mediana: median(pedidos.map((p) => p.ciclo_emissao_entrega_dias)),
      p90: percentile(pedidos.map((p) => p.ciclo_emissao_entrega_dias), 0.9),
    },
    top_clientes_por_pedidos: topClientes,
    produtos_mais_pedidos: produtosMaisPedidos,
    pedidos_maior_complexidade: pedidosMaiorComplexidade,
    evolucao_diaria_pedidos: dailySeries(pedidos.map((p) => p.ped_emissao)),
  };
}

export async function kpiConferentesAging(range: DateRange) {
  const { clause, params } = dateFilterSql("data_liberac", range);
  const [itens] = await pool.query<any[]>(
    `SELECT canal, aging_horas, conferente, qtd_apontada, tempo_separacao_horas FROM itens_separacao ${clause}`,
    params
  );
  for (const it of itens) it.conferente = padronizarNome(it.conferente); // "johnata" = "Johnata" (server/nomes.ts)

  const out: Record<string, { aging_mediano_dias: number | null; n: number }> = {};
  for (const canal of ["B2B", "B2C"]) {
    const s = itens.filter((i) => i.canal === canal && i.aging_horas !== null).map((i) => Number(i.aging_horas) / 24);
    out[canal] = { aging_mediano_dias: median(s), n: s.length };
  }

  const porConferente = new Map<string, { qtd: number; tempos: number[] }>();
  for (const it of itens) {
    if (!it.conferente) continue;
    const cur = porConferente.get(it.conferente) ?? { qtd: 0, tempos: [] };
    cur.qtd += Number(it.qtd_apontada ?? 0);
    if (it.tempo_separacao_horas !== null) cur.tempos.push(Number(it.tempo_separacao_horas));
    porConferente.set(it.conferente, cur);
  }
  const mediaConf = mean([...porConferente.values()].map((v) => v.qtd));
  const ranking = [...porConferente.entries()]
    .sort((a, b) => b[1].qtd - a[1].qtd)
    .map(([conferente, v]) => ({
      conferente,
      itens_apontados: v.qtd,
      tempo_mediano_separacao_horas: median(v.tempos),
      vs_media_pct: mediaConf ? (v.qtd - mediaConf) / mediaConf : null,
    }));

  return { aging_por_canal: out, ranking_conferentes: ranking, conferentes_ativos: porConferente.size };
}
