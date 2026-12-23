import { pool } from "../db/pool.js";
import { padronizarNome } from "../nomes.js";
import { dailySeries, dateFilterSql, type DateRange } from "./util.js";

export async function kpiInventarioCiclico(range: DateRange) {
  const { clause, params } = dateFilterSql("data", range);
  const [rows] = await pool.query<any[]>(
    `SELECT data, rua, total, limpar, dar_entrada, divergencia, acuracidade, conferente, status
     FROM inventario_ciclico ${clause}`,
    params
  );

  const totalAuditorias = rows.length;
  const totalItensContados = rows.reduce((acc, r) => acc + Number(r.total ?? 0), 0);
  const totalDivergencias = rows.reduce((acc, r) => acc + Number(r.divergencia ?? 0), 0);
  const ruasDistintas = new Set(rows.map((r) => r.rua)).size;
  // acuracidade média ponderada pelo total contado (não a média simples das
  // porcentagens já prontas -- rua com mais itens pesa mais, consistente
  // com como a acuracidade é lida na operação).
  const acuracidadeMedia = totalItensContados > 0 ? 1 - totalDivergencias / totalItensContados : null;

  const porRua = new Map<string, { auditorias: number; total: number; divergencia: number }>();
  for (const r of rows) {
    if (!r.rua) continue;
    const cur = porRua.get(r.rua) ?? { auditorias: 0, total: 0, divergencia: 0 };
    cur.auditorias += 1;
    cur.total += Number(r.total ?? 0);
    cur.divergencia += Number(r.divergencia ?? 0);
    porRua.set(r.rua, cur);
  }
  const acuracidadePorRua = [...porRua.entries()]
    .map(([rua, v]) => ({
      rua,
      auditorias: v.auditorias,
      total: v.total,
      divergencia: v.divergencia,
      acuracidade: v.total > 0 ? 1 - v.divergencia / v.total : null,
    }))
    .sort((a, b) => (a.rua < b.rua ? -1 : a.rua > b.rua ? 1 : 0));

  const piorAcuracidade = [...acuracidadePorRua]
    .filter((r) => r.acuracidade !== null)
    .sort((a, b) => (a.acuracidade ?? 0) - (b.acuracidade ?? 0))
    .slice(0, 10);

  return {
    total_auditorias: totalAuditorias,
    ruas_auditadas: ruasDistintas,
    total_itens_contados: totalItensContados,
    total_divergencias: totalDivergencias,
    acuracidade_media: acuracidadeMedia,
    acuracidade_por_rua: acuracidadePorRua,
    piores_acuracidades: piorAcuracidade,
    evolucao_diaria: dailySeries(rows.map((r) => r.data)),
    detalhe: rows
      .map((r) => ({
        data: r.data,
        rua: r.rua,
        total: Number(r.total ?? 0),
        limpar: Number(r.limpar ?? 0),
        dar_entrada: Number(r.dar_entrada ?? 0),
        divergencia: Number(r.divergencia ?? 0),
        acuracidade: r.acuracidade !== null ? Number(r.acuracidade) : null,
        conferente: padronizarNome(r.conferente),
        status: r.status,
      }))
      .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0)),
  };
}
