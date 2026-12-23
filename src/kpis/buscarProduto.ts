import { linhas } from "../dados/tabelas";
import { agrupar, porTexto, soma } from "./grupo";
import { comeca, contem } from "./texto";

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
  const t = termoBusca.trim();
  const mkt = agrupar(linhas("estoque_marketing").filter((r) => contem(r.codigo, t) || contem(r.descricao, t)),
    ({ codigo, descricao, endereco, categoria, marca }) => ({ codigo, descricao, endereco, categoria, marca }))
    .map(({ d, g }) => ({ ...d, quantidade: soma(g, "quantidade"), lotes: g.length }) as any)
    .sort(porTexto((r: any) => r.codigo)).slice(0, LIMITE);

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
export type AreaEstoque = "PRINCIPAL" | "ARM40" | "BLOQUEADOS" | "ARM40 UNIDADES" | "MARKETING";
export const ORDEM_AREAS: AreaEstoque[] = ["PRINCIPAL", "ARM40", "BLOQUEADOS", "ARM40 UNIDADES", "MARKETING"];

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
  /** Paletes no estoque de paletes (PRINCIPAL/ARM40/Bloqueados). */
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
 * (PRINCIPAL, ARM40, Bloqueados), unidades avulsas em caixas do ARM40 e Estoque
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
  const caixa = t.match(/^(?:caixa|cx)\s*(\S+)$/i)?.[1] ?? null;

  // 1) Códigos que casam com a busca, em qualquer base.
  const casa = [
    ...linhas("estoque").filter((r) => contem(r.codigo_produto, t) || contem(r.descricao, t) || comeca(r.alocado, t) || comeca(r.posicao_baixa, t)).map((r) => r.codigo_produto),
    ...linhas("arm40_unidades").filter((r) => contem(r.codigo, t) || contem(r.descricao, t) || (caixa !== null && String(r.caixa) === caixa)).map((r) => r.codigo),
    ...linhas("estoque_marketing").filter((r) => contem(r.codigo, t) || contem(r.descricao, t) || comeca(r.endereco, t)).map((r) => r.codigo),
  ];
  const codigos = new Set([...new Set(casa.filter((c) => c !== null && c !== undefined))].slice(0, LIMITE));
  if (!codigos.size) return [];

  // 2) Todos os locais desses códigos, nas 3 bases.
  const somar = (rows: any[], dims: (r: any) => Record<string, unknown>) =>
    agrupar(rows, dims).slice(0, LIMITE_LINHAS).map(({ d, g }) => ({ ...d, quantidade: soma(g, "quantidade"), n: g.length }) as any);
  const paletes = somar(linhas("estoque").filter((r) => codigos.has(r.codigo_produto)),
    (r) => ({ codigo: r.codigo_produto, descricao: r.descricao, origem: r.origem, endereco: r.alocado, lote: r.lote, posicao_baixa: r.posicao_baixa }));
  const unidades = somar(linhas("arm40_unidades").filter((r) => codigos.has(r.codigo)), (r) => ({ codigo: r.codigo, descricao: r.descricao, caixa: r.caixa, lote: r.lote }));
  const mkt = somar(linhas("estoque_marketing").filter((r) => codigos.has(r.codigo)), (r) => ({ codigo: r.codigo, descricao: r.descricao, endereco: r.endereco }));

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
    if (e.area === "PRINCIPAL" || e.area === "ARM40" || e.area === "BLOQUEADOS") p.paletes += e.paletes;
    p.enderecos.push(e);
  }
  for (const r of paletes) {
    const area = (["ARM40", "BLOQUEADOS"].includes(r.origem) ? r.origem : "PRINCIPAL") as AreaEstoque;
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
