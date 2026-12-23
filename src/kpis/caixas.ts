import { linhas } from "../dados/tabelas";
import { semEspacos } from "./grupo";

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

export function fatorCaixa(): Map<string, number> {
  const m = new Map<string, number>();
  for (const i of linhas("itens_separacao")) {
    if (i.produto === null || !(i.qtd_embalag > 0)) continue;
    const k = semEspacos(i.produto);
    m.set(k, Math.max(m.get(k) ?? 0, i.qtd_embalag));
  }
  return m;
}

/** Produto sem fator não é descartado: suas unidades viram caixas pela
 * média de unidades por caixa dos produtos que TÊM fator no mesmo recorte
 * (total de unidades ÷ total de caixas). Devolve null se não houver nenhum
 * produto com fator no recorte (não há média pra usar). */
export function unidadesPorCaixaMedia(unComFator: number, cxComFator: number): number | null {
  return cxComFator > 0 ? unComFator / cxComFator : null;
}
