import { linhas } from "../dados/tabelas";
import { agrupar } from "./grupo";
import { padronizarNome, rotulosNomes } from "../nomes";

/**
 * Mapa nome cru -> rótulo (primeiro nome, desempatado) de todos os
 * operadores/conferentes que aparecem no painel e no Ritmo Operacional
 * (DATA.nomes / bundle.nomes) -- ver server/nomes.ts. Desempata dentro de
 * cada universo que aparece junto na tela: operadores do WMS, conferentes da
 * separação e conferentes de recebimento/devolução/inventário.
 */
export async function mapaNomesOperadores(): Promise<Record<string, string>> {
  // as chaves do mapa são os nomes já padronizados -- iguais aos dos cubos (cube.ts)
  const nomes = (tabela: string, coluna: string) =>
    agrupar(linhas(tabela).filter((r) => r[coluna] !== null && r[coluna] !== ""), (r) => ({ v: r[coluna] as string })).map(({ d }) => padronizarNome(d.v));
  const mov = nomes("movimentos", "usuario");
  const sep = nomes("itens_separacao", "conferente");
  const outros = [nomes("recebimento_terceiros", "conferente"), nomes("devolucoes", "conferente"), nomes("inventario_ciclico", "conferente")];
  return { ...rotulosNomes(outros.flat()), ...rotulosNomes(sep), ...rotulosNomes(mov) };
}
