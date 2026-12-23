/** Exporta para Excel os dados já tratados de um tipo de planilha. */
import ExcelJS from "exceljs";
import { linhas } from "../dados/tabelas";
import { EXPORT_CONFIG, type UploadKind } from "../ingest/registry";

const ISO = /^\d{4}-\d{2}-\d{2}/;

export async function exportarPlanilha(kind: UploadKind, de: string | null, ate: string | null) {
  const cfg = EXPORT_CONFIG[kind];
  if (!cfg) return null;
  const col = cfg.dateColumn, from = col && de && ISO.test(de) ? de : null, to = col && ate && ISO.test(ate) ? ate : null;
  const rows = linhas(cfg.table).filter((l) => (!from || (l[col!] !== null && l[col!].slice(0, 10) >= from)) && (!to || (l[col!] !== null && l[col!].slice(0, 10) <= to)));
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(cfg.table.slice(0, 31));
  ws.columns = cfg.columns.map((c) => ({
    header: c.label, key: c.key, width: Math.max(12, Math.min(32, c.label.length + 4)), style: c.date ? { numFmt: "dd/mm/yyyy" } : undefined,
  })) as ExcelJS.Column[];
  const datas = cfg.columns.filter((c) => c.date).map((c) => c.key);
  for (const r of rows) {
    for (const d of datas) if (typeof r[d] === "string" && ISO.test(r[d])) r[d] = new Date(`${r[d].replace(" ", "T")}${r[d].length > 10 ? "Z" : "T00:00:00Z"}`);
    ws.addRow(r);
  }
  ws.getRow(1).font = { bold: true };
  return { nome: `${kind}${from || to ? `_${from ?? "inicio"}_a_${to ?? "fim"}` : ""}.xlsx`, dados: new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer) };
}

/** Uma planilha com as abas prontas: nome, títulos das colunas e linhas. */
export async function montarPlanilha(abas: { nome: string; cols: string[]; rows: unknown[][] }[]) {
  const wb = new ExcelJS.Workbook();
  for (const a of abas) {
    const ws = wb.addWorksheet(a.nome.slice(0, 31));
    ws.addRows([a.cols, ...a.rows]);
    a.cols.forEach((c, i) => { ws.getColumn(i + 1).width = Math.min(60, Math.max(c.length, ...a.rows.slice(0, 300).map((r) => String(r[i] ?? "").length)) + 2); });
    ws.getRow(1).font = { bold: true };
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: a.cols.length } };
  }
  return new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer);
}
