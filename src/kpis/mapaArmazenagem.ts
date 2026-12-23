import { linhas } from "../dados/tabelas";
import { agrupar, conta, porTexto } from "./grupo";

export interface CorredorResumo {
  corredor: string;
  total: number;
  ocupadas: number;
  livres: number;
  inoperantes: number;
}

/** Lista os corredores com a contagem de posições por status, pra desenhar
 * os "quarteirões" clicáveis do mapa do galpão sem carregar a grade inteira. */
export async function listarCorredores(): Promise<CorredorResumo[]> {
  const rows = agrupar(linhas("capacidade").filter((c) => c.corredor !== null), (c) => ({ corredor: c.corredor as string }))
    .map(({ d, g }) => ({
      ...d,
      total: g.length,
      ocupadas: conta(g, (c) => c.ocupado && !c.inoperante),
      livres: conta(g, (c) => !c.ocupado && !c.inoperante),
      inoperantes: conta(g, (c) => c.inoperante),
    }))
    .sort(porTexto((r) => r.corredor));
  return rows.map((r) => ({
    corredor: r.corredor,
    total: Number(r.total ?? 0),
    ocupadas: Number(r.ocupadas ?? 0),
    livres: Number(r.livres ?? 0),
    inoperantes: Number(r.inoperantes ?? 0),
  }));
}

export interface PaleteNaPosicao {
  codigo_produto: string | null;
  descricao: string | null;
  quantidade: number;
  lote: string | null;
  numero_palete: string | null;
  posicao_baixa: string | null;
}

export interface PosicaoGrade {
  posicao: string;
  vaga: number | null;
  nivel: number | null;
  ocupado: boolean;
  inoperante: boolean;
  posicao_baixa: string | null;
  paletes: PaleteNaPosicao[];
}

/** Grade vaga x nível de um corredor, com os paletes armazenados em cada
 * posição ocupada -- junta capacidade x estoque por `estoque.alocado`
 * (mesmo formato de código de `capacidade.posicao`, ex. "A0102"), não por
 * `posicao_baixa` (formato diferente, usado em outro lugar). `posicao_baixa`
 * é devolvida à parte (rótulo curto pedido pelo usuário pra exibir na
 * própria célula, ex. "D01") -- pega a primeira não-nula entre os paletes
 * daquela posição, já que na prática é o mesmo endereço pra todos eles. */
export async function mapaDoCorredor(corredor: string, capacidade = linhas("capacidade"), estoque = linhas("estoque")): Promise<PosicaoGrade[]> {
  const capRows = capacidade.filter((c) => c.corredor === corredor).sort((a, b) => (a.vaga ?? -1) - (b.vaga ?? -1) || (a.nivel ?? -1) - (b.nivel ?? -1));
  if (capRows.length === 0) return [];
  const posicoes = new Set(capRows.map((r) => r.posicao));
  const estRows = estoque.filter((e) => posicoes.has(e.alocado));

  const paletesPorPosicao = new Map<string, PaleteNaPosicao[]>();
  for (const e of estRows) {
    if (!e.alocado) continue;
    const lista = paletesPorPosicao.get(e.alocado) ?? [];
    lista.push({
      codigo_produto: e.codigo_produto,
      descricao: e.descricao,
      quantidade: Number(e.quantidade ?? 0),
      lote: e.lote,
      numero_palete: e.numero_palete,
      posicao_baixa: e.posicao_baixa,
    });
    paletesPorPosicao.set(e.alocado, lista);
  }

  return capRows.map((r) => {
    const paletes = paletesPorPosicao.get(r.posicao) ?? [];
    return {
      posicao: r.posicao,
      vaga: r.vaga,
      nivel: r.nivel,
      ocupado: !!r.ocupado,
      inoperante: !!r.inoperante,
      posicao_baixa: paletes.find((p) => p.posicao_baixa)?.posicao_baixa ?? null,
      paletes,
    };
  });
}
