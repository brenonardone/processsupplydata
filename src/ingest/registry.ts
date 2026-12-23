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
