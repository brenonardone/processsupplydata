import type { PoolConnection } from "mysql2/promise";
import { loadRowsBySheet, toDateOnlySqlString, toNumber, toStringOrNull, type Row } from "./xlsxUtil.js";
import { appendRows } from "./dbInsert.js";

const COLUMNS = "(data, rua, total, limpar, dar_entrada, divergencia, acuracidade, conferente, status)";

export function mapInventarioCicloRow(r: Row) {
  const rua = toStringOrNull(r["RUA"]);
  return [
    toDateOnlySqlString(r["DATA"]),
    rua ? rua.toUpperCase() : null,
    toNumber(r["TOTAL"]),
    toNumber(r["LIMPAR"]),
    toNumber(r["DAR ENTRADA"]),
    toNumber(r["DIVERGÊNCIA"]),
    toNumber(r["ACURACIDADE"]),
    toStringOrNull(r["CONFERENTE"]),
    toStringOrNull(r["STATUS"]),
  ];
}

/** Mesmo padrão cumulativo da Movimentação: cada envio soma ao histórico,
 * mas apaga primeiro as auditorias já gravadas dentro do período coberto
 * por ESTE envio (min/max de `data` nas linhas recebidas), pra não
 * duplicar se o usuário reenviar um arquivo com período sobreposto. */
export async function ingestInventarioCicloFromRows(conn: PoolConnection, rows: Row[]): Promise<number> {
  const mapped = rows.map(mapInventarioCicloRow).filter((r) => r[0] !== null && r[1] !== null);
  const datas = mapped.map((r) => r[0]).filter((d): d is string => typeof d === "string");
  if (datas.length > 0) {
    const minData = datas.reduce((a, b) => (a < b ? a : b));
    const maxData = datas.reduce((a, b) => (a > b ? a : b));
    await conn.query("DELETE FROM inventario_ciclico WHERE data BETWEEN ? AND ?", [minData, maxData]);
  }
  return appendRows(conn, "inventario_ciclico", COLUMNS, mapped);
}

export async function ingestInventarioCiclo(conn: PoolConnection, buffer: Buffer): Promise<number> {
  const rows = await loadRowsBySheet(buffer, "BASE", "RUA");
  return ingestInventarioCicloFromRows(conn, rows);
}
