import { pool } from "../db/pool.js";

/** Classificação ABC por concentração acumulada: A = até 80% do total,
 * B = até 95%, C = o resto -- mesmos cortes de pd.cut([0,.8,.95,1.0000001])
 * no kpis.py original. */
function classificarABC(valores: number[]): { A: number; B: number; C: number } {
  const sorted = [...valores].sort((a, b) => b - a);
  const total = sorted.reduce((a, b) => a + b, 0);
  const counts = { A: 0, B: 0, C: 0 };
  if (total <= 0) return counts;
  let cum = 0;
  for (const v of sorted) {
    cum += v;
    const frac = cum / total;
    if (frac <= 0.8) counts.A++;
    else if (frac <= 0.95) counts.B++;
    else counts.C++;
  }
  return counts;
}

export async function kpiArmazenagem() {
  const [capacidade] = await pool.query<any[]>("SELECT corredor, ocupado, inoperante FROM capacidade");
  const [estoqueRows] = await pool.query<any[]>(
    "SELECT codigo_produto, descricao, quantidade, data_requisicao FROM estoque"
  );
  const [movRows] = await pool.query<any[]>(
    "SELECT codigo_produto, quantidade, tipo_movimentacao, locacao FROM movimentos"
  );
  const [movAgg] = await pool.query<any[]>(
    `SELECT tipo_movimentacao, SUM(quantidade) as qtd
     FROM movimentos WHERE tipo_movimentacao IN ('STOCKENTRY','STOCKOUT') GROUP BY tipo_movimentacao`
  );

  const capTotal = capacidade.length;
  const inoperantes = capacidade.filter((c) => c.inoperante).length;
  const capOperacional = capTotal - inoperantes;
  const ocupadas = capacidade.filter((c) => c.ocupado && !c.inoperante).length;
  const taxaOcupacao = capOperacional ? ocupadas / capOperacional : null;

  const porCorredor = new Map<string, { total: number; inoperante: number; ocupado: number }>();
  for (const c of capacidade) {
    const key = c.corredor ?? "—";
    const cur = porCorredor.get(key) ?? { total: 0, inoperante: 0, ocupado: 0 };
    cur.total += 1;
    if (c.inoperante) cur.inoperante += 1;
    if (c.ocupado && !c.inoperante) cur.ocupado += 1;
    porCorredor.set(key, cur);
  }
  // Origem do palete em cada posição ocupada (operacional): cruza
  // capacidade.posicao com estoque.alocado. Origem vazia = GLP (linhas
  // antigas, mesma regra da busca do estoque), e posição marcada como
  // ocupada na capacidade sem palete no relatório de estoque também conta
  // como GLP -- assim a coluna sempre soma a taxa de ocupação. Se uma
  // posição tiver paletes de mais de uma origem (não acontece na prática),
  // vale a primeira em ordem alfabética.
  const [origemRows] = await pool.query<any[]>(
    `SELECT c.corredor, COALESCE(o.origem, 'GLP') AS origem, COUNT(*) AS n
     FROM capacidade c
     LEFT JOIN (
       SELECT alocado, MIN(CASE WHEN origem IN ('ARM40', 'BLOQUEADOS') THEN origem ELSE 'GLP' END) AS origem
       FROM estoque WHERE alocado IS NOT NULL GROUP BY alocado
     ) o ON o.alocado = c.posicao
     WHERE c.ocupado = 1 AND c.inoperante = 0
     GROUP BY c.corredor, COALESCE(o.origem, 'GLP')`
  );
  const origemPorCorredor = new Map<string, { glp: number; arm40: number; bloqueados: number }>();
  for (const r of origemRows) {
    const key = r.corredor ?? "—";
    const cur = origemPorCorredor.get(key) ?? { glp: 0, arm40: 0, bloqueados: 0 };
    const n = Number(r.n ?? 0);
    if (r.origem === "ARM40") cur.arm40 += n;
    else if (r.origem === "BLOQUEADOS") cur.bloqueados += n;
    else cur.glp += n;
    origemPorCorredor.set(key, cur);
  }

  const ocupacaoPorCorredor = [...porCorredor.entries()]
    .map(([corredor, v]) => {
      const operacional = v.total - v.inoperante;
      return {
        corredor,
        capacidade: v.total,
        operacional,
        ocupadas: v.ocupado,
        taxa_ocupacao: operacional ? v.ocupado / operacional : null,
        por_origem: origemPorCorredor.get(corredor) ?? { glp: 0, arm40: 0, bloqueados: 0 },
      };
    })
    .sort((a, b) => (b.taxa_ocupacao ?? 0) - (a.taxa_ocupacao ?? 0));

  const entradas = Number(movAgg.find((m) => m.tipo_movimentacao === "STOCKENTRY")?.qtd ?? 0);
  const saidasRaw = Number(movAgg.find((m) => m.tipo_movimentacao === "STOCKOUT")?.qtd ?? 0);
  const saidas = -saidasRaw;

  const estoquePorProduto = new Map<string, number>();
  const descricaoPorProduto = new Map<string, string>();
  for (const e of estoqueRows) {
    if (!e.codigo_produto) continue;
    estoquePorProduto.set(e.codigo_produto, (estoquePorProduto.get(e.codigo_produto) ?? 0) + Number(e.quantidade ?? 0));
    if (!descricaoPorProduto.has(e.codigo_produto) && e.descricao) descricaoPorProduto.set(e.codigo_produto, e.descricao);
  }
  const volumeTotalEstoque = [...estoquePorProduto.values()].reduce((a, b) => a + b, 0);

  const saidasPorProduto = new Map<string, number>();
  for (const m of movRows) {
    if (m.tipo_movimentacao !== "STOCKOUT" || !m.codigo_produto) continue;
    saidasPorProduto.set(m.codigo_produto, (saidasPorProduto.get(m.codigo_produto) ?? 0) + Math.abs(Number(m.quantidade ?? 0)));
  }

  const produtosMovimentados = new Set(saidasPorProduto.keys());
  const produtosNoEstoque = new Set(estoquePorProduto.keys());
  const semMovimentacao = [...produtosNoEstoque].filter((p) => !produtosMovimentados.has(p));
  const semMovSet = new Set(semMovimentacao);

  type GiroRow = { produto: string; estoque_atual: number; saidas_periodo: number; giro_aproximado: number };
  const giroRows: GiroRow[] = [];
  for (const [produto, estoqueAtual] of estoquePorProduto) {
    if (estoqueAtual <= 0) continue;
    const saidasP = saidasPorProduto.get(produto) ?? 0;
    giroRows.push({ produto, estoque_atual: estoqueAtual, saidas_periodo: saidasP, giro_aproximado: saidasP / estoqueAtual });
  }
  const baixoGiro = giroRows.filter((g) => g.saidas_periodo > 0).sort((a, b) => a.giro_aproximado - b.giro_aproximado).slice(0, 20);
  const altoGiro = [...giroRows].sort((a, b) => b.giro_aproximado - a.giro_aproximado).slice(0, 20);

  const abcProdutos = classificarABC([...estoquePorProduto.values()]);

  const movPorEndereco = new Map<string, number>();
  for (const m of movRows) {
    if (!m.locacao) continue;
    movPorEndereco.set(m.locacao, (movPorEndereco.get(m.locacao) ?? 0) + 1);
  }
  const abcEnderecos = classificarABC([...movPorEndereco.values()]);

  let refDate: Date | null = null;
  for (const e of estoqueRows) {
    if (!e.data_requisicao) continue;
    const d = new Date(e.data_requisicao);
    if (!refDate || d > refDate) refDate = d;
  }
  const paradosMap = new Map<string, { descricao: string; qtd: number; maxDias: number | null }>();
  for (const e of estoqueRows) {
    if (!e.codigo_produto || !semMovSet.has(e.codigo_produto)) continue;
    const cur = paradosMap.get(e.codigo_produto) ?? { descricao: e.descricao ?? "", qtd: 0, maxDias: null };
    cur.qtd += Number(e.quantidade ?? 0);
    if (e.data_requisicao && refDate) {
      const dias = Math.round((refDate.getTime() - new Date(e.data_requisicao).getTime()) / 86400000);
      if (cur.maxDias === null || dias > cur.maxDias) cur.maxDias = dias;
    }
    paradosMap.set(e.codigo_produto, cur);
  }
  const estoquePotencialmenteParado = [...paradosMap.entries()]
    .map(([produto, v]) => ({ produto, descricao: v.descricao, qtd: v.qtd, dias_desde_ultima_requisicao: v.maxDias }))
    .sort((a, b) => (b.dias_desde_ultima_requisicao ?? -1) - (a.dias_desde_ultima_requisicao ?? -1))
    .slice(0, 20);

  return {
    capacidade_total_posicoes: capTotal,
    posicoes_inoperantes: inoperantes,
    capacidade_operacional: capOperacional,
    posicoes_ocupadas: ocupadas,
    posicoes_livres: capOperacional - ocupadas,
    taxa_ocupacao: taxaOcupacao,
    ocupacao_por_corredor: ocupacaoPorCorredor,
    volume_total_em_estoque: volumeTotalEstoque,
    produtos_distintos_em_estoque: produtosNoEstoque.size,
    entradas_saidas: {
      entradas_qtd: entradas,
      saidas_qtd: saidas,
      saldo_qtd: entradas - saidas,
    },
    abc_produtos_por_volume_estoque: abcProdutos,
    abc_enderecos_por_frequencia_movimentacao: abcEnderecos,
    produtos_baixo_giro: baixoGiro,
    produtos_alto_giro: altoGiro,
    estoque_potencialmente_parado: estoquePotencialmenteParado,
    produtos_sem_movimentacao_no_periodo: {
      qtd_produtos: semMovimentacao.length,
      pct_do_catalogo_em_estoque: produtosNoEstoque.size ? semMovimentacao.length / produtosNoEstoque.size : null,
    },
  };
}
