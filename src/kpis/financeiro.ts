/**
 * Cubos da aba Financeiro (grupo Financeiro do Controle Geral): tudo o que
 * as planilhas trazem em R$ -- o valor dos pedidos (VALOR.PEDIDO do
 * relatório de expedição, com cliente, canal, UF, transportadora,
 * representante e segmento) e o valor das NFs de transferência da fábrica
 * (recebimento_resumo.valor_nf). Mesmo grão dos outros cubos (dia x
 * dimensão), filtrado no cliente pela barra de período; nada de KPI pronto
 * aqui, só somas e contagens.
 *
 * Eventos (cada um com a sua data):
 *   - pedido   : todo pedido, pela emissão do pedido;
 *   - faturado : status FATURADO/FATURADO-PARCIAL, pela data da NF (sem
 *                data da NF, a do pedido);
 *   - expedido : pedido com romaneio (carga que saiu), pela data do romaneio;
 *   - aberto   : pedido ainda não faturado (carteira a faturar), pela emissão.
 * `interno` = 1 nos pedidos para a própria empresa (intercompany:
 * transferência entre empresas do grupo, não é venda a cliente) -- a tela
 * deixa incluir ou excluir.
 *
 * Frete: nenhuma planilha enviada traz o valor do frete (CT-e), então não
 * existe cubo de frete -- a tela mostra "não calculável" com o motivo.
 */
import { linhas, type Linha } from "../dados/tabelas";
import { lerConfig } from "./config";
import { agrupar, conta, dia, maximo, soma } from "./grupo";

/** Cliente da própria empresa (venda intercompany). */
export const interno = (p: Linha) => {
  const nome = lerConfig().cliente_interno.trim().toUpperCase();
  return nome && (p.cliente_nome ?? "").toUpperCase().startsWith(nome) ? 1 : 0;
};
/** Pedido faturado (FATURADO / FATURADO-PARCIAL) e o dia dele (data da NF; sem NF, a do pedido). */
export const faturado = (p: Linha) => (p.status_pedido ?? "").toUpperCase().startsWith("FATURADO");
export const diaNf = (p: Linha) => dia(p.nf_emissao ?? p.ped_emissao);
const ouPadrao = (v: string | null, padrao: string) => (v ?? "").trim() || padrao;

const n = (v: unknown) => Number(v ?? 0);

/** Formato colunar com dicionário: as colunas de texto que se repetem
 * (dia, canal, evento, cliente, nome) vão como índice numa lista em `d` --
 * o dashboard expande de volta (expandeCubo). Cubo menor = painel abre mais
 * rápido e o HTML exportado fica menor. */
function compacto(c: string[], linhas: unknown[][], dicCols: string[]) {
  const d: Record<string, unknown[]> = {};
  const pos = dicCols.map((col) => c.indexOf(col));
  pos.forEach((i, j) => {
    const lista = [...new Set(linhas.map((l) => l[i]))].sort((x, y) => String(x).localeCompare(String(y)));
    const idx = new Map(lista.map((v, k) => [v, k]));
    d[dicCols[j]!] = lista;
    for (const l of linhas) l[i] = idx.get(l[i]);
  });
  return { c, r: linhas, d };
}
const r2 = (v: unknown) => Math.round(n(v) * 100) / 100;

export async function cuboFinEventos() {
  const peds = linhas("pedidos");
  const eventos: { evento: string; quando: (p: Linha) => string | null; vale?: (p: Linha) => boolean }[] = [
    { evento: "pedido", quando: (p) => dia(p.ped_emissao) },
    { evento: "faturado", quando: diaNf, vale: faturado },
    { evento: "expedido", quando: (p) => dia(p.dt_romaneio) },
    { evento: "aberto", quando: (p) => dia(p.ped_emissao), vale: (p) => !faturado(p) },
  ];
  const rows = eventos.flatMap(({ evento, quando, vale }) =>
    agrupar(peds.filter((p) => quando(p) !== null && (!vale || vale(p))), (p) => ({ dia: quando(p), evento, canal: p.canal, interno: interno(p) }))
      .map(({ d, g }) => ({ ...d, pedidos: g.length, valor: soma(g, "valor_pedido"), qtd: soma(g, "qtd_pedido") })));
  return compacto(["dia", "evento", "canal", "interno", "pedidos", "valor", "qtd"],
    rows.map((r) => [r.dia, r.evento, r.canal, n(r.interno), n(r.pedidos), r2(r.valor), n(r.qtd)]), ["dia", "evento", "canal"]);
}

/** Faturado por dia da NF x uma dimensão (uf, segmento, representante). A
 * dimensão vai como índice numa lista (`d`) -- nomes longos repetidos em
 * cada dia inchavam o cubo (o dashboard expande de volta em expandeCubo). */
