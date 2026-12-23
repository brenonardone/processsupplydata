/**
 * Dados consumidos pela página original ritmo_operacional_julagost.html --
 * equivalentes a SLIM_DATA_JSON ({expedicao, conferentes}) e RUA_JSON
 * (volume colocado para rua por dia x canal, soma de VOLUME agrupada por
 * DT.ROMANEIO -- correção validada pela gerência: antes contava pedidos,
 * o correto é somar volume). Sempre período completo: a página filtra tudo
 * no cliente via inputs de data.
 */
import { pool } from "../db/pool.js";
import { cuboExpedicao, cuboConferentes } from "./cube.js";
import { mapaNomesOperadores } from "./nomesOperadores.js";

async function cuboExpedicaoRua() {
  const [rows] = await pool.query<any[]>(`
    SELECT DATE(dt_romaneio) AS dia, canal, SUM(volume) AS volume
    FROM pedidos
    WHERE dt_romaneio IS NOT NULL
    GROUP BY dia, canal
  `);
  return rows.map((r) => ({ dia: r.dia, canal: r.canal, volume: Number(r.volume ?? 0) }));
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
