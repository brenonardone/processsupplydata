import { linhas, type Linha } from "../dados/tabelas";
import { agrupar, chave as chaveTexto, conta, dia as diaDe, incompleto, maximo, prazo, soma } from "./grupo";

/** Clientes = só o B2B (no B2C os "clientes" são marketplaces, com código 0
 * e nome "NAO LOCALIZADO"). A chave do cliente é código + loja. */
const b2b = (p: Linha) => p.canal === "B2B" && p.cliente !== null && p.cliente !== "" && p.cliente !== "0";

const SUFIXOS_SOCIETARIOS = new Set(["LTDA", "ME", "EPP", "EIRELI", "SA", "S", "A", "CIA", "LTD", "MEI", "EI"]);
const LIGACOES = new Set(["DE", "DA", "DO", "DAS", "DOS", "E"]);

/** Chave de cruzamento entre planilhas por NOME do cliente (a planilha de
 * devolução não traz o código do cliente; o NF/NFD dela é o da nota do cliente,
 * não o nosso). Sem acento/pontuação, sem sufixo societário (LTDA, S.A., ME…),
 * sem ligações (DE/DA/DO/E) e com plural simples tirado — assim "LOJA MODELO
 * SUPERMERCADOS DO BRASIL LTDA." e "LOJA MODELO SUPERMERCADO DO BRASIL LTDA" casam. */
export function chaveCliente(nome: string | null | undefined): string {
  if (!nome) return "";
  const base = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase()
    .replace(/&/g, " E ").replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const t = base.split(" ").filter(Boolean);
  while (t.length > 1 && SUFIXOS_SOCIETARIOS.has(t[t.length - 1])) t.pop();
  return t.map((x) => (x.length >= 5 && x.endsWith("S") ? x.slice(0, -1) : x)).filter((x) => !LIGACOES.has(x)).join(" ");
}

/** Cubo "Serviço por cliente": dia de emissão × cliente × UF (só B2B). Colunar.
 * Mediana/P90 não são decomponíveis, então a tela usa prazo MÉDIO (soma/n) e o
 * pior prazo (max). */
export async function cuboClientesServico() {
  const rows = agrupar(linhas("pedidos").filter((p) => b2b(p) && p.ped_emissao !== null),
    (p) => ({ dia: diaDe(p.ped_emissao), cliente: p.cliente, loja: p.loja ?? "", uf: p.uf_entrega ?? "" })).map(({ d, g }) => {
    const prazos = g.map(prazo).filter((v): v is number => v !== null);
    return {
      ...d, nome: maximo(g, "cliente_nome"), pedidos: g.length, qtd_pedida: soma(g, "qtd_pedido"), qtd_entregue: soma(g, "qtd_entregue"),
      incompletos: conta(g, incompleto), com_prazo: prazos.length, prazo_soma: prazos.reduce((a, b) => a + b, 0),
      prazo_max: prazos.length ? Math.max(...prazos) : null, agendados: conta(g, (p) => /^s/i.test(p.agenda_entrega ?? "")),
    };
  });
  return {
    c: ["dia", "cliente", "loja", "nome", "uf", "pedidos", "qtd_pedida", "qtd_entregue", "incompletos", "com_prazo", "prazo_soma", "prazo_max", "agendados", "chave"],
    r: rows.map((r) => [r.dia, r.cliente, r.loja, r.nome, r.uf, Number(r.pedidos), Number(r.qtd_pedida ?? 0), Number(r.qtd_entregue ?? 0),
      Number(r.incompletos ?? 0), Number(r.com_prazo ?? 0), Number(r.prazo_soma ?? 0), r.prazo_max === null ? null : Number(r.prazo_max), Number(r.agendados ?? 0), chaveCliente(r.nome)]),
  };
}

