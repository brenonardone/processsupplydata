import { pool } from "../db/pool.js";
import { padronizarNome } from "../nomes.js";
import { dailySeries, dateFilterSql, mean, median, type DateRange } from "./util.js";

const JANELA_MAX_MINUTOS = 120;

/** Proxy de cadência operacional: mediana dos intervalos entre movimentações
 * consecutivas do mesmo usuário no mesmo dia (descarta janelas > 2h, que
 * provavelmente são pausas/trocas de turno e não cadência de trabalho). */
function calcularCadencia(mov: any[]): { mediana: number | null; media: number | null; n_amostras: number } {
  const porUsuarioDia = new Map<string, number[]>();
  for (const m of mov) {
    if (!m.usuario || !m.data_criacao) continue;
    const ts = new Date(m.data_criacao).getTime();
    if (Number.isNaN(ts)) continue;
    const dia = new Date(m.data_criacao).toISOString().slice(0, 10);
    const key = `${m.usuario}__${dia}`;
    const arr = porUsuarioDia.get(key);
    if (arr) arr.push(ts);
    else porUsuarioDia.set(key, [ts]);
  }
  const deltasMinutos: number[] = [];
  for (const timestamps of porUsuarioDia.values()) {
    timestamps.sort((a, b) => a - b);
    for (let i = 1; i < timestamps.length; i++) {
      const deltaMin = (timestamps[i] - timestamps[i - 1]) / 60000;
      if (deltaMin > 0 && deltaMin <= JANELA_MAX_MINUTOS) deltasMinutos.push(deltaMin);
    }
  }
  return { mediana: median(deltasMinutos), media: mean(deltasMinutos), n_amostras: deltasMinutos.length };
}

export async function kpiMovimentacao(range: DateRange) {
  const { clause, params } = dateFilterSql("data_valor", range);
  const [mov] = await pool.query<any[]>(
    `SELECT data_criacao, data_valor, produto, codigo_produto, quantidade, usuario, tipo_movimentacao, locacao
     FROM movimentos ${clause}`,
    params
  );
  for (const m of mov) m.usuario = padronizarNome(m.usuario); // mesma pessoa com outra caixa = um operador só (server/nomes.ts)

  const porTipo: Record<string, number> = {};
  for (const m of mov) porTipo[m.tipo_movimentacao ?? "?"] = (porTipo[m.tipo_movimentacao ?? "?"] ?? 0) + 1;

  const porHora: Record<number, number> = {};
  for (const m of mov) {
    if (!m.data_criacao) continue;
    const h = new Date(m.data_criacao).getHours();
    porHora[h] = (porHora[h] ?? 0) + 1;
  }
  const horarioPico = Object.entries(porHora).sort((a, b) => b[1] - a[1])[0]?.[0];

  const porOperador = new Map<string, { movimentacoes: number; unidades: number }>();
  for (const m of mov) {
    if (!m.usuario) continue;
    const cur = porOperador.get(m.usuario) ?? { movimentacoes: 0, unidades: 0 };
    cur.movimentacoes += 1;
    cur.unidades += Math.abs(Number(m.quantidade ?? 0));
    porOperador.set(m.usuario, cur);
  }
  const mediaMov = mean([...porOperador.values()].map((v) => v.movimentacoes));
  const topOperadores = [...porOperador.entries()]
    .sort((a, b) => b[1].movimentacoes - a[1].movimentacoes)
    .slice(0, 15)
    .map(([operador, v]) => ({
      operador,
      movimentacoes: v.movimentacoes,
      unidades: v.unidades,
      acima_da_media: mediaMov !== null && v.movimentacoes > mediaMov,
    }));

  const porProduto = new Map<string, { descricao: string; registros: number; qtd: number }>();
  for (const m of mov) {
    if (!m.codigo_produto) continue;
    const cur = porProduto.get(m.codigo_produto) ?? { descricao: m.produto ?? "", registros: 0, qtd: 0 };
    cur.registros += 1;
    cur.qtd += Math.abs(Number(m.quantidade ?? 0));
    porProduto.set(m.codigo_produto, cur);
  }
  const produtosMaisMovimentados = [...porProduto.entries()]
    .sort((a, b) => b[1].registros - a[1].registros)
    .slice(0, 20)
    .map(([produto, v]) => ({ produto, ...v }));

  const porEndereco = new Map<string, number>();
  for (const m of mov) {
    if (!m.locacao) continue;
    porEndereco.set(m.locacao, (porEndereco.get(m.locacao) ?? 0) + 1);
  }
  const enderecosMaisMovimentados = [...porEndereco.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([endereco, registros]) => ({ endereco, registros }));

  const cadencia = calcularCadencia(mov);

  return {
    total_movimentacoes: mov.length,
    por_tipo: porTipo,
    movimentacoes_por_dia: dailySeries(mov.map((m) => m.data_valor)),
    movimentacoes_por_hora_do_dia: porHora,
    horario_pico: horarioPico !== undefined ? Number(horarioPico) : null,
    operadores_ativos: porOperador.size,
    media_movimentacoes_por_operador: mediaMov,
    top_operadores_por_volume: topOperadores,
    produtos_mais_movimentados: produtosMaisMovimentados,
    enderecos_mais_movimentados: enderecosMaisMovimentados,
    tempo_medio_por_movimentacao: {
      calculavel_diretamente: false,
      motivo:
        "A base registra apenas o instante de criação de cada movimento, sem hora de início/fim da tarefa. Não é possível medir a duração real de uma movimentação individual.",
      proxy_cadencia_minutos: {
        descricao:
          "Minutos entre movimentos consecutivos do mesmo operador no mesmo dia (janelas > 2h descartadas, provável pausa/troca de turno).",
        media: cadencia.media,
        mediana: cadencia.mediana,
        n_amostras: cadencia.n_amostras,
      },
    },
  };
}
