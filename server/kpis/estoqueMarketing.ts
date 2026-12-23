import { pool } from "../db/pool.js";
import { dailySeries } from "./util.js";

function topGroupBy(rows: any[], key: string, n: number) {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = r[key];
    if (!k) continue;
    m.set(k, (m.get(k) ?? 0) + Number(r.quantidade ?? 0));
  }
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([nome, qtd]) => ({ nome, qtd }));
}

export async function kpiEstoqueMarketing() {
  const [[rows], [cargas]] = await Promise.all([
    pool.query<any[]>("SELECT data_entrada, codigo, descricao, categoria, marca, quantidade, endereco FROM estoque_marketing"),
    // última planilha carregada (a aba mostra, para conferir se a carga nova entrou)
    pool.query<any[]>(
      `SELECT DATE_FORMAT(uploaded_at, '%Y-%m-%d %H:%i') AS em, original_filename AS arquivo, rows_inserted AS linhas
       FROM uploads WHERE kind = 'estoque_marketing' AND status = 'ok' ORDER BY uploaded_at DESC, id DESC LIMIT 1`,
    ),
  ]);

  const qtdTotal = rows.reduce((acc, r) => acc + Number(r.quantidade ?? 0), 0);
  const produtosDistintos = new Set(rows.map((r) => r.codigo)).size;

  const porProduto = new Map<string, { descricao: string; categoria: string; marca: string; qtd: number }>();
  for (const r of rows) {
    if (!r.codigo) continue;
    const cur = porProduto.get(r.codigo) ?? {
      descricao: r.descricao ?? "",
      categoria: r.categoria ?? "",
      marca: r.marca ?? "",
      qtd: 0,
    };
    cur.qtd += Number(r.quantidade ?? 0);
    porProduto.set(r.codigo, cur);
  }
  const topProdutos = [...porProduto.entries()]
    .sort((a, b) => b[1].qtd - a[1].qtd)
    .slice(0, 20)
    .map(([codigo, v]) => ({ codigo, ...v }));

  return {
    quantidade_total_em_estoque: qtdTotal,
    produtos_distintos_em_estoque: produtosDistintos,
    quantidade_por_categoria: topGroupBy(rows, "categoria", 20),
    quantidade_por_marca: topGroupBy(rows, "marca", 20),
    quantidade_por_endereco: topGroupBy(rows, "endereco", 20),
    top_produtos: topProdutos,
    evolucao_por_data_entrada: dailySeries(rows.map((r) => r.data_entrada)),
    linhas_em_estoque: rows.length,
    ultima_carga: cargas[0] ? { em: String(cargas[0].em), arquivo: String(cargas[0].arquivo ?? ""), linhas: Number(cargas[0].linhas ?? 0) } : null,
  };
}
