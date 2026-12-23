import type { Base } from "../dados/tabelas";
import { ingestItensFromRows, ingestItensSeparacao, ingestPedidos, ingestPedidosFromRows } from "./expedicao";
import { ingestCapacidade, ingestCapacidadeFromRows, ingestEstoque, ingestEstoqueFromRows } from "./armazenagem";
import { ingestMovimentacao, ingestMovimentacaoFromRows } from "./movimentacao";
import {
  ingestRecebimento,
  ingestRecebimentoFromRows,
  ingestRecebimentoResumo,
  ingestRecebimentoResumoFromRows,
} from "./recebimento";
import { ingestAvarias, ingestAvariasFromRows, ingestDevolucao, ingestDevolucaoFromRows } from "./devolucaoAvarias";
import { ingestEstoqueMarketing, ingestEstoqueMarketingFromRows } from "./estoqueMarketing";
import { ingestMktEnderecos, ingestMktEnderecosFromRows, ingestMktEstoqueAtual, ingestMktEstoqueAtualFromRows, ingestMktMovimentos, ingestMktMovimentosFromRows } from "./marketingApp";
import { ingestFichasPalete, ingestFichasPaleteFromRows, ingestMktMedidas, ingestMktMedidasFromRows } from "./fichas";
import { ingestArm40Unidades, ingestArm40UnidadesFromRows } from "./arm40Unidades";
import { ingestRecebimentoTerceiros, ingestRecebimentoTerceirosFromRows } from "./recebimentoTerceiros";
import { ingestInventarioCiclo, ingestInventarioCicloFromRows } from "./inventarioCiclico";
import { ingestCondicoesAmbientais, ingestCondicoesAmbientaisFromRows } from "./condicoesAmbientais";
import { parseCsvRows, parseJsonRows, toStringOrNull, type Row } from "./xlsxUtil";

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
  | "mkt_medidas"
  | "fichas_palete"
  | "arm40_unidades"
  | "recebimento_terceiros"
  | "inventario_ciclico"
  | "condicoes_ambientais";

