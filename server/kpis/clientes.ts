import { pool } from "../db/pool.js";

/** Clientes = só o B2B (no B2C os "clientes" são marketplaces, com código 0
 * e nome "NAO LOCALIZADO"). A chave do cliente é código + loja. */
const B2B = "canal = 'B2B' AND cliente IS NOT NULL AND cliente <> '' AND cliente <> '0'";
const NAO_ENTREGUE_COMPLETO = "qtd_pedido > 0 AND (qtd_entregue / qtd_pedido) < 0.999";
const LIMITE_BUSCA = 25;

const SUFIXOS_SOCIETARIOS = new Set(["LTDA", "ME", "EPP", "EIRELI", "SA", "S", "A", "CIA", "LTD", "MEI", "EI"]);
const LIGACOES = new Set(["DE", "DA", "DO", "DAS", "DOS", "E"]);

/** Chave de cruzamento entre planilhas por NOME do cliente (a planilha de
 * devolução não traz o código do cliente; o NF/NFD dela é o da nota do cliente,
 * não o nosso). Sem acento/pontuação, sem sufixo societário (LTDA, S.A., ME…),
 * sem ligações (DE/DA/DO/E) e com plural simples tirado — assim "WMS
 * SUPERMERCADOS DO BRASIL LTDA." e "WMS SUPERMERCADO DO BRASIL LTDA" casam. */
export function chaveCliente(nome: string | null | undefined): string {
  if (!nome) return "";
  const base = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase()
    .replace(/&/g, " E ").replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const t = base.split(" ").filter(Boolean);
  while (t.length > 1 && SUFIXOS_SOCIETARIOS.has(t[t.length - 1])) t.pop();
  return t.map((x) => (x.length >= 5 && x.endsWith("S") ? x.slice(0, -1) : x)).filter((x) => !LIGACOES.has(x)).join(" ");
}

export interface ClienteResumo {
  cliente: string;
  loja: string | null;
  nome: string | null;
  uf: string | null;
  pedidos: number;
  unidades: number;
  valor: number;
  ultimoPedido: string | null;
}

/** Autocomplete da aba "Ficha do cliente": por nome (substring) ou código. */
export async function buscarClientes(termoBusca: string): Promise<ClienteResumo[]> {
  const termo = `%${termoBusca.trim()}%`;
  const [rows] = await pool.query<any[]>(
    `SELECT cliente, loja, MAX(cliente_nome) AS nome, MAX(uf_entrega) AS uf,
       COUNT(*) AS pedidos, SUM(qtd_pedido) AS unidades, SUM(COALESCE(valor_pedido, 0)) AS valor, MAX(ped_emissao) AS ultimo
     FROM pedidos
     WHERE ${B2B} AND (cliente_nome LIKE ? OR cliente LIKE ?)
     GROUP BY cliente, loja
     ORDER BY pedidos DESC
     LIMIT ${LIMITE_BUSCA}`,
    [termo, termo],
  );
  return rows.map((r) => ({
    cliente: r.cliente, loja: r.loja ?? null, nome: r.nome ?? null, uf: r.uf ?? null,
    pedidos: Number(r.pedidos), unidades: Number(r.unidades ?? 0), valor: Number(r.valor ?? 0), ultimoPedido: r.ultimo ?? null,
  }));
}

/** Ficha 360 de um cliente: resumo, serviço (prazo/incompletos), transportadoras
 * usadas, produtos mais comprados (via itens de separação) e últimos pedidos. */
