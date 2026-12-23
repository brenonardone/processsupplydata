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
 * `interno` = 1 nos pedidos para a própria BRG Suplementos (intercompany:
 * transferência entre empresas do grupo, não é venda a cliente) -- a tela
 * deixa incluir ou excluir.
 *
 * Frete: nenhuma planilha enviada traz o valor do frete (CT-e), então não
 * existe cubo de frete -- a tela mostra "não calculável" com o motivo.
 */
import { pool } from "../db/pool.js";

/** Cliente da própria empresa (venda intercompany). */
export const INTERNO_SQL = "(UPPER(COALESCE(cliente_nome, '')) LIKE 'BRG SUPLEMENTOS%')";
/** Pedido faturado (FATURADO / FATURADO-PARCIAL) e o dia dele (data da NF;
 * sem NF, a do pedido) -- também usados no Resumo Mensal (resumo.ts). */
export const FATURADO_SQL = "UPPER(COALESCE(status_pedido, '')) LIKE 'FATURADO%'";
export const DIA_NF = "DATE(COALESCE(nf_emissao, ped_emissao))";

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
  const [rows] = await pool.query<any[]>(`
    SELECT dia, evento, canal, interno, COUNT(*) AS pedidos, SUM(valor) AS valor, SUM(qtd) AS qtd FROM (
      SELECT DATE(ped_emissao) AS dia, 'pedido' AS evento, canal, ${INTERNO_SQL} AS interno, COALESCE(valor_pedido, 0) AS valor, COALESCE(qtd_pedido, 0) AS qtd
        FROM pedidos WHERE ped_emissao IS NOT NULL
      UNION ALL
      SELECT ${DIA_NF}, 'faturado', canal, ${INTERNO_SQL}, COALESCE(valor_pedido, 0), COALESCE(qtd_pedido, 0)
        FROM pedidos WHERE ${FATURADO_SQL} AND COALESCE(nf_emissao, ped_emissao) IS NOT NULL
      UNION ALL
      SELECT DATE(dt_romaneio), 'expedido', canal, ${INTERNO_SQL}, COALESCE(valor_pedido, 0), COALESCE(qtd_pedido, 0)
        FROM pedidos WHERE dt_romaneio IS NOT NULL
      UNION ALL
      SELECT DATE(ped_emissao), 'aberto', canal, ${INTERNO_SQL}, COALESCE(valor_pedido, 0), COALESCE(qtd_pedido, 0)
        FROM pedidos WHERE ped_emissao IS NOT NULL AND NOT ${FATURADO_SQL}
    ) x GROUP BY dia, evento, canal, interno`);
  return compacto(["dia", "evento", "canal", "interno", "pedidos", "valor", "qtd"],
    rows.map((r) => [r.dia, r.evento, r.canal, n(r.interno), n(r.pedidos), r2(r.valor), n(r.qtd)]), ["dia", "evento", "canal"]);
}

/** Faturado por dia da NF x uma dimensão (uf, segmento, representante). A
 * dimensão vai como índice numa lista (`d`) -- nomes longos repetidos em
 * cada dia inchavam o cubo (o dashboard expande de volta em expandeCubo). */
async function faturadoPor(coluna: string, alias: string, soB2B = false) {
  const [rows] = await pool.query<any[]>(`
    SELECT ${DIA_NF} AS dia, canal, ${INTERNO_SQL} AS interno, COALESCE(NULLIF(TRIM(${coluna}), ''), '(não informado)') AS ${alias},
      COUNT(*) AS pedidos, SUM(COALESCE(valor_pedido, 0)) AS valor
    FROM pedidos WHERE ${FATURADO_SQL} AND COALESCE(nf_emissao, ped_emissao) IS NOT NULL ${soB2B ? "AND canal = 'B2B'" : ""}
    GROUP BY dia, canal, interno, ${alias}`);
  return compacto(["dia", "canal", "interno", alias, "pedidos", "valor"],
    rows.map((r) => [r.dia, r.canal, n(r.interno), String(r[alias]), n(r.pedidos), r2(r.valor)]), ["dia", "canal", alias]);
}
export const cuboFinUf = () => faturadoPor("uf_entrega", "uf");
export const cuboFinSegmento = () => faturadoPor("segmento", "segmento");
export const cuboFinRepresentante = () => faturadoPor("representante", "representante", true);

