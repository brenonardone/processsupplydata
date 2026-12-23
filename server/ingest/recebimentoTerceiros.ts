import type { PoolConnection } from "mysql2/promise";
import { loadRowsBySheet, stdCode, toDateOnlySqlString, toNumber, toStringOrNull, type Row, ehMaterialMeMp, normalizaLote } from "./xlsxUtil.js";
import { mergeByKey } from "./dbInsert.js";

const COLUMNS = `(nf, empresa, transportadora, veiculo, placa, motorista, data_recebimento,
  horario_chegada, horario_saida, codigo, descricao, lote, quantidade, validade, doca, conferente)`;

/** Horário vem como célula de hora pura do Excel (data-base 1899-12-30 +
 * hora) -- mesma regra de `horaSaidaToHHMM` em recebimento.ts. */
function horaToHHMM(v: unknown): string | null {
  if (v instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(v.getHours())}:${pad(v.getMinutes())}`;
  }
  const s = toStringOrNull(v);
  if (!s) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
}

export function mapRecebimentoTerceiroRow(r: Row) {
  return [
    toStringOrNull(r["NF"]),
    toStringOrNull(r["EMPRESA"]),
    toStringOrNull(r["TRANSPORTADORA"]),
    toStringOrNull(r["VEICULO"] ?? r["VEICULO "]),
    toStringOrNull(r["PLACA"]),
    toStringOrNull(r["MOTORISTA"]),
    toDateOnlySqlString(r["DATA DO RECEBIMENTO"]),
    horaToHHMM(r["HORÁRIO CHEGADA"]),
    horaToHHMM(r["HORÁRIO SAIDA"]),
    stdCode(r["CÓDIGO"]),
    toStringOrNull(r["DESCRIÇÃO"]),
    normalizaLote(r["LOTE"]),
    toNumber(r["QUANTIDADE"]),
    toDateOnlySqlString(r["VALIDADE"]),
    toStringOrNull(r["DOCA"]),
    toStringOrNull(r["CONFERENTE"]),
  ];
}

export async function ingestRecebimentoTerceirosFromRows(conn: PoolConnection, rows: Row[]): Promise<number> {
  const validas = rows.filter((r) => toStringOrNull(r["NF"]) !== null && !ehMaterialMeMp(r["CÓDIGO"]));
  // CUMULATIVO (migration 028): por NF + empresa.
  return mergeByKey(conn, "recebimento_terceiros", COLUMNS, validas.map(mapRecebimentoTerceiroRow), ["empresa", "nf"], [1, 0], { coalesce: true });
}

/** Aba "BASE" (título mesclado antes do cabeçalho de verdade, na linha 3) --
 * acha pela coluna "NF" em vez de nome/linha fixos, mesmo raciocínio dos
 * outros tipos. A aba "PRODUTOS" (catálogo de apoio da fórmula XLOOKUP da
 * coluna DESCRIÇÃO, geralmente dezenas de milhares de linhas) nunca é lida:
 * a fórmula já vem com o resultado em cache, e como ela não tem a coluna
 * "NF" essa aba é descartada barata pelo scan de âncora. */
export async function ingestRecebimentoTerceiros(conn: PoolConnection, buffer: Buffer): Promise<number> {
  const rows = await loadRowsBySheet(buffer, "BASE", "NF");
  return ingestRecebimentoTerceirosFromRows(conn, rows);
}
