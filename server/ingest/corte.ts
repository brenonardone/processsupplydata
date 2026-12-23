import type { PoolConnection } from "mysql2/promise";
import type { UploadKind } from "./registry.js";

/** Tabelas "de movimento" (têm uma data de negócio) e a coluna usada no
 * corte. Snapshots (estoque, capacidade, estoque de marketing, ARM40
 * unidades) ficam de fora: são a foto de agora, não histórico. Linhas sem
 * data (NULL) nunca são removidas. */
export const TABELAS_COM_DATA: { table: string; col: string; kinds: UploadKind[] }[] = [
  { table: "pedidos", col: "ped_emissao", kinds: ["expedicao_pedidos"] },
  { table: "itens_separacao", col: "data_geracao", kinds: ["expedicao_itens"] },
  { table: "movimentos", col: "data_valor", kinds: ["movimentacao"] },
  { table: "carretas", col: "data", kinds: ["recebimento"] },
  { table: "recebimento_resumo", col: "data", kinds: ["recebimento_resumo"] },
  { table: "devolucoes", col: "data_conferencia", kinds: ["devolucao"] },
  { table: "avarias", col: "data", kinds: ["avarias"] },
  { table: "recebimento_terceiros", col: "data_recebimento", kinds: ["recebimento_terceiros"] },
  { table: "inventario_ciclico", col: "data", kinds: ["inventario_ciclico"] },
  { table: "condicoes_ambientais", col: "data", kinds: ["condicoes_ambientais"] },
];

export async function lerDataInicio(conn: PoolConnection): Promise<string | null> {
  const [rows] = await conn.query<any[]>("SELECT valor FROM configuracoes WHERE chave = 'data_inicio_historico'");
  const v = String(rows[0]?.valor ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

/** Remove registros datados antes da data de corte. `kind` limita às tabelas
 * daquele tipo de upload (usado depois de cada envio); sem `kind`, todas
 * (botão "Aplicar agora" nas Configurações). Devolve quantas linhas saíram,
 * por tabela. No recebimento, itens e ranking de produtos seguem as NFs que
 * restaram em `carretas`. */
export async function aplicarCorte(conn: PoolConnection, kind?: UploadKind): Promise<Record<string, number>> {
  const inicio = await lerDataInicio(conn);
  const removidas: Record<string, number> = {};
  if (!inicio) return removidas;
  for (const t of TABELAS_COM_DATA) {
    if (kind && !t.kinds.includes(kind)) continue;
    const [r] = await conn.query<any>(`DELETE FROM ${t.table} WHERE ${t.col} IS NOT NULL AND ${t.col} < ?`, [inicio]);
    if (r.affectedRows) removidas[t.table] = r.affectedRows;
    if (t.table === "carretas") {
      for (const dep of ["recebimento_itens", "recebimento_produtos"]) {
        const [d] = await conn.query<any>(`DELETE FROM ${dep} WHERE nf NOT IN (SELECT nf FROM carretas)`);
        if (d.affectedRows) removidas[dep] = d.affectedRows;
      }
    }
  }
  return removidas;
}
