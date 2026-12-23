import { pool } from "../db/pool.js";
import { dailySeries, dateFilterSql, type DateRange } from "./util.js";
import { FATOR_CAIXA_SQL, codigoNormalizado, unidadesPorCaixaMedia } from "./caixas.js";

export async function kpiRecebimento(range: DateRange) {
  const { clause, params } = dateFilterSql("data", range);
  const [carretas] = await pool.query<any[]>(
    `SELECT nf, data, turno, motorista, transportadora, hora_saida, qtd_total, paletes FROM carretas ${clause}`,
    params
  );
  const [produtos] = await pool.query<any[]>(
    "SELECT codigo, MAX(descricao) AS descricao, SUM(qtd_enviada) AS qtd_enviada FROM recebimento_produtos GROUP BY codigo ORDER BY SUM(qtd_enviada) DESC LIMIT 20"
  );
  const [[produtosTotalAgg]] = await pool.query<any[]>(
    "SELECT SUM(qtd_enviada) AS total FROM recebimento_produtos"
  );
  const qtdEnviadaTotal = Number(produtosTotalAgg?.total ?? 0);

  // Caixas por produto (período completo, igual ao resto do ranking) -- ver
  // kpis/caixas.ts. Produto sem fator: estimado pela média un/cx do período.
  const [caixasProd] = await pool.query<any[]>(
    `SELECT i.codigo, SUM(i.qtd_receb) AS un, MAX(f.fator) AS fator
     FROM recebimento_itens i
     LEFT JOIN (${FATOR_CAIXA_SQL}) f ON f.codigo = i.codigo
     GROUP BY i.codigo`
  );
  let unComFator = 0, cxComFator = 0;
  for (const r of caixasProd) {
    if (r.fator === null) continue;
    unComFator += Number(r.un ?? 0);
    cxComFator += Number(r.un ?? 0) / Number(r.fator);
  }
  const mediaUnPorCx = unidadesPorCaixaMedia(unComFator, cxComFator);
  const caixasPorCodigo = new Map<string, { caixas: number | null; estimado: boolean }>();
  for (const r of caixasProd) {
    const un = Number(r.un ?? 0);
    if (r.fator !== null) caixasPorCodigo.set(r.codigo, { caixas: un / Number(r.fator), estimado: false });
    else caixasPorCodigo.set(r.codigo, { caixas: mediaUnPorCx ? un / mediaUnPorCx : null, estimado: true });
  }

  const resumoFilter = dateFilterSql("data", range);
  const [resumoAgg] = await pool.query<any[]>(
    `SELECT COUNT(*) as total_nfs, SUM(valor_nf) as valor_total, SUM(qtd_paletes) as paletes_total
     FROM recebimento_resumo ${resumoFilter.clause}`,
    resumoFilter.params
  );

  const total = carretas.length;
  const qtdTotal = carretas.reduce((acc, c) => acc + Number(c.qtd_total ?? 0), 0);
  const paletesTotal = carretas.reduce((acc, c) => acc + Number(c.paletes ?? 0), 0);

  const porTurno: Record<string, number> = {};
  for (const c of carretas) if (c.turno) porTurno[c.turno] = (porTurno[c.turno] ?? 0) + 1;

  const porHora: Record<number, number> = {};
  for (const c of carretas) {
    if (!c.hora_saida) continue;
    const h = Number(String(c.hora_saida).split(":")[0]);
    if (Number.isFinite(h)) porHora[h] = (porHora[h] ?? 0) + 1;
  }

  const porMotorista = new Map<string, number>();
  const porTransportadora = new Map<string, number>();
  for (const c of carretas) {
    if (c.motorista) porMotorista.set(c.motorista, (porMotorista.get(c.motorista) ?? 0) + 1);
    if (c.transportadora) porTransportadora.set(c.transportadora, (porTransportadora.get(c.transportadora) ?? 0) + 1);
  }

  const topMotoristas = [...porMotorista.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([k, v]) => ({ motorista: k, carretas: v }));
  const topTransportadoras = [...porTransportadora.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([k, v]) => ({ transportadora: k, carretas: v }));

  const resumo = resumoAgg[0] ?? {};

  return {
    total_carretas: total,
    qtd_total_enviada: qtdTotal,
    paletes_total: paletesTotal,
    media_qtd_por_carreta: total ? qtdTotal / total : null,
    carretas_por_dia: dailySeries(carretas.map((c) => c.data)),
    carretas_por_turno: porTurno,
    carretas_por_hora_saida: porHora,
    top_motoristas: topMotoristas,
    top_transportadoras: topTransportadoras,
    top_produtos_transferidos: produtos.map((p) => ({
      codigo: p.codigo,
      descricao: p.descricao,
      qtd_enviada: Number(p.qtd_enviada),
      pct_do_total: qtdEnviadaTotal ? Number(p.qtd_enviada) / qtdEnviadaTotal : null,
      caixas: caixasPorCodigo.get(codigoNormalizado(p.codigo) ?? "") ?? { caixas: null, estimado: false },
    })),
    // Vem da aba "CONTROLE DE TRANSF - ENVIO" (resumo por carreta) --
    // fonte separada do log item-a-item acima, é a única com valor em R$.
    valor_total_recebido: {
      total_nfs: Number(resumo.total_nfs ?? 0),
      valor_total: resumo.valor_total !== null && resumo.valor_total !== undefined ? Number(resumo.valor_total) : null,
      paletes_total: Number(resumo.paletes_total ?? 0),
      media_valor_por_nf:
        resumo.total_nfs > 0 && resumo.valor_total !== null ? Number(resumo.valor_total) / Number(resumo.total_nfs) : null,
    },
  };
}
