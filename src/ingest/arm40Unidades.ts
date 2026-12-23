import type { Base } from "../dados/tabelas";
import { ehMaterialMeMp, loadRowsBySheet, normalizaLote, stdCode, toDateOnlySqlString, toNumber, toStringOrNull, type Row } from "./xlsxUtil";
import { replaceAll } from "./dbInsert";

const COLUMNS = "(caixa, codigo, descricao, lote, validade, quantidade, data_entrada, obs)";

export function mapArm40UnidadeRow(r: Row) {
  return [
    stdCode(r["CAIXA"]),
    stdCode(r["CÓDIGO"]),
    toStringOrNull(r["DESCRIÇÃO"]),
    normalizaLote(r["LOTE"]),
    toDateOnlySqlString(r["VALIDADE"]),
    toNumber(r["QUANTIDADE"]),
    toDateOnlySqlString(r["DATA"]),
    toStringOrNull(r["OBS"]),
  ];
}

/** Foto atual das unidades avulsas do ARM40: cada envio substitui o
 * anterior por inteiro (mesma semântica do Estoque Marketing). Linhas sem
 * código são as linhas vazias pré-formatadas da planilha (só a fórmula de
 * DESCRIÇÃO preenchida) -- descartadas, assim como ME/MP. */
export async function ingestArm40UnidadesFromRows(conn: Base, rows: Row[]): Promise<number> {
  const validas = rows.filter((r) => toStringOrNull(r["CÓDIGO"]) !== null && !ehMaterialMeMp(r["CÓDIGO"]));
  return replaceAll(conn, "arm40_unidades", COLUMNS, validas.map(mapArm40UnidadeRow));
}

/** Aba "BASE" de arm40_unid.xlsx -- título "ARM40 un" nas primeiras linhas,
 * cabeçalho achado pela coluna CAIXA. A DESCRIÇÃO vem de fórmula
 * (INDEX/MATCH na aba Produtos): lemos o resultado em cache, sem precisar
 * ler o catálogo (dezenas de milhares de linhas). */
export async function ingestArm40Unidades(conn: Base, buffer: Uint8Array): Promise<number> {
  const rows = await loadRowsBySheet(buffer, "BASE", "CAIXA");
  return ingestArm40UnidadesFromRows(conn, rows);
}
