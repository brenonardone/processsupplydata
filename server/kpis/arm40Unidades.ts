import { pool } from "../db/pool.js";

/** Aba "Arm40 unidades": a base é pequena (uma linha por caixa × produto ×
 * lote), então vai inteira no bundle e o cliente agrega/filtra (busca,
 * caixa selecionada, faixas de validade relativas à data de quem abre). */
export async function kpiArm40Unidades() {
  const [rows] = await pool.query<any[]>(
    `SELECT caixa, codigo, descricao, lote, validade, quantidade, data_entrada, obs
     FROM arm40_unidades
     ORDER BY CAST(caixa AS UNSIGNED), caixa, validade, codigo`
  );
  return {
    linhas: rows.map((r) => ({
      caixa: r.caixa,
      codigo: r.codigo,
      descricao: r.descricao,
      lote: r.lote,
      validade: r.validade,
      quantidade: Number(r.quantidade ?? 0),
      data_entrada: r.data_entrada,
      obs: r.obs,
    })),
  };
}
