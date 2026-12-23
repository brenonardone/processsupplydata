import type { PoolConnection } from "mysql2/promise";
import { loadRowsByAnchor, stdCode, toDateOnlySqlString, toNumber, toStringOrNull, type Row } from "./xlsxUtil.js";
import { appendRows, replaceAll } from "./dbInsert.js";

/** Relatórios do sistema do Estoque de Marketing, enviados em 4 planilhas que
 * alimentam o app "Marketing App": Endereços (saldo por endereço), Estoque
 * atual (saldo por produto) e Entradas / Saídas (mesmo formato -- a coluna
 * Tipo diz qual é). */

const ENDERECOS_COLUMNS = "(endereco, wms, codigo, descricao, quantidade)";
export function mapMktEnderecoRow(r: Row) {
  return [
    toStringOrNull(r["Endereço"])?.toUpperCase().replace(/\s+/g, "") ?? null,
    toStringOrNull(r["WMS"]),
    stdCode(r["Código"]),
    toStringOrNull(r["Descrição"]),
    toNumber(r["Quantidade"]),
  ];
}

/** Foto atual do saldo por endereço: cada envio substitui o anterior. */
export async function ingestMktEnderecosFromRows(conn: PoolConnection, rows: Row[]): Promise<number> {
  const validas = rows.filter((r) => stdCode(r["Código"]) !== null && toNumber(r["Quantidade"]) !== null);
  return replaceAll(conn, "mkt_enderecos", ENDERECOS_COLUMNS, validas.map(mapMktEnderecoRow));
}
export async function ingestMktEnderecos(conn: PoolConnection, buffer: Buffer): Promise<number> {
  return ingestMktEnderecosFromRows(conn, await loadRowsByAnchor(buffer, "WMS"));
}

const ESTOQUE_COLUMNS = "(codigo, descricao, categoria, saldo, status)";
export function mapMktEstoqueRow(r: Row) {
  const d = toStringOrNull(r["Descrição"]), c = toStringOrNull(r["Categoria"]);
  return [stdCode(r["Código"]), d === "-" ? null : d, c === "-" ? null : c, toNumber(r["Saldo Atual"]), toStringOrNull(r["Status"])];
}

/** Foto atual do saldo por produto (inclui os zerados): cada envio substitui o anterior. */
export async function ingestMktEstoqueAtualFromRows(conn: PoolConnection, rows: Row[]): Promise<number> {
  const validas = rows.filter((r) => stdCode(r["Código"]) !== null);
  return replaceAll(conn, "mkt_estoque_atual", ESTOQUE_COLUMNS, validas.map(mapMktEstoqueRow));
}
export async function ingestMktEstoqueAtual(conn: PoolConnection, buffer: Buffer): Promise<number> {
  return ingestMktEstoqueAtualFromRows(conn, await loadRowsByAnchor(buffer, "Saldo Atual"));
}

const MOV_COLUMNS = "(data, tipo, codigo, descricao, quantidade, documento, endereco)";
const tipoMov = (v: unknown) => {
  const t = (toStringOrNull(v) ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return t.startsWith("entr") ? "Entrada" : t.startsWith("sai") ? "Saída" : null;
};
export function mapMktMovimentoRow(r: Row) {
  return [
    toDateOnlySqlString(r["Data"]),
    tipoMov(r["Tipo"]),
    stdCode(r["Código"]),
    toStringOrNull(r["Descrição"]),
    toNumber(r["Quantidade"]),
    toStringOrNull(r["Documento"]),
    toStringOrNull(r["Endereço"])?.toUpperCase().replace(/\s+/g, "") ?? null,
  ];
}

/** Entradas e saídas somam ao histórico. Reenviar um período já enviado
 * substitui só aquele período, e só do(s) tipo(s) que vieram no arquivo
 * (o arquivo de saídas não apaga entradas). */
export async function ingestMktMovimentosFromRows(conn: PoolConnection, rows: Row[]): Promise<number> {
  const mapped = rows.map(mapMktMovimentoRow).filter((r) => r[2] !== null && r[1] !== null && r[0] !== null);
  const datas = mapped.map((r) => r[0] as string);
  if (datas.length > 0) {
    const min = datas.reduce((a, b) => (a < b ? a : b)), max = datas.reduce((a, b) => (a > b ? a : b));
    const tipos = [...new Set(mapped.map((r) => r[1] as string))];
    await conn.query("DELETE FROM mkt_movimentos WHERE data BETWEEN ? AND ? AND tipo IN (?)", [min, max, tipos]);
  }
  return appendRows(conn, "mkt_movimentos", MOV_COLUMNS, mapped);
}
export async function ingestMktMovimentos(conn: PoolConnection, buffer: Buffer): Promise<number> {
  return ingestMktMovimentosFromRows(conn, await loadRowsByAnchor(buffer, "Documento"));
}