export const UPLOAD_KINDS: { kind: UploadKind; label: string; hint: string; replace: boolean }[] = [
  { kind: "expedicao_pedidos", label: "Expedição — Pedidos", hint: "expedicao.xlsx (BASE B2B/BASE B2C) ou o relatório combinado atual (Planilha1, com coluna ORIGEM PV) — cumulativo: pedido que reaparece é atualizado, novo entra, antigos ficam", replace: false },
  { kind: "expedicao_itens", label: "Expedição — Itens de separação", hint: "expedicao.xlsx (PROD B2B/PROD B2C) ou o extrato combinado de conferência (Planilha1) — envie os Pedidos antes para o canal ser identificado — cumulativo: OS que reaparece é atualizada, nova entra, antigas ficam", replace: false },
  { kind: "armazenagem_capacidade", label: "Armazenagem — Capacidade (layout)", hint: "armazenagem.xlsx, aba Capacidade", replace: true },
  { kind: "armazenagem_estoque", label: "Armazenagem — Estoque atual", hint: "Relatório de Posições Ocupadas (snapshot) — se o arquivo tiver abas separadas por área (PRINCIPAL/ARM40/Bloqueados), as 3 são lidas e alocadas automaticamente, sem apagar umas às outras", replace: true },
  { kind: "movimentacao", label: "Movimentação de estoque", hint: "Extrato de movimentação (PRINCIPAL/ARM40/BLOQUEADOS) — soma ao histórico, mas reenviar um período já existente substitui só aquele período (sem duplicar)", replace: false },
  { kind: "recebimento", label: "Recebimento — Itens por carreta", hint: "recebimento.xlsm — todas as abas com a coluna NFT (log item-a-item, 1 linha por produto/lote) — cumulativo por NF", replace: false },
  { kind: "recebimento_resumo", label: "Recebimento — Resumo por carreta (R$)", hint: "recebimento.xlsm, aba CONTROLE DE TRANSF - ENVIO (1 linha por NF/carreta, com valor total em R$ e qtd de paletes) — cumulativo por NF", replace: false },
  { kind: "devolucao", label: "Devolução", hint: "controle_devolucao.xlsx, aba DEVOLUÇÃO — cumulativo por documento (CD/ANO + NF/NFD)", replace: false },
  { kind: "avarias", label: "Avarias & Vencidos", hint: "avarias.xlsx, aba BASE — cumulativo: os dias do arquivo são substituídos, o resto fica", replace: false },
  { kind: "estoque_marketing", label: "Estoque — Material de Marketing", hint: "Controle_Estoque_Marketing.xlsx — todas as abas de estoque entram (Mk - Mkt e MR, achadas pelas colunas Código e Quantidade); no fim mostra quantas linhas vieram de cada aba", replace: true },
  { kind: "mkt_enderecos", label: "Marketing App — Endereços", hint: "enderecos_AAAAMMDD.xlsx — relatório do sistema com o saldo de cada produto por endereço (colunas Endereço, WMS, Código, Descrição, Quantidade) — foto atual: cada envio substitui o anterior", replace: true },
  { kind: "mkt_estoque_atual", label: "Marketing App — Estoque atual", hint: "estoque_atual_AAAAMMDD.xlsx — saldo por produto (Código, Descrição, Categoria, Saldo Atual, Status) — foto atual: cada envio substitui o anterior", replace: true },
  { kind: "mkt_movimentos", label: "Marketing App — Entradas e saídas", hint: "entradas_AAAAMMDD.xlsx e saidas_AAAAMMDD.xlsx (Data, Tipo, Código, Descrição, Quantidade, Documento, Endereço) — soma ao histórico; reenviar um período já enviado substitui só aquele período e tipo", replace: false },
  { kind: "mkt_medidas", label: "Marketing App — Medidas dos itens", hint: "opcional, para a Ficha técnica: colunas Código, Peso (g), Altura (cm), Largura (cm), Comprimento (cm) — cada envio substitui o anterior", replace: true },
  { kind: "fichas_palete", label: "Armazenagem — Ficha de paletização", hint: "opcional, para o palete do Tesseract 3D: colunas Código, Un/caixa, Lastro, Camadas, Picking — cada envio substitui o anterior", replace: true },
  { kind: "arm40_unidades", label: "Armazenagem — ARM40 unidades (caixas)", hint: "arm40_unid.xlsx, aba BASE (unidades avulsas por caixa: código, lote, validade, quantidade, data, caixa) — foto atual, substitui tudo", replace: true },
  { kind: "recebimento_terceiros", label: "Recebimento — Terceiros", hint: "recebimento_terceiros.xlsx, aba BASE (log item-a-item, 1 linha por produto/lote recebido de operador logístico terceiro) — cumulativo por NF + empresa", replace: false },
  { kind: "inventario_ciclico", label: "Inventário Cíclico por Rua", hint: "invent_rio_ciclico_rua.xlsx, aba BASE — soma ao histórico, mas reenviar um período já existente substitui só aquele período (sem duplicar)", replace: false },
  { kind: "condicoes_ambientais", label: "Condições Ambientais do Galpão", hint: "relatório de condições ambientais, abas A-ESTOQUE PA e B-ESTOQUE MP E ME — soma ao histórico, mas reenviar um período já existente substitui só aquele período de cada zona (sem duplicar)", replace: false },
];

/** Ingestão a partir de linhas já extraídas de um .csv ou .json -- essas
 * fontes são sempre "uma tabela só" (sem abas), então usamos direto o mesmo
 * caminho FromRows de cada tipo (o mesmo usado pelo preenchimento manual),
 * sem `scopeToChannel` (um arquivo de canal único não deve preservar dados
 * de outro canal, igual ao upload de planilha combinada). */
