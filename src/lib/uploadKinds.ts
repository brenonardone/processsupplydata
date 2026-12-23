/** Espelha server/ingest/registry.ts (UploadKind) -- mantido em sincronia à
 * mão já que frontend e backend não compartilham módulos TS diretamente. */
export type UploadKind =
  | "expedicao_pedidos"
  | "expedicao_itens"
  | "armazenagem_capacidade"
  | "armazenagem_estoque"
  | "movimentacao"
  | "recebimento"
  | "recebimento_resumo"
  | "devolucao"
  | "avarias"
  | "estoque_marketing"
  | "mkt_enderecos"
  | "mkt_estoque_atual"
  | "mkt_movimentos"
  | "arm40_unidades"
  | "recebimento_terceiros"
  | "inventario_ciclico"
  | "condicoes_ambientais";