async function faturadoPor(coluna: string, alias: string, soB2B = false) {
  const rows = agrupar(linhas("pedidos").filter((p) => faturado(p) && diaNf(p) !== null && (!soB2B || p.canal === "B2B")),
    (p) => ({ dia: diaNf(p), canal: p.canal, interno: interno(p), dim: ouPadrao(p[coluna], "(não informado)") }))
    .map(({ d, g }) => ({ ...d, pedidos: g.length, valor: soma(g, "valor_pedido") }));
  return compacto(["dia", "canal", "interno", alias, "pedidos", "valor"],
    rows.map((r) => [r.dia, r.canal, n(r.interno), r.dim, n(r.pedidos), r2(r.valor)]), ["dia", "canal", alias]);
}
export const cuboFinUf = () => faturadoPor("uf_entrega", "uf");
export const cuboFinSegmento = () => faturadoPor("segmento", "segmento");
export const cuboFinRepresentante = () => faturadoPor("representante", "representante", true);

/** Cargas expedidas (com romaneio) por transportadora: valor das mercadorias
 * transportadas, pedidos e volumes. */
export async function cuboFinTransportadoras() {
  const rows = agrupar(linhas("pedidos").filter((p) => p.dt_romaneio !== null),
    (p) => ({ dia: dia(p.dt_romaneio), canal: p.canal, interno: interno(p), transportadora: ouPadrao(p.transportadora, "(sem transportadora)") }))
    .map(({ d, g }) => ({ ...d, pedidos: g.length, valor: soma(g, "valor_pedido"), volume: soma(g, "volume") }));
  return compacto(["dia", "canal", "interno", "transportadora", "pedidos", "valor", "volume"],
    rows.map((r) => [r.dia, r.canal, n(r.interno), r.transportadora, n(r.pedidos), r2(r.valor), n(r.volume)]), ["dia", "canal", "transportadora"]);
}

/** Faturado B2B por dia x cliente (código; o B2C são consumidores de
 * marketplace, ficam fora do ranking). Os nomes vão à parte (`nomes`), uma
 * vez por cliente, para o cubo não repetir o nome em cada dia. */
export async function cuboFinClientes() {
  const peds = linhas("pedidos").filter((p) => faturado(p) && p.canal === "B2B" && p.cliente !== null);
  const rows = agrupar(peds.filter((p) => diaNf(p) !== null), (p) => ({ dia: diaNf(p), canal: p.canal, interno: interno(p), cliente: p.cliente }))
    .map(({ d, g }) => ({ ...d, pedidos: g.length, valor: soma(g, "valor_pedido") }));
  const nomes = agrupar(peds, (p) => ({ cliente: p.cliente })).map(({ d, g }) => ({ ...d, nome: maximo(g, "cliente_nome") }));
  return {
    ...compacto(["dia", "canal", "interno", "cliente", "pedidos", "valor"],
      rows.map((r) => [r.dia, r.canal, n(r.interno), String(r.cliente), n(r.pedidos), r2(r.valor)]), ["dia", "canal"]),
    nomes: Object.fromEntries(nomes.map((r) => [String(r.cliente), String(r.nome ?? "").slice(0, 60)])),
  };
}

/** NF de transferência da fábrica para o CD (códigos em Dados e ajustes). */
export const daFabrica = (r: Linha) => {
  const c = lerConfig(), cd = c.codigo_cd.trim().toUpperCase();
  return r.data !== null && (r.origem ?? "").toUpperCase() === c.codigo_fabrica.trim().toUpperCase() && (r.destino ?? cd).toUpperCase() === cd;
};

/** Valor das NFs de transferência da fábrica (fábrica -> CD), por dia. */
export async function cuboFinTransferencias() {
  const rows = agrupar(linhas("recebimento_resumo").filter(daFabrica), (r) => ({ dia: r.data }))
    .map(({ d, g }) => ({ ...d, nfs: g.length, com_valor: conta(g, (r) => r.valor_nf !== null), valor: soma(g, "valor_nf"), paletes: soma(g, "qtd_paletes") }));
  return rows.map((r) => ({ dia: r.dia, nfs: n(r.nfs), com_valor: n(r.com_valor), valor: n(r.valor), paletes: n(r.paletes) }));
}

export async function cubosFinanceiro() {
  const [fin_eventos, fin_uf, fin_segmento, fin_representante, fin_transp, fin_clientes, fin_transf] = await Promise.all([
    cuboFinEventos(), cuboFinUf(), cuboFinSegmento(), cuboFinRepresentante(), cuboFinTransportadoras(), cuboFinClientes(), cuboFinTransferencias(),
  ]);
  const { nomes, ...clientes } = fin_clientes;
  return { fin_eventos, fin_uf, fin_segmento, fin_representante, fin_transp, fin_clientes: clientes, fin_clientes_nomes: nomes, fin_transf };
}