/** Cargas expedidas (com romaneio) por transportadora: valor das mercadorias
 * transportadas, pedidos e volumes. */
export async function cuboFinTransportadoras() {
  const [rows] = await pool.query<any[]>(`
    SELECT DATE(dt_romaneio) AS dia, canal, ${INTERNO_SQL} AS interno,
      COALESCE(NULLIF(TRIM(transportadora), ''), '(sem transportadora)') AS transportadora,
      COUNT(*) AS pedidos, SUM(COALESCE(valor_pedido, 0)) AS valor, SUM(COALESCE(volume, 0)) AS volume
    FROM pedidos WHERE dt_romaneio IS NOT NULL
    GROUP BY dia, canal, interno, transportadora`);
  return compacto(["dia", "canal", "interno", "transportadora", "pedidos", "valor", "volume"],
    rows.map((r) => [r.dia, r.canal, n(r.interno), r.transportadora, n(r.pedidos), r2(r.valor), n(r.volume)]), ["dia", "canal", "transportadora"]);
}

/** Faturado B2B por dia x cliente (código; o B2C são consumidores de
 * marketplace, ficam fora do ranking). Os nomes vão à parte (`nomes`), uma
 * vez por cliente, para o cubo não repetir o nome em cada dia. */
export async function cuboFinClientes() {
  const [[rows], [nomes]] = await Promise.all([
    pool.query<any[]>(`
      SELECT ${DIA_NF} AS dia, canal, ${INTERNO_SQL} AS interno, cliente, COUNT(*) AS pedidos, SUM(COALESCE(valor_pedido, 0)) AS valor
      FROM pedidos WHERE ${FATURADO_SQL} AND canal = 'B2B' AND cliente IS NOT NULL AND COALESCE(nf_emissao, ped_emissao) IS NOT NULL
      GROUP BY dia, canal, interno, cliente`),
    pool.query<any[]>(`
      SELECT cliente, MAX(cliente_nome) AS nome FROM pedidos
      WHERE ${FATURADO_SQL} AND canal = 'B2B' AND cliente IS NOT NULL GROUP BY cliente`),
  ]);
  return {
    ...compacto(["dia", "canal", "interno", "cliente", "pedidos", "valor"],
      rows.map((r) => [r.dia, r.canal, n(r.interno), String(r.cliente), n(r.pedidos), r2(r.valor)]), ["dia", "canal"]),
    nomes: Object.fromEntries(nomes.map((r) => [String(r.cliente), String(r.nome ?? "").slice(0, 60)])),
  };
}

/** Valor das NFs de transferência da fábrica (BRG -> GLP), por dia. */
export async function cuboFinTransferencias() {
  const [rows] = await pool.query<any[]>(`
    SELECT data AS dia, COUNT(*) AS nfs, COUNT(valor_nf) AS com_valor, SUM(COALESCE(valor_nf, 0)) AS valor,
      SUM(COALESCE(qtd_paletes, 0)) AS paletes
    FROM recebimento_resumo
    WHERE data IS NOT NULL AND UPPER(origem) = 'BRG' AND UPPER(COALESCE(destino, 'GLP')) = 'GLP'
    GROUP BY dia`);
  return rows.map((r) => ({ dia: r.dia, nfs: n(r.nfs), com_valor: n(r.com_valor), valor: n(r.valor), paletes: n(r.paletes) }));
}

export async function cubosFinanceiro() {
  const [fin_eventos, fin_uf, fin_segmento, fin_representante, fin_transp, fin_clientes, fin_transf] = await Promise.all([
    cuboFinEventos(), cuboFinUf(), cuboFinSegmento(), cuboFinRepresentante(), cuboFinTransportadoras(), cuboFinClientes(), cuboFinTransferencias(),
  ]);
  const { nomes, ...clientes } = fin_clientes;
  return { fin_eventos, fin_uf, fin_segmento, fin_representante, fin_transp, fin_clientes: clientes, fin_clientes_nomes: nomes, fin_transf };
}