/* ---------------- Cruzamento devolução × pedidos ----------------
 * Dois jeitos de ligar uma devolução ao pedido, do mais ao menos certo:
 *  1) NF: o NF/NFD da planilha de devolução costuma ser a NOSSA nota (NR. NF do
 *     relatório de pedidos, coluna `pedidos.nr_nf`) -> pedido exato. Só vale se o
 *     nome do cliente for parecido e o pedido anterior à devolução (senão é
 *     coincidência com a nota do próprio cliente).
 *  2) Produto: pedidos do mesmo cliente que tinham o produto (itens de
 *     separação) -> pedido provável, com confiança alta/média/baixa.
 * Cada NF confirmada também ensina um "apelido" de nome (ex.: HORTUS ...AS ->
 * HORTUS ...SA), que melhora o casamento das demais devoluções do cliente. */

const MAX_CANDIDATOS_APONTADOS = 5;

const tokens = (chave: string) => new Set(chave.split(" ").filter(Boolean));

/** Nomes (já em forma de chave) claramente do mesmo cliente com grafia diferente:
 * mesmo primeiro termo ou metade ou mais dos termos em comum. */
export function nomesParecidos(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const ta = tokens(a), tb = tokens(b);
  if ([...ta][0] === [...tb][0]) return true;
  let comum = 0;
  for (const t of ta) if (tb.has(t)) comum++;
  return comum / (ta.size + tb.size - comum) >= 0.5;
}

/** Último grupo de dígitos sem zeros à esquerda ("1  -000265156" -> "265156"). */
function numeroNf(v: unknown): string {
  const g = String(v ?? "").match(/\d+/g);
  return g ? g[g.length - 1]!.replace(/^0+/, "") : "";
}

type PedidoNf = { pedido: string; chave: string; emissao: string | null };

