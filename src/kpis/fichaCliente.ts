import { linhas, type Linha } from "../dados/tabelas";
import { agrupar, distintos, maximo, prazo, soma } from "./grupo";
import { contem } from "./texto";

/** Clientes = só o B2B; a chave do cliente é código + loja. */
const b2b = (p: Linha) => p.canal === "B2B" && !!p.cliente && String(p.cliente) !== "0";
const LIMITE_BUSCA = 25;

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
  const t = termoBusca.trim();
  const rows = agrupar(linhas("pedidos").filter((p) => b2b(p) && (contem(p.cliente_nome, t) || contem(p.cliente, t))), (p) => ({ cliente: p.cliente, loja: p.loja }))
    .map(({ d, g }) => ({ ...d, nome: maximo(g, "cliente_nome"), uf: maximo(g, "uf_entrega"), pedidos: g.length, unidades: soma(g, "qtd_pedido"),
      valor: soma(g, "valor_pedido"), ultimo: maximo(g, "ped_emissao") }) as any)
    .sort((a, b) => b.pedidos - a.pedidos).slice(0, LIMITE_BUSCA);
  return rows.map((r) => ({
    cliente: r.cliente, loja: r.loja ?? null, nome: r.nome ?? null, uf: r.uf ?? null,
    pedidos: Number(r.pedidos), unidades: Number(r.unidades ?? 0), valor: Number(r.valor ?? 0), ultimoPedido: r.ultimo ?? null,
  }));
}

/** Ficha 360 de um cliente: resumo, serviço (prazo/incompletos), transportadoras
 * usadas, produtos mais comprados (via itens de separação) e últimos pedidos. */
export async function clienteDetalhe(cliente: string, loja: string | null) {
  const pedidos = linhas("pedidos").map((p, i) => ({ ...p, i, prazo: prazo(p) }) as any)
    .filter((p) => b2b(p) && String(p.cliente).toLowerCase() === cliente.toLowerCase() && (loja === null ? !p.loja : String(p.loja) === loja))
    .sort((a, b) => String(b.ped_emissao ?? "").localeCompare(String(a.ped_emissao ?? "")) || b.i - a.i);
  if (!pedidos.length) return null;

  const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
  const prazos = pedidos.map((p) => p.prazo).filter((v) => v !== null && v !== undefined).map(Number).sort((a, b) => a - b);
  const q = (p: number) => (prazos.length ? prazos[Math.min(prazos.length - 1, Math.ceil(p * prazos.length) - 1)] : null);
  const incompletos = pedidos.filter((p) => num(p.qtd_pedido) > 0 && num(p.qtd_entregue) / num(p.qtd_pedido) < 0.999);
  const ultimo = pedidos[0];

  const porT = new Map<string, number>();
  for (const p of pedidos) if (p.transportadora) porT.set(p.transportadora, (porT.get(p.transportadora) ?? 0) + 1);

  const doCliente = new Set(pedidos.map((p) => p.pedido));
  const produtos = agrupar(linhas("itens_separacao").filter((i) => doCliente.has(i.pedido)), (i) => ({ codigo: i.produto }))
    .map(({ d, g }) => ({ ...d, descricao: maximo(g, "desc_prod"), qtd: soma(g, "qtd_apontada"), pedidos: distintos(g, (i) => i.pedido) }) as any)
    .sort((a, b) => b.qtd - a.qtd).slice(0, 15);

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

