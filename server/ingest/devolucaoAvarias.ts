import type { PoolConnection } from "mysql2/promise";
import { loadRowsBySheet, stdCode, toDateOnlySqlString, toNumber, toStringOrNull, type Row, ehMaterialMeMp, normalizaLote } from "./xlsxUtil.js";
import { mergeByDays, mergeByKey } from "./dbInsert.js";

const DEVOLUCOES_COLUMNS = `(cd_ano, nf_nfd, codigo, descricao, lote, cliente, data_conferencia,
  quantidade_nf, quantidade_recebida, condicao, destino_produto, motivo, ofensor, conferente)`;
const AVARIAS_COLUMNS = "(codigo, descricao, data, validade, quantidade, obs)";

export function mapDevolucaoRow(r: Row) {
  return [
    toStringOrNull(r["CD/ANO"]),
    toStringOrNull(r["NF/NFD"]),
    stdCode(r["CÓDIGO"]),
    toStringOrNull(r["DESCRIÇÃO"]),
    normalizaLote(r["LOTE"]),
    toStringOrNull(r["CLIENTE"]),
    toDateOnlySqlString(r["DATA CONFERÊNCIA"]),
    toNumber(r["QUANTIDADE    NF"]),
    toNumber(r["QUANTIDADE RECEBIDA"]),
    toStringOrNull(r["CONDIÇÃO"])?.toUpperCase() ?? null,
    toStringOrNull(r["DESTINO DO PRODUTO"]),
    toStringOrNull(r["MOTIVO DA DEVOLUÇÃO"]),
    toStringOrNull(r["OFENSOR"]),
    toStringOrNull(r["CONFERENTE"]),
  ];
}

export async function ingestDevolucaoFromRows(conn: PoolConnection, rows: Row[]): Promise<number> {
  const validas = rows.filter((r) => toStringOrNull(r["CD/ANO"]) !== null && !ehMaterialMeMp(r["CÓDIGO"]));
  // CUMULATIVO (migration 028): a unidade é o documento de devolução
  // (CD/ANO + NF/NFD) -- reaparecendo, é substituído inteiro; novo entra; o resto fica.
  return mergeByKey(conn, "devolucoes", DEVOLUCOES_COLUMNS, validas.map(mapDevolucaoRow), ["cd_ano", "nf_nfd"], [0, 1], { coalesce: true });
}

export async function ingestDevolucao(conn: PoolConnection, buffer: Buffer): Promise<number> {
  // acha a aba pela coluna "CD/ANO" (não pelo nome nem por um número fixo
  // de linha de cabeçalho) -- sobrevive tanto a aba vir renomeada quanto ao
  // título mesclado acima mudar de tamanho entre exportações (já aconteceu:
  // cabeçalho pulou da linha 3 pra 4 e um número fixo quebrava silenciosamente).
  const rows = await loadRowsBySheet(buffer, "DEVOLUÇÃO", "CD/ANO");
  return ingestDevolucaoFromRows(conn, rows);
}

export function mapAvariaRow(r: Row) {
  return [
    stdCode(r["CÓDIGO"]),
    toStringOrNull(r["DESCRIÇÃO"]),
    toDateOnlySqlString(r["DATA"]),
    toDateOnlySqlString(r["VALIDADE"]),
    toNumber(r["QUANTIDADE"]),
    toStringOrNull(r["OBS"])?.toUpperCase() ?? null,
  ];
}

export async function ingestAvariasFromRows(conn: PoolConnection, rows: Row[]): Promise<number> {
  const validas = rows.filter((r) => toStringOrNull(r["CÓDIGO"]) !== null && !ehMaterialMeMp(r["CÓDIGO"]));
  // CUMULATIVO (migration 028): não há nº de documento -- os DIAS presentes
  // no envio são substituídos (só esses dias) e o resto do histórico fica.
  return mergeByDays(conn, "avarias", AVARIAS_COLUMNS, validas.map(mapAvariaRow), "data", 2);
}

export async function ingestAvarias(conn: PoolConnection, buffer: Buffer): Promise<number> {
  const rows = await loadRowsBySheet(buffer, "BASE", "CÓDIGO");
  return ingestAvariasFromRows(conn, rows);
}
