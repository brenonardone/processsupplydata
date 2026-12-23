import { linhas } from "../dados/tabelas";
import { agrupar, chave, distintos, porTexto, soma } from "./grupo";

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
  const rows = agrupar(linhas("estoque_marketing"), (r) => ({ endereco: (r.endereco ?? SEM_ENDERECO) as string }))
    .map(({ d, g }) => ({ ...d, quantidade: soma(g, "quantidade"), produtos_distintos: distintos(g, (r) => r.codigo) }))
    .sort(porTexto((r) => r.endereco));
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
  const rows = linhas("estoque_marketing")
    .filter((r) => chave(r.endereco ?? SEM_ENDERECO) === chave(endereco))
    .sort((a, b) => (b.quantidade ?? 0) - (a.quantidade ?? 0));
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
