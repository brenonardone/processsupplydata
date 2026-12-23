import { pool } from "../db/pool.js";

export interface ProdutoLocalizado {
  codigo: string | null;
  descricao: string | null;
  quantidade: number;
  lotes: number;
  localizacao: string | null;
  extra: string | null;
}

const LIMITE = 200;

/** Busca por código ou descrição (substring, sem diferenciar maiúsculas) no
 * Estoque de Marketing (tabela `estoque_marketing`, endereço de prateleira).
 * Agrupa por (código, endereço) e soma a quantidade -- um mesmo produto pode
 * ter mais de uma linha (lotes/entradas diferentes na mesma posição);
 * `lotes` guarda quantas linhas formam aquele total, sem perder a
 * informação de quantos lotes tem ali. */
export async function buscarProduto(termoBusca: string): Promise<ProdutoLocalizado[]> {
  const termo = `%${termoBusca.trim()}%`;

  const [mkt] = await pool.query<any[]>(
    `SELECT codigo, descricao, endereco, categoria, marca,
       SUM(quantidade) AS quantidade, COUNT(*) AS lotes
     FROM estoque_marketing
     WHERE codigo LIKE ? OR descricao LIKE ?
     GROUP BY codigo, descricao, endereco, categoria, marca
     ORDER BY codigo
     LIMIT ${LIMITE}`,
    [termo, termo]
  );

  return mkt.map((r) => ({
    codigo: r.codigo,
    descricao: r.descricao,
    quantidade: Number(r.quantidade ?? 0),
    lotes: Number(r.lotes ?? 0),
    localizacao: r.endereco ?? "(sem endereço)",
    extra: [r.categoria, r.marca].filter(Boolean).join(" · ") || null,
  }));
}

/** Onde a quantidade está: as 3 origens do relatório de Posições
 * Ocupadas (mesmo grid físico, áreas distintas -- migration 015), as
 * unidades avulsas em caixas do ARM40 (tabela arm40_unidades) e o Estoque
 * Marketing (prateleiras). */
export type AreaEstoque = "GLP" | "ARM40" | "BLOQUEADOS" | "ARM40 UNIDADES" | "MARKETING";
export const ORDEM_AREAS: AreaEstoque[] = ["GLP", "ARM40", "BLOQUEADOS", "ARM40 UNIDADES", "MARKETING"];

export interface EnderecoEstoque {
  area: AreaEstoque;
  /** Endereço: "Alocado" do palete (ex.: A0102), "Caixa N" nas unidades do
   * ARM40 ou o endereço de prateleira no Marketing. */
  endereco: string | null;
  lote: string | null;
  /** Posição de baixa (picking) -- só existe no estoque de paletes. */
  posicao_baixa: string | null;
  quantidade: number;
  /** Nº de linhas que formam a quantidade (paletes, no estoque de paletes). */
  paletes: number;
}

export interface ProdutoNoEstoque {
  codigo: string | null;
  descricao: string | null;
  /** Soma de TODAS as áreas. */
  quantidade: number;
  /** Paletes no estoque de paletes (GLP/ARM40/Bloqueados). */
  paletes: number;
  /** Subtotal por área, na ordem de ORDEM_AREAS (só as que têm saldo). */
  por_area: { area: AreaEstoque; quantidade: number }[];
  enderecos: EnderecoEstoque[];
}

const LIMITE_LINHAS = 3000;

function chaveCodigo(v: unknown): string {
  return String(v ?? "").replace(/\s+/g, "").toUpperCase();
}

/** Busca da aba Armazenagem: soma o produto em TODO o estoque e mostra
 * onde está cada parte -- paletes do relatório de Posições Ocupadas
 * (GLP, ARM40, Bloqueados), unidades avulsas em caixas do ARM40 e Estoque
 * Marketing. UMA linha por produto (código normalizado: sem espaços,
 * maiúsculo -- as bases gravam o código de jeitos diferentes), com o
 * total, o subtotal por área e a lista de endereços (área → lote em ordem
 * alfabética, FIFO → endereço). Acha por código ou descrição em todas as
 * bases e também pelo endereço: prefixo do Alocado / posição de baixa
 * (ex.: "A0102", "E45"), da prateleira do Marketing ou o nº da caixa do
 * ARM40 ("caixa 22" ou "cx 22") -- nesse caso traz TODOS os locais do
 * produto encontrado, não só o que casou. */