export async function cuboDevolucaoCruzamento() {
  const devs = linhas("devolucoes")
    .filter((d) => d.cliente !== null && d.cliente !== "" && d.data_conferencia !== null)
    .map((d): any => ({ ...d, dia: d.data_conferencia, motivo: d.motivo ?? "", ofensor: d.ofensor ?? "" }))
    .reverse()
    .sort((a, b) => (a.dia < b.dia ? 1 : a.dia > b.dia ? -1 : 0));
  const pedidosB2b = linhas("pedidos").filter(b2b);
  const peds = pedidosB2b.filter((p) => p.cliente_nome !== null).map((p) => ({ pedido: p.pedido, nome: p.cliente_nome, nr_nf: p.nr_nf, emissao: diaDe(p.ped_emissao) }));
  const codigosDevolvidos = new Set(linhas("devolucoes").map((d) => chaveTexto(d.codigo)));
  const nrPedidos = new Set(pedidosB2b.map((p) => chaveTexto(p.pedido)));
  const itens = agrupar(
    linhas("itens_separacao").filter((i) => i.produto !== null && i.pedido !== null && codigosDevolvidos.has(chaveTexto(i.produto)) && nrPedidos.has(chaveTexto(i.pedido))),
    (i) => ({ pedido: i.pedido as string, produto: i.produto as string })).map(({ d, g }) => ({ ...d, q: soma(g, "qtd_apontada") }));

  const pedInfo = new Map<string, { chave: string; emissao: string | null }>();
  const porNf = new Map<string, PedidoNf[]>();
  const chavesComPedido = new Set<string>();
  for (const p of peds) {
    const chave = chaveCliente(p.nome);
    pedInfo.set(p.pedido, { chave, emissao: p.emissao ?? null });
    chavesComPedido.add(chave);
    if (p.nr_nf) {
      const lista = porNf.get(String(p.nr_nf)) ?? [];
      lista.push({ pedido: p.pedido, chave, emissao: p.emissao ?? null });
      porNf.set(String(p.nr_nf), lista);
    }
  }

  // 1) Ligação por NF (+ apelidos de nome aprendidos com ela).
  const apelido = new Map<string, string>(); // chave na devolução -> chave nos pedidos
  const ligacaoNf = (d: any): PedidoNf[] => {
    const chaveDev = chaveCliente(d.cliente);
    return (porNf.get(numeroNf(d.nf_nfd)) ?? []).filter((p) =>
      (!p.emissao || p.emissao <= d.dia) && (p.chave === chaveDev || nomesParecidos(p.chave, chaveDev)));
  };
  for (const d of devs) {
    const chaveDev = chaveCliente(d.cliente);
    const l = ligacaoNf(d);
    if (l.length && l[0]!.chave !== chaveDev && !apelido.has(chaveDev)) apelido.set(chaveDev, l[0]!.chave);
  }
  const chaveEfetiva = (nome: string) => { const c = chaveCliente(nome); return apelido.get(c) ?? c; };

  // 2) Candidatos por cliente + produto.
  type Cand = { pedido: string; emissao: string | null; q: number };
  const porClienteProduto = new Map<string, Cand[]>();
  for (const i of itens) {
    const info = pedInfo.get(i.pedido);
    if (!info) continue;
    const k = `${info.chave}|${i.produto}`;
    const lista = porClienteProduto.get(k) ?? [];
    lista.push({ pedido: i.pedido, emissao: info.emissao, q: Number(i.q ?? 0) });
    porClienteProduto.set(k, lista);
  }

  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  const linhasOut = devs.map((d) => {
    const chave = chaveEfetiva(d.cliente);
    const dia: string = d.dia;
    const nf = ligacaoNf(d);
    let escolhido: { pedido: string; emissao: string | null } | null = null;
    let conf = "";
    let nCand = 0;
    if (nf.length) {
      escolhido = nf[0]!; conf = "nf"; nCand = nf.length;
    } else {
      const cands = (porClienteProduto.get(`${chave}|${d.codigo}`) ?? [])
        .filter((c) => !c.emissao || c.emissao <= dia)
        .sort((a, b) => String(b.emissao ?? "").localeCompare(String(a.emissao ?? "")));
      const qtdNf = num(d.quantidade_nf);
      const iguais = qtdNf === null ? [] : cands.filter((c) => Math.abs(c.q - qtdNf) < 0.001);
      nCand = cands.length;
      if (iguais.length === 1) { escolhido = iguais[0]!; conf = "alta"; }
      else if (cands.length === 1) { escolhido = cands[0]!; conf = "alta"; }
      else if (cands.length > 1) {
        const grupo = iguais.length ? iguais : cands;
        if (grupo.length <= MAX_CANDIDATOS_APONTADOS) { escolhido = grupo[0]!; conf = "media"; }
        else conf = "baixa"; // candidatos demais: não aponta um pedido
      }
    }
    return [dia, d.cliente, chave, d.nf_nfd, d.cd_ano, d.codigo, d.descricao, d.lote, num(d.quantidade_nf), num(d.quantidade_recebida), d.condicao, d.destino_produto,
      d.motivo, d.ofensor, d.conferente, escolhido?.pedido ?? null, escolhido?.emissao ?? null, nCand, conf, chavesComPedido.has(chave) ? 1 : 0];
  });

  // Cubo por cliente (dia × cliente × motivo × ofensor).
  const agg = new Map<string, any[]>();
  for (const d of devs) {
    const chave = chaveEfetiva(d.cliente);
    const k = [d.dia, d.cliente, d.motivo, d.ofensor].join("\u0001");
    const a = agg.get(k) ?? [d.dia, d.cliente, d.motivo, d.ofensor, 0, 0, chave, chavesComPedido.has(chave) ? 1 : 0];
    a[4] += 1;
    a[5] += Number(d.quantidade_recebida ?? 0);
    agg.set(k, a);
  }

  return {
    clientes: { c: ["dia", "nome", "motivo", "ofensor", "devolucoes", "qtd", "chave", "casou"], r: [...agg.values()] },
    linhas: {
      c: ["dia", "cliente", "chave", "nf", "cd_ano", "codigo", "descricao", "lote", "qtd_nf", "qtd_rec", "condicao", "destino", "motivo", "ofensor", "conferente",
        "pedido", "ped_emissao", "ped_cand", "ped_conf", "casou"],
      r: linhasOut,
    },
  };
}
