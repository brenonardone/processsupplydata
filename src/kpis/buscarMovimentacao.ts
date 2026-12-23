import { linhas as tabela } from "../dados/tabelas";
import { agrupar, soma } from "./grupo";
import { comeca, contem } from "./texto";

/** Busca da aba Movimentação -- mesma ideia da busca da Armazenagem
 * (buscarEstoque): acha por código ou descrição do produto, pelo endereço
 * (prefixo da `locacao`, ex. "G2901" ou "G29") ou pela posição de baixa do
 * produto (prefixo de `estoque.posicao_baixa`, ex. "C13" -- traz as
 * movimentações dos produtos que baixam ali). Respeita o filtro da aba
 * (período, usuário e tipo). Agrupa por produto, com a contagem por tipo e
 * as movimentações mais recentes primeiro. */

export interface MovimentoEncontrado {
  data: string | null;      // data_criacao (AAAA-MM-DD HH:MM) ou data_valor
  tipo: string | null;
  endereco: string | null;
  quantidade: number;
  usuario: string | null;
  area: string | null;      // filial: PRINCIPAL / ARM40 / BLOQUEADOS
}

export interface ProdutoMovimentado {
  codigo: string | null;
  descricao: string | null;
  posicoes_baixa: string[];
  movimentacoes: number;
  unidades: number;         // soma de |quantidade|
  por_tipo: { tipo: string; movimentacoes: number; unidades: number }[];
  movimentos: MovimentoEncontrado[];
}

export interface FiltroBuscaMov { de?: string | null; ate?: string | null; usuario?: string | null; tipo?: string | null }

const LIMITE_PRODUTOS = 100;
const LIMITE_LINHAS = 3000;
const ORDEM_TIPOS = ["STOCKENTRY", "STOCKOUT", "TRANSFERLOCATION_ENTRY", "TRANSFERLOCATION_OUT"];

const chave = (v: unknown) => String(v ?? "").replace(/\s+/g, "").toUpperCase();
// "12345 - PRODUTO X ..." -> "PRODUTO X ..."
const semCodigo = (s: string | null) => (s ? s.replace(/^\s*\S+\s+-\s+/, "").trim() : null);

export async function buscarMovimentacoes(termoBusca: string, f: FiltroBuscaMov = {}) {
  const t = termoBusca.trim();

  // Produtos cuja posição de baixa começa com o termo (ex. "C13").
  const codigosBaixa = [...new Set(tabela("estoque").filter((r) => r.codigo_produto !== null && comeca(r.posicao_baixa, t)).map((r) => String(r.codigo_produto)))].slice(0, 500);
  const baixa = new Set(codigosBaixa);
  const casados = tabela("movimentos").filter((m) =>
    (contem(m.codigo_produto, t) || contem(m.produto, t) || comeca(m.locacao, t) || (m.codigo_produto !== null && baixa.has(String(m.codigo_produto))))
    && (!f.de || (m.data_valor !== null && m.data_valor >= f.de)) && (!f.ate || (m.data_valor !== null && m.data_valor <= f.ate))
    && (!f.usuario || String(m.usuario ?? "").toLowerCase() === f.usuario.toLowerCase()) && (!f.tipo || m.tipo_movimentacao === f.tipo));

  // Contagem completa por produto e tipo (não depende do limite de linhas).
  const porTipo = agrupar(casados, (m) => ({ codigo: m.codigo_produto, tipo: m.tipo_movimentacao }))
    .map(({ d, g }) => ({ ...d, n: g.length, un: soma(g, (m) => Math.abs(m.quantidade ?? 0)) }) as any);
  if (!porTipo.length) return { produtos: [] as ProdutoMovimentado[], total: 0, mostradas: 0 };

  const porCodigo = new Map<string, ProdutoMovimentado>();
  for (const r of porTipo) {
    const k = chave(r.codigo);
    let p = porCodigo.get(k);
    if (!p) {
      p = { codigo: r.codigo === null ? null : String(r.codigo), descricao: null, posicoes_baixa: [], movimentacoes: 0, unidades: 0, por_tipo: [], movimentos: [] };
      porCodigo.set(k, p);
    }
    const n = Number(r.n ?? 0), un = Number(r.un ?? 0);
    p.movimentacoes += n; p.unidades += un;
    p.por_tipo.push({ tipo: r.tipo ?? "—", movimentacoes: n, unidades: un });
  }
  // Quem baixa na posição buscada vem primeiro; depois, por código.
  const daBaixa = new Set(codigosBaixa.map(chave));
  const prioridade = (p: ProdutoMovimentado) => (daBaixa.has(chave(p.codigo)) ? 0 : 1);
  const texto = (v: string | null) => (v === null ? "\uffff" : v);
  const produtos = [...porCodigo.values()]
    .sort((a, b) => prioridade(a) - prioridade(b) || texto(a.codigo).localeCompare(texto(b.codigo), "pt-BR", { numeric: true }))
    .slice(0, LIMITE_PRODUTOS);
  const total = [...porCodigo.values()].reduce((s, p) => s + p.movimentacoes, 0);
  // Movimentações, mais recentes primeiro (só dos produtos mostrados).
  const mostrados = new Set(produtos.map((p) => chave(p.codigo)));
  const quando = (m: any) => String(m.data_criacao ?? m.data_valor ?? "");
  const linhas = casados.map((m, i) => ({ m, i })).filter(({ m }) => mostrados.has(chave(m.codigo_produto)))
    .sort((a, b) => quando(b.m).localeCompare(quando(a.m)) || b.i - a.i).slice(0, LIMITE_LINHAS)
    .map(({ m }) => ({ codigo: m.codigo_produto, produto: m.produto, data: quando(m) ? (quando(m).length > 10 ? quando(m).slice(0, 16) : `${quando(m)} 00:00`) : null,
      tipo: m.tipo_movimentacao, locacao: m.locacao, quantidade: m.quantidade, usuario: m.usuario, filial: m.filial }));
  for (const r of linhas) {
    const p = porCodigo.get(chave(r.codigo));
    if (!p) continue;
    if (!p.descricao) p.descricao = semCodigo(r.produto);
    p.movimentos.push({
      data: r.data ?? null, tipo: r.tipo ?? null, endereco: r.locacao ?? null,
      quantidade: Number(r.quantidade ?? 0), usuario: r.usuario ?? null, area: r.filial ?? null,
    });
  }

  // Posição de baixa de cada produto (do estoque atual).
  for (const r of tabela("estoque")) {
    const lista = r.posicao_baixa && mostrados.has(chave(r.codigo_produto)) ? porCodigo.get(chave(r.codigo_produto))?.posicoes_baixa : null;
    if (lista && !lista.includes(String(r.posicao_baixa))) lista.push(String(r.posicao_baixa));
  }
  for (const p of produtos) {
    p.posicoes_baixa.sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
    p.por_tipo.sort((a, b) => {
      const ia = ORDEM_TIPOS.indexOf(a.tipo), ib = ORDEM_TIPOS.indexOf(b.tipo);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
  }
  return { produtos, total, mostradas: linhas.length };
}