export async function runIngestionFromRows(kind: UploadKind, conn: Base, rows: Row[]): Promise<number> {
  switch (kind) {
    case "expedicao_pedidos":
      return ingestPedidosFromRows(conn, rows);
    case "expedicao_itens":
      return ingestItensFromRows(conn, rows);
    case "armazenagem_capacidade":
      return ingestCapacidadeFromRows(conn, rows);
    case "armazenagem_estoque":
      return ingestEstoqueFromRows(conn, rows, "PRINCIPAL");
    case "movimentacao":
      return ingestMovimentacaoFromRows(conn, rows);
    case "recebimento":
      // mesmo filtro que o upload de planilha aplica antes de agrupar por NF
      // (ver ingestRecebimento) -- descarta linhas de rodapé/subtotal sem
      // data ou nota fiscal.
      return ingestRecebimentoFromRows(conn, rows.filter((r) => toStringOrNull(r["DATA"]) && toStringOrNull(r["NFT"])));
    case "recebimento_resumo":
      return ingestRecebimentoResumoFromRows(conn, rows);
    case "devolucao":
      return ingestDevolucaoFromRows(conn, rows);
    case "avarias":
      return ingestAvariasFromRows(conn, rows);
    case "estoque_marketing":
      return ingestEstoqueMarketingFromRows(conn, rows);
    case "mkt_enderecos":
      return ingestMktEnderecosFromRows(conn, rows);
    case "mkt_estoque_atual":
      return ingestMktEstoqueAtualFromRows(conn, rows);
    case "mkt_movimentos":
      return ingestMktMovimentosFromRows(conn, rows);
    case "mkt_medidas":
      return ingestMktMedidasFromRows(conn, rows);
    case "fichas_palete":
      return ingestFichasPaleteFromRows(conn, rows);
    case "arm40_unidades":
      return ingestArm40UnidadesFromRows(conn, rows);
    case "recebimento_terceiros":
      return ingestRecebimentoTerceirosFromRows(conn, rows);
    case "inventario_ciclico":
      return ingestInventarioCicloFromRows(conn, rows);
    case "condicoes_ambientais":
      return ingestCondicoesAmbientaisFromRows(conn, rows);
    default:
      throw new Error(`Tipo de upload desconhecido: ${kind}`);
  }
}

const EXTENSOES_LINHA_UNICA = new Set(["csv", "json"]);

/** Linhas gravadas; alguns tipos devolvem também um detalhe para a tela de
 * upload (ex.: Estoque Marketing, quantas linhas vieram de cada aba). */
export type ResultadoIngestao = number | { linhas: number; detalhe?: string };

/** UTF-8 ou, se não for, a codificação do Excel no Windows. */
function decodificar(b: Uint8Array): string {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); }
}

export async function runIngestion(kind: UploadKind, conn: Base, buffer: Uint8Array, filename: string): Promise<ResultadoIngestao> {
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  if (EXTENSOES_LINHA_UNICA.has(ext)) {
    const text = decodificar(buffer);
    const rows = ext === "csv" ? parseCsvRows(text) : parseJsonRows(text);
    return runIngestionFromRows(kind, conn, rows);
  }
  switch (kind) {
    case "expedicao_pedidos":
      return ingestPedidos(conn, buffer);
    case "expedicao_itens":
      return ingestItensSeparacao(conn, buffer);
    case "armazenagem_capacidade":
      return ingestCapacidade(conn, buffer);
    case "armazenagem_estoque":
      return ingestEstoque(conn, buffer);
    case "movimentacao":
      return ingestMovimentacao(conn, buffer);
    case "recebimento":
      return ingestRecebimento(conn, buffer);
    case "recebimento_resumo":
      return ingestRecebimentoResumo(conn, buffer);
    case "devolucao":
      return ingestDevolucao(conn, buffer);
    case "avarias":
      return ingestAvarias(conn, buffer);
    case "estoque_marketing":
      return ingestEstoqueMarketing(conn, buffer);
    case "mkt_enderecos":
      return ingestMktEnderecos(conn, buffer);
    case "mkt_estoque_atual":
      return ingestMktEstoqueAtual(conn, buffer);
    case "mkt_movimentos":
      return ingestMktMovimentos(conn, buffer);
    case "mkt_medidas":
      return ingestMktMedidas(conn, buffer);
    case "fichas_palete":
      return ingestFichasPalete(conn, buffer);
    case "arm40_unidades":
      return ingestArm40Unidades(conn, buffer);
    case "recebimento_terceiros":
      return ingestRecebimentoTerceiros(conn, buffer);
    case "inventario_ciclico":
      return ingestInventarioCiclo(conn, buffer);
    case "condicoes_ambientais":
      return ingestCondicoesAmbientais(conn, buffer);
    default:
      throw new Error(`Tipo de upload desconhecido: ${kind}`);
  }
}

function canalDasLinhas(rows: Row[]): "B2B" | "B2C" | undefined {
  const v = rows[0]?.["CANAL"];
  return v === "B2B" || v === "B2C" ? v : undefined;
}

/** Mesma lógica de mapeamento/limpeza do upload de planilha, mas para linhas
 * já digitadas ou coladas na grade de preenchimento manual (mesmas chaves de
 * coluna que as planilhas originais usam). Para Expedição, o front-end
 * escolhe a área (B2B ou B2C) e aplica CANAL a todas as linhas do envio --
 * usamos isso para restringir a substituição a esse canal só (ver
 * `scopeToChannel` em ingestPedidosFromRows/ingestItensFromRows). */
