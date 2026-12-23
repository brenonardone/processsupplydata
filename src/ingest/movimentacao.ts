import type { Base } from "../dados/tabelas";
import { listSheetNames, loadRowsByAnchor, loadRowsBySheet, resolveSheetName, stdCode, toDateOnlySqlString, toDateTimeSqlString, toNumber, toStringOrNull, type Row, ehMaterialMeMp } from "./xlsxUtil";
import { appendRows } from "./dbInsert";

const MOVIMENTOS_COLUMNS = `(data_criacao, data_valor, produto, codigo_produto, quantidade, locacao, usuario, tipo_movimentacao, filial)`;

/** Filial do extrato ("PRINCIPAL", "ARM 40 ", "BLOQUEADO") -> PRINCIPAL / ARM40 /
 * BLOQUEADOS, o mesmo vocabulário das origens do estoque. Valor
 * desconhecido vira texto em maiúsculas sem espaços; vazio, null. */
export function normalizaFilial(v: unknown): string | null {
  const s = toStringOrNull(v);
  if (s === null) return null;
  const t = s.replace(/\s+/g, "").toUpperCase();
  if (t.startsWith("BLOQ")) return "BLOQUEADOS";
  return t === "" ? null : t;
}

/** Deriva o código normalizado do produto a partir de "Produto" (formato
 * "12345 - PRODUTO MODELO" -> "12345") -- mesma regra de
 * clean_movimentos no pipeline Python original. */
function codigoNormalizado(produto: string | null): string | null {
  if (!produto) return null;
  const codigo = produto.split(" - ")[0]?.trim().replace(/\s+/g, " ");
  return stdCode(codigo);
}

export function mapMovimentoRow(r: Row) {
  const produto = toStringOrNull(r["Produto"]);
  return [
    toDateTimeSqlString(r["Data criação"]),
    toDateOnlySqlString(r["Data criação"]),
    produto,
    codigoNormalizado(produto),
    toNumber(r["Quantidade"]),
    toStringOrNull(r["Locação"]),
    toStringOrNull(r["Usuário"]),
    toStringOrNull(r["Movimentação"]),
    normalizaFilial(r["Filial"]),
  ];
}

/** Movimentação é o único tipo cumulativo (cada envio soma ao histórico,
 * não substitui tudo como os demais) -- pra não duplicar quando o usuário
 * reenviar um extrato com período sobreposto ao que já subiu antes (ex.:
 * subiu 01/08–15/08 e depois sobe 01/08–30/08), apagamos primeiro qualquer
 * linha já existente dentro do período coberto por ESTE envio (min/max de
 * `data_valor` nas linhas recebidas) e só então inserimos -- o novo arquivo
 * vira a versão autoritativa daquele intervalo de datas -- por FILIAL: o
 * extrato do ARM40 só substitui o ARM40 (ver migration 023). */
export async function ingestMovimentacaoFromRows(conn: Base, rows: Row[]): Promise<number> {
  const mapped = rows.map(mapMovimentoRow).filter((r) => !ehMaterialMeMp(r[3]));
  const datasValor = mapped
    .map((r) => r[1])
    .filter((d): d is string => typeof d === "string");
  if (datasValor.length > 0) {
    const minData = datasValor.reduce((a, b) => (a < b ? a : b));
    const maxData = datasValor.reduce((a, b) => (a > b ? a : b));
    // Só as filiais que vieram no arquivo (PRINCIPAL não apaga ARM40 nem
    // Bloqueados); linhas antigas sem filial entram sempre. Arquivo sem
    // coluna Filial (nenhuma filial) mantém a regra antiga: período inteiro.
    const filiais = [...new Set(mapped.map((r) => r[8]).filter((f): f is string => typeof f === "string"))];
    if (filiais.length > 0) {
      conn.apagar("movimentos", (l) => l.data_valor !== null && l.data_valor >= minData && l.data_valor <= maxData && (l.filial === null || filiais.includes(l.filial)));
    } else {
      conn.apagar("movimentos", (l) => l.data_valor !== null && l.data_valor >= minData && l.data_valor <= maxData);
    }
  }
  return appendRows(conn, "movimentos", MOVIMENTOS_COLUMNS, mapped);
}

export async function ingestMovimentacao(conn: Base, buffer: Uint8Array): Promise<number> {
  // Extrato de uma filial só: aba "Movimentação de estoque" (formato antigo).
  // Arquivo combinado (abas PRINCIPAL / ARM40 / Bloqueados, uma por filial): junta
  // TODAS as abas que tiverem a coluna "Movimentação" -- antes só a primeira
  // (PRINCIPAL) era lida e ARM40/Bloqueados ficavam de fora sem aviso. A filial de
  // cada linha vem da coluna "Filial" (ver normalizaFilial).
  const names = await listSheetNames(buffer);
  const rows = resolveSheetName(names, "Movimentação de estoque")
    ? await loadRowsBySheet(buffer, "Movimentação de estoque", "Movimentação")
    : await loadRowsByAnchor(buffer, "Movimentação");
  return ingestMovimentacaoFromRows(conn, rows);
}
