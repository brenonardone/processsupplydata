import { pool } from "../db/pool.js";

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
  area: string | null;      // filial: GLP / ARM40 / BLOQUEADOS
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
// "77559 - DK CARNIBOL ..." -> "DK CARNIBOL ..."
const semCodigo = (s: string | null) => (s ? s.replace(/^\s*\S+\s+-\s+/, "").trim() : null);

export async function buscarMovimentacoes(termoBusca: string, f: FiltroBuscaMov = {}) {
  const t = termoBusca.trim();
  const termo = `%${t}%`;
  const prefixo = `${t}%`;

  // Produtos cuja posição de baixa começa com o termo (ex. "C13").
  const [baixa] = await pool.query<any[]>(
    "SELECT DISTINCT codigo_produto AS codigo FROM estoque WHERE posicao_baixa LIKE ? AND codigo_produto IS NOT NULL LIMIT 500",
    [prefixo],
  );
  const codigosBaixa = baixa.map((r) => String(r.codigo));

  const cond: string[] = [
    `(codigo_produto LIKE ? OR produto LIKE ? OR locacao LIKE ?${codigosBaixa.length ? " OR codigo_produto IN (?)" : ""})`,
  ];
  const args: unknown[] = [termo, termo, prefixo];
  if (codigosBaixa.length) args.push(codigosBaixa);
  if (f.de) { cond.push("data_valor >= ?"); args.push(f.de); }
  if (f.ate) { cond.push("data_valor <= ?"); args.push(f.ate); }
  if (f.usuario) { cond.push("usuario = ?"); args.push(f.usuario); }
  if (f.tipo) { cond.push("tipo_movimentacao = ?"); args.push(f.tipo); }
  const where = cond.join(" AND ");

  // Contagem completa por produto e tipo (não depende do limite de linhas).
  const [porTipo] = await pool.query<any[]>(
    `SELECT codigo_produto AS codigo, tipo_movimentacao AS tipo, COUNT(*) AS n, SUM(ABS(quantidade)) AS un
     FROM movimentos WHERE ${where}
     GROUP BY codigo_produto, tipo_movimentacao`,
    args,
  );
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
  const codigos = produtos.map((p) => p.codigo).filter((c): c is string => c !== null);
  const semCod = produtos.some((p) => p.codigo === null);

  // Movimentações, mais recentes primeiro (só dos produtos mostrados).
  const [linhas] = await pool.query<any[]>(
    `SELECT codigo_produto AS codigo, produto,
       DATE_FORMAT(COALESCE(data_criacao, data_valor), '%Y-%m-%d %H:%i') AS data,
       tipo_movimentacao AS tipo, locacao, quantidade, usuario, filial
     FROM movimentos
     WHERE ${where} AND (${codigos.length ? "codigo_produto IN (?)" : "FALSE"}${semCod ? " OR codigo_produto IS NULL" : ""})
     ORDER BY COALESCE(data_criacao, data_valor) DESC, id DESC
     LIMIT ${LIMITE_LINHAS}`,
    codigos.length ? [...args, codigos] : args,
  );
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
  if (codigos.length) {
    const [pb] = await pool.query<any[]>(
      `SELECT DISTINCT codigo_produto AS codigo, posicao_baixa FROM estoque
       WHERE codigo_produto IN (?) AND posicao_baixa IS NOT NULL AND posicao_baixa <> ''`,
      [codigos],
    );
    for (const r of pb) porCodigo.get(chave(r.codigo))?.posicoes_baixa.push(String(r.posicao_baixa));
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