export async function clienteDetalhe(cliente: string, loja: string | null) {
  const lojaSql = loja === null ? "(loja IS NULL OR loja = '')" : "loja = ?";
  const params = loja === null ? [cliente] : [cliente, loja];
  const [pedidos] = await pool.query<any[]>(
    `SELECT pedido, ped_emissao, status_pedido, status_entrega, qtd_pedido, qtd_entregue, valor_pedido,
       transportadora, uf_entrega, municipio, dt_romaneio, data_entrega_transp, agenda_entrega, cliente_nome, representante, segmento,
       CASE WHEN data_entrega_transp IS NOT NULL AND dt_romaneio IS NOT NULL AND data_entrega_transp >= dt_romaneio
            THEN DATEDIFF(data_entrega_transp, dt_romaneio) END AS prazo
     FROM pedidos WHERE ${B2B} AND cliente = ? AND ${lojaSql}
     ORDER BY ped_emissao DESC, id DESC`,
    params,
  );
  if (!pedidos.length) return null;

  const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
  const prazos = pedidos.map((p) => p.prazo).filter((v) => v !== null && v !== undefined).map(Number).sort((a, b) => a - b);
  const q = (p: number) => (prazos.length ? prazos[Math.min(prazos.length - 1, Math.ceil(p * prazos.length) - 1)] : null);
  const incompletos = pedidos.filter((p) => num(p.qtd_pedido) > 0 && num(p.qtd_entregue) / num(p.qtd_pedido) < 0.999);
  const ultimo = pedidos[0];

  const porT = new Map<string, number>();
  for (const p of pedidos) if (p.transportadora) porT.set(p.transportadora, (porT.get(p.transportadora) ?? 0) + 1);

  const [produtos] = await pool.query<any[]>(
    `SELECT i.produto AS codigo, MAX(i.desc_prod) AS descricao, SUM(i.qtd_apontada) AS qtd, COUNT(DISTINCT i.pedido) AS pedidos
     FROM itens_separacao i
     WHERE i.pedido IN (SELECT pedido FROM pedidos WHERE ${B2B} AND cliente = ? AND ${lojaSql})
     GROUP BY i.produto ORDER BY qtd DESC LIMIT 15`,
    params,
  );

  return {
    cliente, loja,
    nome: ultimo.cliente_nome ?? null,
    representante: pedidos.find((p) => p.representante)?.representante ?? null,
    segmento: pedidos.find((p) => p.segmento)?.segmento ?? null,
    ufs: [...new Set(pedidos.map((p) => p.uf_entrega).filter(Boolean))],
    resumo: {
      pedidos: pedidos.length,
      unidades: pedidos.reduce((s, p) => s + num(p.qtd_pedido), 0),
      valor: pedidos.reduce((s, p) => s + num(p.valor_pedido), 0),
      primeiroPedido: pedidos[pedidos.length - 1].ped_emissao ?? null,
      ultimoPedido: ultimo.ped_emissao ?? null,
      incompletos: incompletos.length,
      comPrazo: prazos.length,
      prazoMediano: q(0.5),
      prazoP90: q(0.9),
      prazoMax: prazos.length ? prazos[prazos.length - 1] : null,
      agendados: pedidos.filter((p) => String(p.agenda_entrega ?? "").toLowerCase().startsWith("s")).length,
    },
    transportadoras: [...porT.entries()].sort((a, b) => b[1] - a[1]).map(([nome, n]) => ({ nome, pedidos: n })),
    produtos: produtos.map((r) => ({ codigo: r.codigo, descricao: r.descricao, qtd: num(r.qtd), pedidos: Number(r.pedidos) })),
    ultimosPedidos: pedidos.slice(0, 40).map((p) => ({
      pedido: p.pedido, emissao: p.ped_emissao, statusPedido: p.status_pedido, statusEntrega: p.status_entrega,
      qtdPedido: num(p.qtd_pedido), qtdEntregue: num(p.qtd_entregue), valor: p.valor_pedido === null ? null : num(p.valor_pedido),
      transportadora: p.transportadora, uf: p.uf_entrega, municipio: p.municipio, prazo: p.prazo === null ? null : Number(p.prazo),
      incompleto: num(p.qtd_pedido) > 0 && num(p.qtd_entregue) / num(p.qtd_pedido) < 0.999,
    })),
  };
}

/** Cubo "Serviço por cliente": dia de emissão × cliente × UF (só B2B). Colunar.
 * Mediana/P90 não são decomponíveis, então a tela usa prazo MÉDIO (soma/n) e o
 * pior prazo (max). */
export async function cuboClientesServico() {
  const [rows] = await pool.query<any[]>(`
    SELECT DATE(ped_emissao) AS dia, cliente, COALESCE(loja, '') AS loja, MAX(cliente_nome) AS nome, COALESCE(uf_entrega, '') AS uf,
      COUNT(*) AS pedidos, SUM(qtd_pedido) AS qtd_pedida, SUM(qtd_entregue) AS qtd_entregue,
      SUM(${NAO_ENTREGUE_COMPLETO}) AS incompletos,
      SUM(data_entrega_transp IS NOT NULL AND dt_romaneio IS NOT NULL AND data_entrega_transp >= dt_romaneio) AS com_prazo,
      SUM(CASE WHEN data_entrega_transp IS NOT NULL AND dt_romaneio IS NOT NULL AND data_entrega_transp >= dt_romaneio
               THEN DATEDIFF(data_entrega_transp, dt_romaneio) ELSE 0 END) AS prazo_soma,
      MAX(CASE WHEN data_entrega_transp IS NOT NULL AND dt_romaneio IS NOT NULL AND data_entrega_transp >= dt_romaneio
               THEN DATEDIFF(data_entrega_transp, dt_romaneio) END) AS prazo_max,
      SUM(LOWER(COALESCE(agenda_entrega, '')) LIKE 's%') AS agendados
    FROM pedidos
    WHERE ${B2B} AND ped_emissao IS NOT NULL
    GROUP BY dia, cliente, loja, uf
  `);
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
  const [devs] = await pool.query<any[]>(`
    SELECT data_conferencia AS dia, cliente, cd_ano, nf_nfd, codigo, descricao, lote,
      quantidade_nf, quantidade_recebida, condicao, destino_produto, COALESCE(motivo, '') AS motivo, COALESCE(ofensor, '') AS ofensor, conferente
    FROM devolucoes
    WHERE cliente IS NOT NULL AND cliente <> '' AND data_conferencia IS NOT NULL
    ORDER BY data_conferencia DESC, id DESC
  `);
  const [peds] = await pool.query<any[]>(
    `SELECT pedido, cliente_nome AS nome, nr_nf, DATE_FORMAT(ped_emissao, '%Y-%m-%d') AS emissao FROM pedidos WHERE ${B2B} AND cliente_nome IS NOT NULL`,
  );
  const [itens] = await pool.query<any[]>(`
    SELECT i.pedido, i.produto, SUM(i.qtd_apontada) AS q
    FROM itens_separacao i
    WHERE i.produto IN (SELECT DISTINCT codigo FROM devolucoes WHERE codigo IS NOT NULL)
      AND i.pedido IN (SELECT pedido FROM pedidos WHERE ${B2B})
    GROUP BY i.pedido, i.produto
  `);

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
