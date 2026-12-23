import { pool } from "../db/pool.js";

/** Estimativa de paletes para quem NÃO informa palete (Recebimento
 * Terceiros). A planilha de Terceiros só traz produto, lote e quantidade --
 * então o nº de paletes vem do TAMANHO PADRÃO DO PALETE de cada produto,
 * aprendido no histórico que já temos:
 *  - o estoque de paletes (tabela `estoque`: cada linha é 1 palete) e
 *  - as entradas de estoque (movimentos STOCKENTRY: cada linha é 1 palete
 *    guardado), que acumulam o histórico de todos os envios.
 * Tamanho padrão = quantidade mais frequente por palete do produto. Só vale
 * quando o histórico é confiável (>= MIN_AMOSTRAS paletes e a quantidade
 * mais comum em >= MIN_SHARE deles); produto sem histórico confiável não
 * entra na estimativa (fica de fora, e a tela mostra a cobertura).
 * Conferido no Recebimento (paletes reais conhecidos) e nas NFs de Terceiros:
 * ~80% das linhas de Terceiros são múltiplos exatos do palete padrão. */
export const MIN_AMOSTRAS = 3;
export const MIN_SHARE = 0.6;
/** Trava de sanidade: uma carreta leva até ~28-33 paletes (o máximo real no
 * Recebimento é 28). Uma linha de produto que "dá" mais que isso indica
 * tamanho padrão errado (histórico pequeno, outra embalagem) -- melhor não
 * estimar do que estimar errado: a linha vira "sem histórico confiável". */
export const MAX_PALETES_POR_LINHA = 34;

export interface PaletePadrao {
  /** unidades de um palete cheio do produto */
  un: number;
  amostras: number;
  /** fração das amostras que têm exatamente `un` unidades */
  share: number;
}

const COD_SQL = "UPPER(REPLACE(%COL%, ' ', ''))";

export async function paletesPadraoPorProduto(): Promise<Map<string, PaletePadrao>> {
  const q = (tabela: string, col: string, extra: string) =>
    pool.query<any[]>(
      `SELECT ${COD_SQL.replace("%COL%", col)} AS codigo, quantidade, COUNT(*) AS n
       FROM ${tabela} WHERE quantidade > 0 AND ${col} IS NOT NULL ${extra}
       GROUP BY codigo, quantidade`
    );
  const [[estoque], [entradas]] = await Promise.all([
    q("estoque", "codigo_produto", ""),
    q("movimentos", "codigo_produto", "AND tipo_movimentacao = 'STOCKENTRY'"),
  ]);

  const porCodigo = new Map<string, Map<number, number>>();
  for (const r of [...estoque, ...entradas]) {
    if (!r.codigo) continue;
    const m = porCodigo.get(r.codigo) ?? new Map<number, number>();
    const un = Number(r.quantidade);
    m.set(un, (m.get(un) ?? 0) + Number(r.n));
    porCodigo.set(r.codigo, m);
  }

  const padrao = new Map<string, PaletePadrao>();
  for (const [codigo, m] of porCodigo) {
    let total = 0, melhor = 0, melhorN = 0;
    for (const [un, n] of m) {
      total += n;
      // empate: fica o palete maior (o cheio; os parciais são menores)
      if (n > melhorN || (n === melhorN && un > melhor)) { melhor = un; melhorN = n; }
    }
    const share = total ? melhorN / total : 0;
    if (total >= MIN_AMOSTRAS && share >= MIN_SHARE && melhor > 0) {
      padrao.set(codigo, { un: melhor, amostras: total, share });
    }
  }
  return padrao;
}

/** Paletes de uma quantidade: palete cheio + 1 parcial se sobrar (arredonda
 * pra cima), ou null se o produto não tem tamanho padrão confiável. */
export function paletesEstimados(qtd: number, padrao: PaletePadrao | undefined): number | null {
  if (!padrao || !(qtd > 0)) return null;
  const paletes = Math.ceil(qtd / padrao.un - 1e-9);
  return paletes > MAX_PALETES_POR_LINHA ? null : paletes;
}
