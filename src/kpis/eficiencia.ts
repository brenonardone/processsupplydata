/**
 * Índice de Eficiência de Armazenagem -- porta fiel de indice_armazenagem()
 * em src/eficiencia.py. Só esse índice é usado pelo dashboard.html
 * (indices_eficiencia.armazenagem); os índices de expedição e produtividade
 * do script original não são consumidos pela página e não foram portados.
 */
function clip(x: number | null, lo = 0, hi = 100): number | null {
  if (x === null || !Number.isFinite(x)) return null;
  return Math.max(lo, Math.min(hi, x));
}

function round2(x: number | null): number | null {
  return x === null ? null : Math.round(x * 100) / 100;
}

export function indiceArmazenagem(
  armKpis: {
    taxa_ocupacao: number | null;
    produtos_sem_movimentacao_no_periodo: { pct_do_catalogo_em_estoque: number | null };
  },
  faixaSaudavel: [number, number] = [0.7, 0.9]
) {
  const [lo, hi] = faixaSaudavel;
  const ocup = armKpis.taxa_ocupacao;
  let scoreOcup: number | null;
  if (ocup === null) scoreOcup = null;
  else if (ocup >= lo && ocup <= hi) scoreOcup = 100;
  else if (ocup < lo) scoreOcup = clip((100 * ocup) / lo);
  else scoreOcup = clip(100 * (1 - (ocup - hi) / (1 - hi)));

  const pctSemMov = armKpis.produtos_sem_movimentacao_no_periodo.pct_do_catalogo_em_estoque ?? 0;
  const scoreGiro = clip(100 * (1 - pctSemMov));

  const componentes = {
    ocupacao_saudavel: {
      valor_pct: ocup,
      score: scoreOcup,
      peso: 0.5,
      descricao: `Distância da faixa saudável de ocupação operacional (${Math.round(lo * 100)}%–${Math.round(
        hi * 100
      )}%). Faixa é uma referência operacional comum (nem ocioso, nem sem margem de manobra) -- não é um dado da planilha, é convenção assumida e ajustável.`,
    },
    produtos_em_giro: {
      valor_pct: 1 - pctSemMov,
      score: scoreGiro,
      peso: 0.5,
      descricao:
        "% de produtos em estoque que tiveram ao menos 1 saída no período coberto pela base de movimentação (proxy de giro; ver limitação de período em kpi_armazenagem.entradas_saidas).",
    },
  };

  let scoreSoma = 0;
  let pesoTotal = 0;
  for (const c of Object.values(componentes)) {
    if (c.score !== null) {
      scoreSoma += c.score * c.peso;
      pesoTotal += c.peso;
    }
  }
  const scoreFinal = pesoTotal ? clip(scoreSoma / pesoTotal) : null;

  return {
    score: round2(scoreFinal),
    formula: "0.5 × score(ocupação saudável) + 0.5 × score(% produtos em giro)",
    componentes,
    interpretacao:
      "0–100. Penaliza tanto sobrecarga de ocupação quanto ociosidade excessiva, e penaliza estoque parado.",
    limitacoes:
      "Não inclui produtividade nem qualidade porque a planilha de armazenagem não tem série histórica própria (é uma foto do estoque atual) -- só o cruzamento com a base de movimentação permite estimar giro, e apenas para o período que ela cobre.",
  };
}
