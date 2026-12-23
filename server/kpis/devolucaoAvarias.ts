import { pool } from "../db/pool.js";
import { dailySeries, dateFilterSql, type DateRange } from "./util.js";

function topGroupBy(rows: any[], key: string, qtyKey: string, n: number) {
  const m = new Map<string, { registros: number; qtd: number }>();
  for (const r of rows) {
    const k = r[key];
    if (!k) continue;
    const cur = m.get(k) ?? { registros: 0, qtd: 0 };
    cur.registros += 1;
    cur.qtd += Number(r[qtyKey] ?? 0);
    m.set(k, cur);
  }
  return [...m.entries()]
    .sort((a, b) => b[1].registros - a[1].registros)
    .slice(0, n)
    .map(([nome, v]) => ({ nome, ...v }));
}

export async function kpiDevolucao(range: DateRange) {
  const { clause, params } = dateFilterSql("data_conferencia", range);
  const [dv] = await pool.query<any[]>(
    `SELECT codigo, descricao, cliente, data_conferencia, quantidade_recebida, condicao, destino_produto, motivo, ofensor
     FROM devolucoes ${clause}`,
    params
  );

  const total = dv.length;
  const qtdTotal = dv.reduce((acc, r) => acc + Number(r.quantidade_recebida ?? 0), 0);
  const descarteQtd = dv.filter((r) => r.condicao === "DESCARTE").reduce((acc, r) => acc + Number(r.quantidade_recebida ?? 0), 0);

  const topProdutos = new Map<string, { descricao: string; registros: number; qtd: number }>();
  for (const r of dv) {
    if (!r.codigo) continue;
    const cur = topProdutos.get(r.codigo) ?? { descricao: r.descricao ?? "", registros: 0, qtd: 0 };
    cur.registros += 1;
    cur.qtd += Number(r.quantidade_recebida ?? 0);
    topProdutos.set(r.codigo, cur);
  }

  return {
    total_registros: total,
    qtd_total_recebida: qtdTotal,
    taxa_descarte_sobre_qtd_recebida: qtdTotal ? descarteQtd / qtdTotal : null,
    por_motivo: topGroupBy(dv, "motivo", "quantidade_recebida", 15),
    por_ofensor: topGroupBy(dv, "ofensor", "quantidade_recebida", 15).map((r) => ({
      ofensor: r.nome,
      registros: r.registros,
      qtd: r.qtd,
      pct_registros: total ? r.registros / total : null,
    })),
    top_produtos_devolvidos: [...topProdutos.entries()]
      .sort((a, b) => b[1].qtd - a[1].qtd)
      .slice(0, 15)
      .map(([codigo, v]) => ({ codigo, ...v })),
    evolucao_diaria: dailySeries(dv.map((r) => r.data_conferencia)),
  };
}

export async function kpiAvarias(range: DateRange) {
  const { clause, params } = dateFilterSql("data", range);
  const [av] = await pool.query<any[]>(
    `SELECT codigo, descricao, data, quantidade, obs FROM avarias ${clause}`,
    params
  );

  const total = av.length;
  const qtdTotal = av.reduce((acc, r) => acc + Number(r.quantidade ?? 0), 0);
  const produtosDistintos = new Set(av.map((r) => r.codigo)).size;

  const topProdutos = new Map<string, { descricao: string; registros: number; qtd: number }>();
  for (const r of av) {
    if (!r.codigo) continue;
    const cur = topProdutos.get(r.codigo) ?? { descricao: r.descricao ?? "", registros: 0, qtd: 0 };
    cur.registros += 1;
    cur.qtd += Number(r.quantidade ?? 0);
    topProdutos.set(r.codigo, cur);
  }

  return {
    total_registros: total,
    qtd_total: qtdTotal,
    produtos_distintos_afetados: produtosDistintos,
    por_motivo: topGroupBy(av, "obs", "quantidade", 15),
    top_produtos_afetados: [...topProdutos.entries()]
      .sort((a, b) => b[1].qtd - a[1].qtd)
      .slice(0, 15)
      .map(([codigo, v]) => ({ codigo, ...v })),
    evolucao_diaria: dailySeries(av.map((r) => r.data)),
  };
}
