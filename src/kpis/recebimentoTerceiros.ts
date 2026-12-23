import { linhas } from "../dados/tabelas";
import { padronizarNome } from "../nomes";
import { dailySeries, type DateRange } from "./util";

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

export async function kpiRecebimentoTerceiros(range: DateRange) {
  const rt = linhas("recebimento_terceiros");
  for (const r of rt) r.conferente = padronizarNome(r.conferente); // "johnata" = "Johnata" (server/nomes.ts)

  const total = rt.length;
  const qtdTotal = rt.reduce((acc, r) => acc + Number(r.quantidade ?? 0), 0);
  const nfsDistintas = new Set(rt.map((r) => r.nf).filter(Boolean)).size;
  const produtosDistintos = new Set(rt.map((r) => r.codigo).filter(Boolean)).size;

  const topProdutos = new Map<string, { descricao: string; registros: number; qtd: number }>();
  for (const r of rt) {
    if (!r.codigo) continue;
    const cur = topProdutos.get(r.codigo) ?? { descricao: r.descricao ?? "", registros: 0, qtd: 0 };
    cur.registros += 1;
    cur.qtd += Number(r.quantidade ?? 0);
    topProdutos.set(r.codigo, cur);
  }

  return {
    total_registros: total,
    qtd_total: qtdTotal,
    nfs_distintas: nfsDistintas,
    produtos_distintos: produtosDistintos,
    por_transportadora: topGroupBy(rt, "transportadora", "quantidade", 15),
    por_empresa: topGroupBy(rt, "empresa", "quantidade", 15),
    por_conferente: topGroupBy(rt, "conferente", "quantidade", 15),
    top_produtos: [...topProdutos.entries()]
      .sort((a, b) => b[1].qtd - a[1].qtd)
      .slice(0, 15)
      .map(([codigo, v]) => ({ codigo, ...v })),
    evolucao_diaria: dailySeries(rt.map((r) => r.data_recebimento)),
  };
}
