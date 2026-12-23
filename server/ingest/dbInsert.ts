import type { PoolConnection } from "mysql2/promise";

const CHUNK = 500;

/** Apaga tudo da tabela e insere as linhas mapeadas, em lotes. Usado pelos
 * tipos de dado "snapshot/mestre" (cada envio -- por planilha ou pela grade
 * manual -- substitui o conjunto anterior). */
export async function replaceAll(
  conn: PoolConnection,
  table: string,
  columnsSql: string,
  rows: unknown[][]
): Promise<number> {
  await conn.query(`DELETE FROM ${table}`);
  return insertChunked(conn, table, columnsSql, rows);
}

/** Apaga só as linhas que casam com `whereSql`/`whereParams` e insere as
 * novas -- usado quando uma tabela guarda mais de uma "origem"/fonte de
 * dado (ex.: `estoque` com GLP/ARM40/BLOQUEADOS) e cada envio deve
 * substituir só a fatia daquela origem, sem apagar as outras. */
export async function replaceWhere(
  conn: PoolConnection,
  table: string,
  columnsSql: string,
  rows: unknown[][],
  whereSql: string,
  whereParams: unknown[]
): Promise<number> {
  await conn.query(`DELETE FROM ${table} WHERE ${whereSql}`, whereParams);
  return insertChunked(conn, table, columnsSql, rows);
}

/** Só insere, sem apagar o que já existe -- usado pelos tipos de dado
 * cumulativos (ex.: Movimentação), onde cada envio soma ao histórico. */
export async function appendRows(
  conn: PoolConnection,
  table: string,
  columnsSql: string,
  rows: unknown[][]
): Promise<number> {
  return insertChunked(conn, table, columnsSql, rows);
}

async function insertChunked(
  conn: PoolConnection,
  table: string,
  columnsSql: string,
  rows: unknown[][]
): Promise<number> {
  if (rows.length === 0) return 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    await conn.query(`INSERT INTO ${table} ${columnsSql} VALUES ?`, [chunk]);
  }
  return rows.length;
}

/** Chunk de chaves por DELETE (tuplas) -- ver mergeByKey. */
const KEY_CHUNK = 400;

/** Upsert cumulativo por "documento": apaga as linhas JÁ existentes cujas
 * chaves aparecem neste envio e insere todas as linhas do envio; o que não
 * está no envio fica intacto (histórico). `keyCols` são os nomes das colunas
 * da chave e `keyIdx` as posições delas em cada linha mapeada. Com
 * `coalesce`, chave NULL vira '' dos dois lados (tabelas pequenas). Linhas
 * sem chave (todas as partes vazias) só são inseridas. */
export async function mergeByKey(
  conn: PoolConnection,
  table: string,
  columnsSql: string,
  rows: unknown[][],
  keyCols: string[],
  keyIdx: number[],
  opts: { coalesce?: boolean } = {}
): Promise<number> {
  const seen = new Set<string>();
  const keys: unknown[][] = [];
  for (const r of rows) {
    const parts = keyIdx.map((i) => (r[i] === null || r[i] === undefined ? (opts.coalesce ? "" : null) : r[i]));
    if (parts.every((p) => p === null || p === "")) continue;
    if (!opts.coalesce && parts.some((p) => p === null)) continue;
    const sig = JSON.stringify(parts);
    if (seen.has(sig)) continue;
    seen.add(sig);
    keys.push(parts);
  }
  const colExpr = keyCols.map((c) => (opts.coalesce ? `COALESCE(${c}, '')` : c));
  const lhs = colExpr.length === 1 ? colExpr[0] : `(${colExpr.join(", ")})`;
  for (let i = 0; i < keys.length; i += KEY_CHUNK) {
    const chunk = keys.slice(i, i + KEY_CHUNK);
    await conn.query(`DELETE FROM ${table} WHERE ${lhs} IN (?)`, [colExpr.length === 1 ? chunk.map((k) => k[0]) : chunk]);
  }
  return insertChunked(conn, table, columnsSql, rows);
}

/** Upsert cumulativo por DIA (tabelas sem número de documento, como
 * avarias): apaga as linhas existentes dos dias presentes no envio -- só
 * desses dias, não da faixa min–max, para uma data errada (ex.: ano 2027)
 * não apagar o intervalo todo -- e insere as do envio. */
export async function mergeByDays(
  conn: PoolConnection,
  table: string,
  columnsSql: string,
  rows: unknown[][],
  dateCol: string,
  dateIdx: number
): Promise<number> {
  const dias = [...new Set(rows.map((r) => r[dateIdx]).filter((d): d is string => typeof d === "string" && d !== ""))];
  for (let i = 0; i < dias.length; i += KEY_CHUNK) {
    await conn.query(`DELETE FROM ${table} WHERE ${dateCol} IN (?)`, [dias.slice(i, i + KEY_CHUNK)]);
  }
  if (rows.some((r) => r[dateIdx] === null || r[dateIdx] === undefined)) {
    await conn.query(`DELETE FROM ${table} WHERE ${dateCol} IS NULL`);
  }
  return insertChunked(conn, table, columnsSql, rows);
}
