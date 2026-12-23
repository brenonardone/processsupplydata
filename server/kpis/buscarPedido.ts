import { pool } from "../db/pool.js";

export interface PedidoResumo {
  id: number;
  pedido: string;
  cliente: string | null;
  clienteNome: string | null;
  canal: "B2B" | "B2C";
  statusPedido: string | null;
  statusEntrega: string | null;
  pedEmissao: string | null;
}

export interface PedidoItem {
  produto: string | null;
  descProd: string | null;
  qtdLiberada: number | null;
  qtdApontada: number | null;
  conferente: string | null;
  dataGeracao: string | null;
  dtApontamet: string | null;
  dataLiberac: string | null;
  tempoSeparacaoHoras: number | null;
  agingHoras: number | null;
}

export interface PedidoDetalhe {
  id: number;
  pedido: string;
  cliente: string | null;
  clienteNome: string | null;
  canal: "B2B" | "B2C";
  statusPedido: string | null;
  statusEntrega: string | null;
  statusTransp: string | null;
  qtdPedido: number | null;
  qtdEntregue: number | null;
  volume: number | null;
  pedEmissao: string | null;
  dtLibPedido: string | null;
  nfEmissao: string | null;
  dtRomaneio: string | null;
  dataEntregaTransp: string | null;
  dataStatusTransp: string | null;
  agendaEntrega: string | null;
  risco: string | null;
  ufEntrega: string | null;
  cicloEmissaoRomaneioDias: number | null;
  cicloEmissaoEntregaDias: number | null;
  itens: PedidoItem[];
  agingMedioHoras: number | null;
  agingMaxHoras: number | null;
}

const LIMITE_BUSCA = 20;

/** Busca pedidos por número do pedido, código do cliente (coluna
 * `cliente`, ex.: "ABKFPO") ou nome do cliente (substring em qualquer um
 * dos três), pra alimentar o autocomplete da aba Pedidos -- traz só o
 * resumo pra lista de sugestões, não o processo completo (isso só carrega
 * quando o usuário escolhe um pedido específico). Mais recentes primeiro. */
export async function buscarPedidos(termoBusca: string): Promise<PedidoResumo[]> {
  const termo = `%${termoBusca.trim()}%`;
  const [rows] = await pool.query<any[]>(
    `SELECT id, pedido, cliente, cliente_nome, canal, status_pedido, status_entrega, ped_emissao
     FROM pedidos
     WHERE pedido LIKE ? OR cliente LIKE ? OR cliente_nome LIKE ?
     ORDER BY ped_emissao DESC, id DESC
     LIMIT ${LIMITE_BUSCA}`,
    [termo, termo, termo]
  );
  return rows.map((r) => ({
    id: r.id,
    pedido: r.pedido,
    cliente: r.cliente,
    clienteNome: r.cliente_nome,
    canal: r.canal,
    statusPedido: r.status_pedido,
    statusEntrega: r.status_entrega,
    pedEmissao: r.ped_emissao,
  }));
}

/** Processo completo de 1 pedido: cabeçalho (dados de expedição/transporte)
 * + os itens de separação ligados a ele (produto a produto, com quem
 * conferiu e o aging de cada item). Quando o mesmo número de pedido tem
 * mais de 1 linha em `pedidos` (reenvio de planilha com o mesmo pedido em
 * períodos diferentes), pega a mais recente por id -- não soma/mistura
 * cabeçalhos de pedidos diferentes. */
export async function buscarPedidoDetalhe(pedido: string): Promise<PedidoDetalhe | null> {
  const [pedidosRows] = await pool.query<any[]>(
    `SELECT * FROM pedidos WHERE pedido = ? ORDER BY id DESC LIMIT 1`,
    [pedido]
  );
  const p = pedidosRows[0];
  if (!p) return null;

  const [itensRows] = await pool.query<any[]>(
    `SELECT produto, desc_prod, qtd_liberada, qtd_apontada, conferente,
       data_geracao, dt_apontamet, data_liberac, tempo_separacao_horas, aging_horas
     FROM itens_separacao
     WHERE pedido = ?
     ORDER BY data_geracao ASC, id ASC`,
    [pedido]
  );

  const itens: PedidoItem[] = itensRows.map((r) => ({
    produto: r.produto,
    descProd: r.desc_prod,
    qtdLiberada: r.qtd_liberada !== null ? Number(r.qtd_liberada) : null,
    qtdApontada: r.qtd_apontada !== null ? Number(r.qtd_apontada) : null,
    conferente: r.conferente,
    dataGeracao: r.data_geracao,
    dtApontamet: r.dt_apontamet,
    dataLiberac: r.data_liberac,
    tempoSeparacaoHoras: r.tempo_separacao_horas !== null ? Number(r.tempo_separacao_horas) : null,
    agingHoras: r.aging_horas !== null ? Number(r.aging_horas) : null,
  }));

  const agingValidos = itens.map((i) => i.agingHoras).filter((v): v is number => v !== null);
  const agingMedioHoras = agingValidos.length
    ? agingValidos.reduce((a, b) => a + b, 0) / agingValidos.length
    : null;
  const agingMaxHoras = agingValidos.length ? Math.max(...agingValidos) : null;

  return {
    id: p.id,
    pedido: p.pedido,
    cliente: p.cliente,
    clienteNome: p.cliente_nome,
    canal: p.canal,
    statusPedido: p.status_pedido,
    statusEntrega: p.status_entrega,
    statusTransp: p.status_transp,
    qtdPedido: p.qtd_pedido !== null ? Number(p.qtd_pedido) : null,
    qtdEntregue: p.qtd_entregue !== null ? Number(p.qtd_entregue) : null,
    volume: p.volume !== null ? Number(p.volume) : null,
    pedEmissao: p.ped_emissao,
    dtLibPedido: p.dt_lib_pedido,
    nfEmissao: p.nf_emissao,
    dtRomaneio: p.dt_romaneio,
    dataEntregaTransp: p.data_entrega_transp,
    dataStatusTransp: p.data_status_transp,
    agendaEntrega: p.agenda_entrega,
    risco: p.risco,
    ufEntrega: p.uf_entrega,
    cicloEmissaoRomaneioDias: p.ciclo_emissao_romaneio_dias !== null ? Number(p.ciclo_emissao_romaneio_dias) : null,
    cicloEmissaoEntregaDias: p.ciclo_emissao_entrega_dias !== null ? Number(p.ciclo_emissao_entrega_dias) : null,
    itens,
    agingMedioHoras,
    agingMaxHoras,
  };
}
