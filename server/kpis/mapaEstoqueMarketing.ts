import { pool } from "../db/pool.js";

export interface EnderecoResumo {
  endereco: string;
  quantidade: number;
  produtos_distintos: number;
}

/** Lista os endereços (prateleiras) que aparecem no Estoque de Marketing,
 * com o total em quantidade e produtos distintos -- diferente da
 * Armazenagem, aqui não existe uma planilha de "layout" com todas as
 * posições possíveis, então só dá pra listar o que está ocupado (sem
 * "livre"/"inoperante"). */
export const SEM_ENDERECO = "(sem endereço)";

export async function listarEnderecosMarketing(): Promise<EnderecoResumo[]> {
  const [rows] = await pool.query<any[]>(
    `SELECT COALESCE(endereco, '${SEM_ENDERECO}') AS endereco,
       SUM(quantidade) AS quantidade,
       COUNT(DISTINCT codigo) AS produtos_distintos
     FROM estoque_marketing
     GROUP BY COALESCE(endereco, '${SEM_ENDERECO}')
     ORDER BY endereco`
  );
  return rows.map((r) => ({
    endereco: r.endereco,
    quantidade: Number(r.quantidade ?? 0),
    produtos_distintos: Number(r.produtos_distintos ?? 0),
  }));
}

export interface ProdutoNoEndereco {
  codigo: string | null;
  descricao: string | null;
  categoria: string | null;
  marca: string | null;
  quantidade: number;
  data_entrada: string | null;
  aba: string | null;
  palete: string | null;
  caixa: string | null;
  observacao: string | null;
}

/** Produtos guardados num endereço específico, ordenados pelos de maior
 * quantidade -- drill-in ao clicar num endereço no mapa. */
export async function produtosDoEnderecoMarketing(endereco: string): Promise<ProdutoNoEndereco[]> {
  const [rows] = await pool.query<any[]>(
    `SELECT codigo, descricao, categoria, marca, quantidade, data_entrada, aba, palete, caixa, observacao
     FROM estoque_marketing
     WHERE ${endereco === SEM_ENDERECO ? "endereco IS NULL" : "endereco = ?"}
     ORDER BY quantidade DESC`,
    endereco === SEM_ENDERECO ? [] : [endereco]
  );
  return rows.map((r) => ({
    codigo: r.codigo,
    descricao: r.descricao,
    categoria: r.categoria,
    marca: r.marca,
    quantidade: Number(r.quantidade ?? 0),
    data_entrada: r.data_entrada,
    aba: r.aba ?? null,
    palete: r.palete ?? null,
    caixa: r.caixa ?? null,
    observacao: r.observacao ?? null,
  }));
}
