import { pool } from "../db/pool.js";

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
  const [rows] = await pool.query<any[]>(
    `SELECT corredor,
       COUNT(*) AS total,
       SUM(CASE WHEN ocupado = 1 AND inoperante = 0 THEN 1 ELSE 0 END) AS ocupadas,
       SUM(CASE WHEN ocupado = 0 AND inoperante = 0 THEN 1 ELSE 0 END) AS livres,
       SUM(CASE WHEN inoperante = 1 THEN 1 ELSE 0 END) AS inoperantes
     FROM capacidade
     WHERE corredor IS NOT NULL
     GROUP BY corredor
     ORDER BY corredor`
  );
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
export async function mapaDoCorredor(corredor: string): Promise<PosicaoGrade[]> {
  const [capRows] = await pool.query<any[]>(
    `SELECT posicao, vaga, nivel, ocupado, inoperante
     FROM capacidade
     WHERE corredor = ?
     ORDER BY vaga, nivel`,
    [corredor]
  );
  if (capRows.length === 0) return [];

  const [estRows] = await pool.query<any[]>(
    `SELECT alocado, codigo_produto, descricao, quantidade, lote, numero_palete, posicao_baixa
     FROM estoque
     WHERE alocado IN (?)`,
    [capRows.map((r) => r.posicao)]
  );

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
