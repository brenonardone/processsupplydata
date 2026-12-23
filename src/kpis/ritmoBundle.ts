/**
 * Dados consumidos pela página original ritmo_operacional_julagost.html --
 * equivalentes a SLIM_DATA_JSON ({expedicao, conferentes}) e RUA_JSON
 * (volume colocado para rua por dia x canal, soma de VOLUME agrupada por
 * DT.ROMANEIO -- correção validada pela gerência: antes contava pedidos,
 * o correto é somar volume). Sempre período completo: a página filtra tudo
 * no cliente via inputs de data.
 */
import { linhas } from "../dados/tabelas";
import { agrupar, dia, soma } from "./grupo";
import { cuboExpedicao, cuboConferentes } from "./cube";
import { mapaNomesOperadores } from "./nomesOperadores";

async function cuboExpedicaoRua() {
  return agrupar(linhas("pedidos").filter((p) => p.dt_romaneio !== null), (p) => ({ dia: dia(p.dt_romaneio), canal: p.canal }))
    .map(({ d, g }) => ({ ...d, volume: soma(g, "volume") }));
}

export async function buildRitmoBundle() {
  const [expedicao, conferentes, rua, nomes] = await Promise.all([
    cuboExpedicao(),
    cuboConferentes(),
    cuboExpedicaoRua(),
    mapaNomesOperadores(), // conferentes/operadores pelo primeiro nome (server/nomes.ts)
  ]);
  return { expedicao, conferentes, rua, nomes };
}