export async function runManualIngestion(kind: UploadKind, conn: Base, rows: Row[]): Promise<number> {
  switch (kind) {
    case "expedicao_pedidos":
      return ingestPedidosFromRows(conn, rows, { scopeToChannel: canalDasLinhas(rows) });
    case "expedicao_itens":
      return ingestItensFromRows(conn, rows, { scopeToChannel: canalDasLinhas(rows) });
    case "armazenagem_capacidade":
      return ingestCapacidadeFromRows(conn, rows);
    case "armazenagem_estoque":
      return ingestEstoqueFromRows(conn, rows, "PRINCIPAL");
    case "movimentacao":
      return ingestMovimentacaoFromRows(conn, rows);
    case "recebimento":
      return ingestRecebimentoFromRows(conn, rows);
    case "recebimento_resumo":
      return ingestRecebimentoResumoFromRows(conn, rows);
    case "devolucao":
      return ingestDevolucaoFromRows(conn, rows);
    case "avarias":
      return ingestAvariasFromRows(conn, rows);
    case "estoque_marketing":
      return ingestEstoqueMarketingFromRows(conn, rows);
    case "mkt_enderecos":
      return ingestMktEnderecosFromRows(conn, rows);
    case "mkt_estoque_atual":
      return ingestMktEstoqueAtualFromRows(conn, rows);
    case "mkt_movimentos":
      return ingestMktMovimentosFromRows(conn, rows);
    case "arm40_unidades":
      return ingestArm40UnidadesFromRows(conn, rows);
    case "recebimento_terceiros":
      return ingestRecebimentoTerceirosFromRows(conn, rows);
    case "inventario_ciclico":
      return ingestInventarioCicloFromRows(conn, rows);
    case "condicoes_ambientais":
      return ingestCondicoesAmbientaisFromRows(conn, rows);
    default:
      throw new Error(`Tipo de upload desconhecido: ${kind}`);
  }
}

const CLEAR_TABLES: Record<UploadKind, string[]> = {
  expedicao_pedidos: ["pedidos"],
  expedicao_itens: ["itens_separacao"],
  armazenagem_capacidade: ["capacidade"],
  armazenagem_estoque: ["estoque"],
  movimentacao: ["movimentos"],
  recebimento: ["carretas", "recebimento_produtos", "recebimento_itens"],
  recebimento_resumo: ["recebimento_resumo"],
  devolucao: ["devolucoes"],
  avarias: ["avarias"],
  estoque_marketing: ["estoque_marketing"],
  mkt_enderecos: ["mkt_enderecos"],
  mkt_estoque_atual: ["mkt_estoque_atual"],
  mkt_movimentos: ["mkt_movimentos"],
  mkt_medidas: ["mkt_medidas"],
  fichas_palete: ["fichas_palete"],
  arm40_unidades: ["arm40_unidades"],
  recebimento_terceiros: ["recebimento_terceiros"],
  inventario_ciclico: ["inventario_ciclico"],
  condicoes_ambientais: ["condicoes_ambientais"],
};

/** Apaga os dados de um tipo. Para expedicao_pedidos/expedicao_itens, um
 * `channel` opcional restringe a limpeza a um canal só (usado pelo botão
 * "Limpar dados" do preenchimento manual, onde cada área B2B/B2C é
 * preenchida separadamente e limpar uma não deve apagar a outra). Limpar
 * armazenagem_estoque apaga as 3 origens (PRINCIPAL/ARM40/Bloqueados) de uma vez
 * -- é a mesma tabela, e o usuário vê como "um tipo só" de dado. */
export async function clearKind(
  kind: UploadKind,
  conn: Base,
  channel?: "B2B" | "B2C"
): Promise<void> {
  const scoped = channel && (kind === "expedicao_pedidos" || kind === "expedicao_itens");
  for (const t of CLEAR_TABLES[kind]) conn.apagar(t, (l) => !scoped || l.canal === channel);
}

/** Tabelas de um único "tipo" que dá pra listar linha-a-linha pra apagar
 * seletivamente. "recebimento"
 * fica de fora porque um envio dela grava em duas tabelas sem correspondência
 * 1:1 (carretas + ranking de produtos) -- não dá pra listar como "linhas". */
