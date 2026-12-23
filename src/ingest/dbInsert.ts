import type { Base } from "../dados/tabelas";

/** Fotos/mestres: cada envio substitui o conjunto anterior. */
export async function replaceAll(b: Base, tabela: string, colunas: string, rows: unknown[][]): Promise<number> {
  b.apagar(tabela, () => true);
  return b.inserir(tabela, colunas, rows);
}

/** Substitui só a fatia de uma origem (ex.: estoque PRINCIPAL/ARM40/BLOQUEADOS). */
export async function replaceOrigem(b: Base, tabela: string, colunas: string, rows: unknown[][], origem: string): Promise<number> {
  b.apagar(tabela, (l) => l.origem === origem);
  return b.inserir(tabela, colunas, rows);
}

/** Só acrescenta ao histórico. */
export async function appendRows(b: Base, tabela: string, colunas: string, rows: unknown[][]): Promise<number> {
  return b.inserir(tabela, colunas, rows);
}

/** Cumulativo por documento: o que reaparece no envio (mesma chave) é
 * substituído, o novo entra e o resto do histórico fica. Com `coalesce`,
 * chave nula vale "" dos dois lados. */
export async function mergeByKey(
  b: Base, tabela: string, colunas: string, rows: unknown[][], keyCols: string[], keyIdx: number[], opts: { coalesce?: boolean } = {},
): Promise<number> {
  const chave = (partes: unknown[]) => {
    const p = partes.map((v) => v ?? (opts.coalesce ? "" : null));
    if (p.every((v) => v === null || v === "")) return null;
    if (p.some((v) => v === null)) return null;
    return p.map((v) => String(v).toLowerCase()).join("\u0001");
  };
  const novas = new Set(rows.map((r) => chave(keyIdx.map((i) => r[i]))).filter((k): k is string => k !== null));
  b.apagar(tabela, (l) => novas.has(chave(keyCols.map((c) => l[c])) ?? ""));
  return b.inserir(tabela, colunas, rows);
}

/** Cumulativo por dia (sem nº de documento): só os dias do envio saem. */
export async function mergeByDays(b: Base, tabela: string, colunas: string, rows: unknown[][], dateCol: string, dateIdx: number): Promise<number> {
  const dias = new Set(rows.map((r) => r[dateIdx] ?? null));
  b.apagar(tabela, (l) => dias.has(l[dateCol] ?? null));
  return b.inserir(tabela, colunas, rows);
}