export async function buscarEstoque(termoBusca: string): Promise<ProdutoNoEstoque[]> {
  const t = termoBusca.trim();
  const termo = `%${t}%`;
  const prefixo = `${t}%`;
  const caixa = t.match(/^(?:caixa|cx)\s*(\S+)$/i)?.[1] ?? null;

  // 1) Códigos que casam com a busca, em qualquer base.
  const [achados] = await pool.query<any[]>(
    `SELECT codigo_produto AS codigo FROM estoque
       WHERE codigo_produto LIKE ? OR descricao LIKE ? OR alocado LIKE ? OR posicao_baixa LIKE ?
     UNION SELECT codigo FROM arm40_unidades
       WHERE codigo LIKE ? OR descricao LIKE ? OR (? IS NOT NULL AND caixa = ?)
     UNION SELECT codigo FROM estoque_marketing
       WHERE codigo LIKE ? OR descricao LIKE ? OR endereco LIKE ?
     LIMIT ${LIMITE}`,
    [termo, termo, prefixo, prefixo, termo, termo, caixa, caixa, termo, termo, prefixo]
  );
  const codigos = [...new Set(achados.map((r) => r.codigo).filter((c) => c !== null && c !== undefined))];
  if (!codigos.length) return [];

  // 2) Todos os locais desses códigos, nas 3 bases.
  const [paletes] = await pool.query<any[]>(
    `SELECT codigo_produto AS codigo, descricao, origem, alocado AS endereco, lote, posicao_baixa,
       SUM(quantidade) AS quantidade, COUNT(*) AS n
     FROM estoque WHERE codigo_produto IN (?)
     GROUP BY codigo_produto, descricao, origem, alocado, lote, posicao_baixa
     LIMIT ${LIMITE_LINHAS}`,
    [codigos]
  );
  const [unidades] = await pool.query<any[]>(
    `SELECT codigo, descricao, caixa, lote, SUM(quantidade) AS quantidade, COUNT(*) AS n
     FROM arm40_unidades WHERE codigo IN (?)
     GROUP BY codigo, descricao, caixa, lote
     LIMIT ${LIMITE_LINHAS}`,
    [codigos]
  );
  const [mkt] = await pool.query<any[]>(
    `SELECT codigo, descricao, endereco, SUM(quantidade) AS quantidade, COUNT(*) AS n
     FROM estoque_marketing WHERE codigo IN (?)
     GROUP BY codigo, descricao, endereco
     LIMIT ${LIMITE_LINHAS}`,
    [codigos]
  );

  const porCodigo = new Map<string, ProdutoNoEstoque>();
  function add(codigo: unknown, descricao: string | null, e: EnderecoEstoque) {
    const chave = chaveCodigo(codigo);
    let p = porCodigo.get(chave);
    if (!p) {
      p = { codigo: codigo === null || codigo === undefined ? null : String(codigo), descricao: null, quantidade: 0, paletes: 0, por_area: [], enderecos: [] };
      porCodigo.set(chave, p);
    }
    if (!p.descricao && descricao && descricao !== "PRODUTO NÃO CADASTRADO") p.descricao = descricao.trim();
    p.quantidade += e.quantidade;
    if (e.area === "GLP" || e.area === "ARM40" || e.area === "BLOQUEADOS") p.paletes += e.paletes;
    p.enderecos.push(e);
  }
  for (const r of paletes) {
    const area = (["ARM40", "BLOQUEADOS"].includes(r.origem) ? r.origem : "GLP") as AreaEstoque;
    add(r.codigo, r.descricao, { area, endereco: r.endereco, lote: r.lote, posicao_baixa: r.posicao_baixa, quantidade: Number(r.quantidade ?? 0), paletes: Number(r.n ?? 0) });
  }
  for (const r of unidades) {
    add(r.codigo, r.descricao, { area: "ARM40 UNIDADES", endereco: r.caixa === null ? null : `Caixa ${r.caixa}`, lote: r.lote, posicao_baixa: null, quantidade: Number(r.quantidade ?? 0), paletes: Number(r.n ?? 0) });
  }
  for (const r of mkt) {
    add(r.codigo, r.descricao, { area: "MARKETING", endereco: r.endereco, lote: null, posicao_baixa: null, quantidade: Number(r.quantidade ?? 0), paletes: Number(r.n ?? 0) });
  }

  const ordemArea = (a: AreaEstoque) => ORDEM_AREAS.indexOf(a);
  const texto = (v: string | null) => (v === null ? "\uffff" : v);
  for (const p of porCodigo.values()) {
    p.enderecos.sort((a, b) =>
      ordemArea(a.area) - ordemArea(b.area)
      || (texto(a.lote) < texto(b.lote) ? -1 : texto(a.lote) > texto(b.lote) ? 1 : 0)
      || texto(a.endereco).localeCompare(texto(b.endereco), "pt-BR", { numeric: true }));
    p.por_area = ORDEM_AREAS
      .map((area) => ({ area, quantidade: p.enderecos.filter((e) => e.area === area).reduce((s, e) => s + e.quantidade, 0) }))
      .filter((x) => p.enderecos.some((e) => e.area === x.area));
  }
  return [...porCodigo.values()]
    .sort((a, b) => texto(a.codigo).localeCompare(texto(b.codigo), "pt-BR", { numeric: true }))
    .slice(0, LIMITE);
}