export const BROWSABLE_TABLE: Partial<Record<UploadKind, string>> = {
  expedicao_pedidos: "pedidos",
  expedicao_itens: "itens_separacao",
  armazenagem_capacidade: "capacidade",
  armazenagem_estoque: "estoque",
  movimentacao: "movimentos",
  recebimento_resumo: "recebimento_resumo",
  devolucao: "devolucoes",
  avarias: "avarias",
  estoque_marketing: "estoque_marketing",
  mkt_enderecos: "mkt_enderecos",
  mkt_estoque_atual: "mkt_estoque_atual",
  mkt_movimentos: "mkt_movimentos",
  mkt_medidas: "mkt_medidas",
  fichas_palete: "fichas_palete",
  arm40_unidades: "arm40_unidades",
  recebimento_terceiros: "recebimento_terceiros",
  inventario_ciclico: "inventario_ciclico",
  condicoes_ambientais: "condicoes_ambientais",
};

export interface ExportColumn {
  key: string;
  label: string;
  /** formata como data dd/mm/aaaa na planilha exportada. */
  date?: boolean;
}

export interface ExportConfig {
  table: string;
  /** coluna usada pelo filtro "de/até" -- kinds sem data (ex.: capacidade,
   * uma foto do layout atual) exportam sempre tudo, sem filtro de período. */
  dateColumn?: string;
  columns: ExportColumn[];
}

/** Define, por tipo, qual tabela exportar, qual coluna filtrar por
 * "de/até" (quando existir) e quais colunas entram na planilha -- mesmos
 * nomes de coluna gravados na base (ver *_COLUMNS em cada ingest/*.ts),
 * com rótulo em português pra ficar legível no Excel. */
