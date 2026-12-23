import { linhas } from "../dados/tabelas";
import { agrupar, conta } from "./grupo";

const EXCECOES = ["AVERIGUAR FALHA NA ENTREGA", "NOT FOUND"];

export async function kpiQualidade() {
  const pedidos = linhas("pedidos"), itens = linhas("itens_separacao");
  const pedidosAgg = { total: pedidos.length, incompletos: conta(pedidos, (p) => p.qtd_pedido && p.qtd_entregue !== null && p.qtd_entregue / p.qtd_pedido < 0.999) };
  const itensAgg = { total: itens.length, divergencia: conta(itens, (i) => i.qtd_liberada !== null && i.qtd_apontada !== null && i.qtd_liberada - i.qtd_apontada > 0) };
  const excecoesRows = agrupar(pedidos.filter((p) => EXCECOES.includes(p.status_transp)), (p) => ({ status_transp: p.status_transp as string }))
    .map(({ d, g }) => ({ ...d, n: g.length }));

  const totalPedidos = Number(pedidosAgg?.total ?? 0);
  const incompletos = Number(pedidosAgg?.incompletos ?? 0);
  const totalItens = Number(itensAgg?.total ?? 0);
  const divergencia = Number(itensAgg?.divergencia ?? 0);
  const excecoesQtd = excecoesRows.reduce((acc, r) => acc + Number(r.n), 0);

  return {
    pedidos_incompletos: incompletos,
    pct_pedidos_incompletos: totalPedidos ? incompletos / totalPedidos : null,
    itens_com_divergencia_liberado_vs_apontado: divergencia,
    pct_itens_com_divergencia: totalItens ? divergencia / totalItens : null,
    excecoes_transporte_qtd: excecoesQtd,
    excecoes_transporte_categorias: Object.fromEntries(excecoesRows.map((r) => [r.status_transp, Number(r.n)])),
    cancelamentos: {
      calculavel: false,
      motivo:
        "Não existe status de 'cancelado' no campo STATUS.PEDIDO nem em STATUS.ENTREGA nas planilhas de origem. Sugerir ao time de sistemas a criação de um status explícito de cancelamento.",
    },
    retrabalho: {
      calculavel: false,
      motivo:
        "Não existe campo que identifique reprocessamento/reentrega de um pedido/item já conferido. Sugerir marcação de 'reconferência' na origem (WMS) para viabilizar esse indicador.",
    },
    taxa_erro_taxa_retrabalho: {
      calculavel: false,
      motivo: "Depende dos indicadores de retrabalho/cancelamento acima, que não existem na fonte de dados atual.",
    },
  };
}
