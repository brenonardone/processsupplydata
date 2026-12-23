/** Regra única de conversão unidade → caixa (volume) do Recebimento, usada
 * tanto pelo cubo (filtrável por dia/turno/transportadora) quanto pelo
 * ranking de produtos -- nunca reescrever o cruzamento em outro lugar.
 *
 * Fator = "Qtd.Embalag." das bases de separação (PROD B2B + PROD B2C,
 * tabela itens_separacao), cruzado pelo código do produto normalizado
 * (texto, sem espaços, maiúsculo). Conferido nos dados reais: cada produto
 * tem um único valor de Qtd.Embalag. em todas as linhas; o MAX só deixa o
 * resultado determinístico caso isso mude um dia. */
export function codigoNormalizado(v: string | null | undefined): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/\s+/g, "").toUpperCase();
  return s === "" ? null : s;
}

export const FATOR_CAIXA_SQL = `
  SELECT UPPER(REPLACE(produto, ' ', '')) AS codigo, MAX(qtd_embalag) AS fator
  FROM itens_separacao
  WHERE produto IS NOT NULL AND qtd_embalag > 0
  GROUP BY codigo`;

/** Produto sem fator não é descartado: suas unidades viram caixas pela
 * média de unidades por caixa dos produtos que TÊM fator no mesmo recorte
 * (total de unidades ÷ total de caixas). Devolve null se não houver nenhum
 * produto com fator no recorte (não há média pra usar). */
export function unidadesPorCaixaMedia(unComFator: number, cxComFator: number): number | null {
  return cxComFator > 0 ? unComFator / cxComFator : null;
}
