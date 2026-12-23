import { pool } from "../db/pool.js";
import { padronizarNome, rotulosNomes } from "../nomes.js";

/**
 * Mapa nome cru -> rótulo (primeiro nome, desempatado) de todos os
 * operadores/conferentes que aparecem no painel e no Ritmo Operacional
 * (DATA.nomes / bundle.nomes) -- ver server/nomes.ts. Desempata dentro de
 * cada universo que aparece junto na tela: operadores do WMS, conferentes da
 * separação e conferentes de recebimento/devolução/inventário.
 */
export async function mapaNomesOperadores(): Promise<Record<string, string>> {
  // as chaves do mapa são os nomes já padronizados -- iguais aos dos cubos (cube.ts)
  const distintos = async (sql: string) => (await pool.query<any[]>(sql))[0].map((r) => padronizarNome(r.v));
  const [mov, sep, ...outros] = await Promise.all([
    distintos("SELECT DISTINCT usuario AS v FROM movimentos WHERE usuario IS NOT NULL AND usuario <> ''"),
    distintos("SELECT DISTINCT conferente AS v FROM itens_separacao WHERE conferente IS NOT NULL AND conferente <> ''"),
    distintos("SELECT DISTINCT conferente AS v FROM recebimento_terceiros WHERE conferente IS NOT NULL AND conferente <> ''"),
    distintos("SELECT DISTINCT conferente AS v FROM devolucoes WHERE conferente IS NOT NULL AND conferente <> ''"),
    distintos("SELECT DISTINCT conferente AS v FROM inventario_ciclico WHERE conferente IS NOT NULL AND conferente <> ''"),
  ]);
  return { ...rotulosNomes(outros.flat()), ...rotulosNomes(sep), ...rotulosNomes(mov) };
}
