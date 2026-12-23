import { pool } from "../db/pool.js";
import { mean } from "./util.js";
import { dateFilterSql, type DateRange } from "./util.js";

/** Rótulo de exibição por zona -- fixo porque só existem os dois pontos de
 * medição do relatório original (ver comentário em ingest/condicoesAmbientais.ts
 * sobre por que isso não é extraído do texto da planilha). */
export const ZONA_LABEL: Record<string, string> = {
  PA: "Estoque PA (docas 79–88)",
  MP_ME: "Estoque MP e ME (docas 53–65)",
};

export async function kpiCondicoesAmbientais(range: DateRange) {
  const { clause, params } = dateFilterSql("data", range);
  const [rows] = await pool.query<any[]>(
    `SELECT zona, data, horario, temperatura, umidade, rua, local
     FROM condicoes_ambientais ${clause}
     ORDER BY data DESC, horario DESC`,
    params
  );

  const totalLeituras = rows.length;
  const temperaturas = rows.map((r) => (r.temperatura !== null ? Number(r.temperatura) : null));
  const umidades = rows.map((r) => (r.umidade !== null ? Number(r.umidade) : null));

  const porZona = new Map<string, any[]>();
  for (const r of rows) {
    const arr = porZona.get(r.zona) ?? [];
    arr.push(r);
    porZona.set(r.zona, arr);
  }

  const resumoPorZona = [...porZona.entries()]
    .map(([zona, zRows]) => {
      const temps = zRows.map((r) => Number(r.temperatura)).filter((n) => Number.isFinite(n));
      const umids = zRows.map((r) => Number(r.umidade)).filter((n) => Number.isFinite(n));
      const ultima = zRows[0]; // já ordenado desc por data/horario
      return {
        zona,
        label: ZONA_LABEL[zona] ?? zona,
        leituras: zRows.length,
        temperatura_media: mean(temps),
        temperatura_min: temps.length ? Math.min(...temps) : null,
        temperatura_max: temps.length ? Math.max(...temps) : null,
        umidade_media: mean(umids),
        umidade_min: umids.length ? Math.min(...umids) : null,
        umidade_max: umids.length ? Math.max(...umids) : null,
        ultima_leitura: ultima ? { data: ultima.data, horario: ultima.horario, temperatura: Number(ultima.temperatura), umidade: Number(ultima.umidade) } : null,
      };
    })
    .sort((a, b) => a.zona.localeCompare(b.zona));

  return {
    total_leituras: totalLeituras,
    zonas_monitoradas: porZona.size,
    temperatura_media: mean(temperaturas),
    umidade_media: mean(umidades),
    resumo_por_zona: resumoPorZona,
    detalhe: rows.map((r) => ({
      zona: r.zona,
      zona_label: ZONA_LABEL[r.zona] ?? r.zona,
      data: r.data,
      horario: r.horario,
      temperatura: r.temperatura !== null ? Number(r.temperatura) : null,
      umidade: r.umidade !== null ? Number(r.umidade) : null,
      rua: r.rua,
      local: r.local,
    })),
  };
}
