import type { Base } from "../dados/tabelas";
import { loadRowsByAnchor, stdCode, toNumber, toStringOrNull, type Row } from "./xlsxUtil";
import { replaceAll } from "./dbInsert";

/** Cadastros opcionais, com modelo em telas/lib/manualEntryColumns.ts:
 * ficha de paletização (Tesseract 3D) e medidas do material de marketing. */

const FICHA_COLUMNS = "(codigo, un_caixa, lastro, camadas, picking)";
export async function ingestFichasPaleteFromRows(conn: Base, rows: Row[]): Promise<number> {
  const pos = (v: unknown) => { const n = toNumber(v); return n !== null && n > 0 ? Math.round(n) : null; };
  return replaceAll(conn, "fichas_palete", FICHA_COLUMNS, rows.filter((r) => stdCode(r["Código"]) !== null).map((r) => [
    stdCode(r["Código"]), pos(r["Un/caixa"]), pos(r["Lastro"]), pos(r["Camadas"]), toStringOrNull(r["Picking"])?.toUpperCase().replace(/\s+/g, "") ?? null,
  ]));
}
export const ingestFichasPalete = async (conn: Base, b: Uint8Array) => ingestFichasPaleteFromRows(conn, await loadRowsByAnchor(b, "Lastro"));

const MEDIDAS_COLUMNS = "(codigo, peso_g, altura_cm, largura_cm, comprimento_cm)";
export async function ingestMktMedidasFromRows(conn: Base, rows: Row[]): Promise<number> {
  return replaceAll(conn, "mkt_medidas", MEDIDAS_COLUMNS, rows.filter((r) => stdCode(r["Código"]) !== null).map((r) => [
    stdCode(r["Código"]), toNumber(r["Peso (g)"]), toNumber(r["Altura (cm)"]), toNumber(r["Largura (cm)"]), toNumber(r["Comprimento (cm)"]),
  ]));
}
export const ingestMktMedidas = async (conn: Base, b: Uint8Array) => ingestMktMedidasFromRows(conn, await loadRowsByAnchor(b, "Altura (cm)"));