export const EXPORT_CONFIG: Partial<Record<UploadKind, ExportConfig>> = {
  expedicao_pedidos: {
    table: "pedidos",
    dateColumn: "ped_emissao",
    columns: [
      { key: "pedido", label: "Pedido" },
      { key: "cliente", label: "Cliente" },
      { key: "cliente_nome", label: "Nome Cliente" },
      { key: "canal", label: "Canal" },
      { key: "status_pedido", label: "Status Pedido" },
      { key: "status_entrega", label: "Status Entrega" },
      { key: "status_transp", label: "Status Transporte" },
      { key: "qtd_pedido", label: "Qtd Pedido" },
      { key: "qtd_entregue", label: "Qtd Entregue" },
      { key: "volume", label: "Volume" },
      { key: "ped_emissao", label: "Emissão", date: true },
      { key: "dt_lib_pedido", label: "Data Liberação", date: true },
      { key: "nf_emissao", label: "NF Emissão", date: true },
      { key: "dt_romaneio", label: "Data Romaneio", date: true },
      { key: "data_entrega_transp", label: "Data Entrega", date: true },
      { key: "data_status_transp", label: "Data Status Transp.", date: true },
      { key: "agenda_entrega", label: "Agenda Entrega" },
      { key: "risco", label: "Risco" },
      { key: "uf_entrega", label: "UF Entrega" },
      { key: "ciclo_emissao_romaneio_dias", label: "Ciclo Emissão→Romaneio (dias)" },
      { key: "ciclo_emissao_entrega_dias", label: "Ciclo Emissão→Entrega (dias)" },
    ],
  },
  expedicao_itens: {
    table: "itens_separacao",
    dateColumn: "data_geracao",
    columns: [
      { key: "pedido", label: "Pedido" },
      { key: "produto", label: "Produto" },
      { key: "desc_prod", label: "Descrição" },
      { key: "canal", label: "Canal" },
      { key: "qtd_liberada", label: "Qtd Liberada" },
      { key: "qtd_apontada", label: "Qtd Apontada" },
      { key: "conferente", label: "Conferente" },
      { key: "status", label: "Status" },
      { key: "data_geracao", label: "Data Geração", date: true },
      { key: "dt_apontamet", label: "Data Apontamento", date: true },
      { key: "data_liberac", label: "Data Liberação", date: true },
      { key: "tempo_separacao_horas", label: "Tempo Separação (h)" },
      { key: "aging_horas", label: "Aging (h)" },
    ],
  },
  armazenagem_capacidade: {
    table: "capacidade",
    columns: [
      { key: "corredor", label: "Corredor" },
      { key: "posicao", label: "Código" },
      { key: "ocupado", label: "Ocupado" },
      { key: "inoperante", label: "Inoperante" },
    ],
  },
  armazenagem_estoque: {
    table: "estoque",
    dateColumn: "data_requisicao",
    columns: [
      { key: "codigo_produto", label: "Código" },
      { key: "descricao", label: "Descrição" },
      { key: "quantidade", label: "Quantidade" },
      { key: "posicao_baixa", label: "Posição" },
      { key: "alocado", label: "Alocado" },
      { key: "origem", label: "Origem" },
      { key: "deposito", label: "Depósito" },
      { key: "data_requisicao", label: "Data Requisição", date: true },
      { key: "data_validade", label: "Data Validade", date: true },
    ],
  },
  movimentacao: {
    table: "movimentos",
    dateColumn: "data_valor",
    columns: [
      { key: "data_criacao", label: "Data Criação", date: true },
      { key: "data_valor", label: "Data Valor", date: true },
      { key: "produto", label: "Produto" },
      { key: "codigo_produto", label: "Código" },
      { key: "quantidade", label: "Quantidade" },
      { key: "locacao", label: "Locação" },
      { key: "usuario", label: "Usuário" },
      { key: "tipo_movimentacao", label: "Movimentação" },
      { key: "filial", label: "Filial" },
    ],
  },
  recebimento: {
    table: "carretas",
    dateColumn: "data",
    columns: [
      { key: "nf", label: "NF" },
      { key: "data", label: "Data", date: true },
      { key: "turno", label: "Turno" },
      { key: "placa", label: "Placa" },
      { key: "motorista", label: "Motorista" },
      { key: "transportadora", label: "Transportadora" },
      { key: "hora_saida", label: "Hora Saída" },
      { key: "itens_linhas", label: "Itens/Linhas" },
      { key: "qtd_total", label: "Qtd Total" },
      { key: "paletes", label: "Paletes" },
      { key: "lacre", label: "Lacre" },
      { key: "responsavel", label: "Responsável" },
      { key: "conferente_receb", label: "Conferente Receb." },
    ],
  },
  recebimento_resumo: {
    table: "recebimento_resumo",
    dateColumn: "data",
    columns: [
      { key: "nf", label: "N° NF" },
      { key: "data", label: "Data", date: true },
      { key: "origem", label: "Origem" },
      { key: "destino", label: "Destino" },
      { key: "veiculo", label: "Veículo" },
      { key: "solicitante_carro_extra", label: "Solicitante Carro Extra" },
      { key: "turno", label: "Turno" },
      { key: "placa", label: "Placa" },
      { key: "motorista", label: "Motorista" },
      { key: "valor_nf", label: "Total R$ NF" },
      { key: "qtd_paletes", label: "Qtd Paletes" },
      { key: "lacre", label: "Lacre" },
      { key: "responsavel", label: "Responsável" },
    ],
  },
  devolucao: {
    table: "devolucoes",
    dateColumn: "data_conferencia",
    columns: [
      { key: "cd_ano", label: "CD/Ano" },
      { key: "nf_nfd", label: "NF/NFD" },
      { key: "codigo", label: "Código" },
      { key: "descricao", label: "Descrição" },
      { key: "lote", label: "Lote" },
      { key: "cliente", label: "Cliente" },
      { key: "data_conferencia", label: "Data Conferência", date: true },
      { key: "quantidade_nf", label: "Quantidade NF" },
      { key: "quantidade_recebida", label: "Quantidade Recebida" },
      { key: "condicao", label: "Condição" },
      { key: "destino_produto", label: "Destino Produto" },
      { key: "motivo", label: "Motivo" },
      { key: "ofensor", label: "Ofensor" },
      { key: "conferente", label: "Conferente" },
    ],
  },
  avarias: {
    table: "avarias",
    dateColumn: "data",
    columns: [
      { key: "codigo", label: "Código" },
      { key: "descricao", label: "Descrição" },
      { key: "data", label: "Data", date: true },
      { key: "validade", label: "Validade", date: true },
      { key: "quantidade", label: "Quantidade" },
      { key: "obs", label: "Motivo/Obs" },
    ],
  },
  mkt_enderecos: {
    table: "mkt_enderecos",
    columns: [
      { key: "endereco", label: "Endereço" },
      { key: "wms", label: "WMS" },
      { key: "codigo", label: "Código" },
      { key: "descricao", label: "Descrição" },
      { key: "quantidade", label: "Quantidade" },
    ],
  },
  mkt_medidas: {
    table: "mkt_medidas",
    columns: [
      { key: "codigo", label: "Código" },
      { key: "peso_g", label: "Peso (g)" },
      { key: "altura_cm", label: "Altura (cm)" },
      { key: "largura_cm", label: "Largura (cm)" },
      { key: "comprimento_cm", label: "Comprimento (cm)" },
    ],
  },
  fichas_palete: {
    table: "fichas_palete",
    columns: [
      { key: "codigo", label: "Código" },
      { key: "un_caixa", label: "Un/caixa" },
      { key: "lastro", label: "Lastro" },
      { key: "camadas", label: "Camadas" },
      { key: "picking", label: "Picking" },
    ],
  },
  mkt_estoque_atual: {
    table: "mkt_estoque_atual",
    columns: [
      { key: "codigo", label: "Código" },
      { key: "descricao", label: "Descrição" },
      { key: "categoria", label: "Categoria" },
      { key: "saldo", label: "Saldo Atual" },
      { key: "status", label: "Status" },
    ],
  },
  mkt_movimentos: {
    table: "mkt_movimentos",
    dateColumn: "data",
    columns: [
      { key: "data", label: "Data", date: true },
      { key: "tipo", label: "Tipo" },
      { key: "codigo", label: "Código" },
      { key: "descricao", label: "Descrição" },
      { key: "quantidade", label: "Quantidade" },
      { key: "documento", label: "Documento" },
      { key: "endereco", label: "Endereço" },
    ],
  },
  estoque_marketing: {
    table: "estoque_marketing",
    dateColumn: "data_entrada",
    columns: [
      { key: "data_entrada", label: "Data Entrada", date: true },
      { key: "codigo", label: "Código" },
      { key: "descricao", label: "Descrição" },
      { key: "categoria", label: "Categoria" },
      { key: "marca", label: "Marca" },
      { key: "quantidade", label: "Quantidade" },
      { key: "endereco", label: "Endereço Prat." },
      { key: "nf", label: "NF" },
    ],
  },
  arm40_unidades: {
    table: "arm40_unidades",
    dateColumn: "data_entrada",
    columns: [
      { key: "caixa", label: "Caixa" },
      { key: "codigo", label: "Código" },
      { key: "descricao", label: "Descrição" },
      { key: "lote", label: "Lote" },
      { key: "validade", label: "Validade", date: true },
      { key: "quantidade", label: "Quantidade" },
      { key: "data_entrada", label: "Data", date: true },
      { key: "obs", label: "Obs" },
    ],
  },
  recebimento_terceiros: {
    table: "recebimento_terceiros",
    dateColumn: "data_recebimento",
    columns: [
      { key: "nf", label: "NF" },
      { key: "empresa", label: "Empresa" },
      { key: "transportadora", label: "Transportadora" },
      { key: "veiculo", label: "Veículo" },
      { key: "placa", label: "Placa" },
      { key: "motorista", label: "Motorista" },
      { key: "data_recebimento", label: "Data Recebimento", date: true },
      { key: "horario_chegada", label: "Horário Chegada" },
      { key: "horario_saida", label: "Horário Saída" },
      { key: "codigo", label: "Código" },
      { key: "descricao", label: "Descrição" },
      { key: "lote", label: "Lote" },
      { key: "quantidade", label: "Quantidade" },
      { key: "validade", label: "Validade", date: true },
      { key: "doca", label: "Doca" },
      { key: "conferente", label: "Conferente" },
    ],
  },
  inventario_ciclico: {
    table: "inventario_ciclico",
    dateColumn: "data",
    columns: [
      { key: "data", label: "Data", date: true },
      { key: "rua", label: "Rua" },
      { key: "total", label: "Total" },
      { key: "limpar", label: "Limpar" },
      { key: "dar_entrada", label: "Dar Entrada" },
      { key: "divergencia", label: "Divergência" },
      { key: "acuracidade", label: "Acuracidade" },
      { key: "conferente", label: "Conferente" },
      { key: "status", label: "Status" },
    ],
  },
  condicoes_ambientais: {
    table: "condicoes_ambientais",
    dateColumn: "data",
    columns: [
      { key: "zona", label: "Zona" },
      { key: "data", label: "Data", date: true },
      { key: "horario", label: "Horário" },
      { key: "temperatura", label: "Temperatura (°C)" },
      { key: "umidade", label: "Umidade Relativa" },
      { key: "rua", label: "Rua" },
      { key: "local", label: "Local" },
    ],
  },
};
