/**
 * Resumo Mensal e Anual (página /resumo): os indicadores de todas as áreas
 * consolidados por mês, para apresentação à diretoria. Todas as somas usam
 * intervalos [início do mês, início do mês seguinte) -- funciona igual para
 * colunas DATE e DATETIME. As definições seguem as das abas do Controle Geral
 * (ver comentário de cada bloco); onde o resumo difere, está dito no README.
 */
import { pool } from "../db/pool.js";
import { median } from "./util.js";
import { lerConfig } from "./config.js";
import { FATOR_CAIXA_SQL, unidadesPorCaixaMedia } from "./caixas.js";
import { paletesEstimados, paletesPadraoPorProduto } from "./paletes.js";
import { primeiroNome, rotulosNomes } from "../nomes.js";
import { DIA_NF, FATURADO_SQL as FATURADO_FIN, INTERNO_SQL } from "./financeiro.js";
import { dadosDashboardContagens } from "./inventarioDashboard.js";
import { calcularContagens } from "./resumoContagens.js";

/** Primeiro mês do resumo (início do histórico oficial). */
export const INICIO_RESUMO = "2026-09";

const B2B = "canal = 'B2B' AND cliente IS NOT NULL AND cliente <> '' AND cliente <> '0'";
const FATURADO = "status_pedido IN ('FATURADO','FATURADO-PARCIAL')";
// Retirada na fábrica, motorista próprio e "não separar" não são transportadoras
// (mesma regra de NAO_TRANSP_RE no dashboard.html).
const EH_TRANSPORTADORA = "transportadora NOT REGEXP '^(RETIRA|NOSSO MOTORISTA|NAO SEPARAR)'";
const PRAZO_SQL = "CASE WHEN data_entrega_transp IS NOT NULL AND data_entrega_transp >= dt_romaneio THEN DATEDIFF(data_entrega_transp, dt_romaneio) END";
// Avarias no Resumo: só avaria física -- registros de VENCIDO (vencimento) ficam fora.
const SO_AVARIAS = "UPPER(COALESCE(obs, '')) NOT LIKE 'VENCID%'";
const MIN_PEDIDOS_PRAZO = 30; // abaixo disso a transportadora é "baixa amostra" (igual à aba B2B)

export interface MesRef { ano: number; mes: number }
const ym = (m: MesRef) => `${m.ano}-${String(m.mes).padStart(2, "0")}`;
const inicioDe = (m: MesRef) => `${ym(m)}-01`;
const proximo = (m: MesRef): MesRef => (m.mes === 12 ? { ano: m.ano + 1, mes: 1 } : { ano: m.ano, mes: m.mes + 1 });
const anterior = (m: MesRef): MesRef => (m.mes === 1 ? { ano: m.ano - 1, mes: 12 } : { ano: m.ano, mes: m.mes - 1 });
const parseYm = (s: string): MesRef => ({ ano: Number(s.slice(0, 4)), mes: Number(s.slice(5, 7)) });

function hoje(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const mesAtual = (): MesRef => parseYm(hoje());
const cmp = (a: MesRef, b: MesRef) => (a.ano - b.ano) * 12 + (a.mes - b.mes);

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeMes = (m: MesRef) => `${MESES[m.mes - 1]} de ${m.ano}`;

/** Meses disponíveis: de INICIO_RESUMO até o mês corrente, agrupados por ano. */
export function periodosResumo() {
  const ini = parseYm(INICIO_RESUMO);
  const fim = cmp(mesAtual(), ini) < 0 ? ini : mesAtual();
  const meses: (MesRef & { parcial: boolean })[] = [];
  for (let m = ini; cmp(m, fim) <= 0; m = proximo(m)) meses.push({ ...m, parcial: cmp(m, mesAtual()) === 0 });
  const anos = [...new Set(meses.map((m) => m.ano))].map((ano) => ({ ano, meses: meses.filter((m) => m.ano === ano) }));
  return { inicio: INICIO_RESUMO, atual: mesAtual(), anos };
}

export function mesValido(m: MesRef): boolean {
  if (!Number.isInteger(m.ano) || !Number.isInteger(m.mes) || m.mes < 1 || m.mes > 12) return false;
  return cmp(m, parseYm(INICIO_RESUMO)) >= 0 && cmp(m, mesAtual()) <= 0;
}

/* ------------------------------------------------------------------ */
/* Foto da armazenagem                                                  */
/* ------------------------------------------------------------------ */

/** Posições de picking: nível 1 dos corredores Z, A–G e do H até o túnel
 * (vaga 32). Não há coluna que marque picking na capacidade; ficam entre as
 * inoperantes (mesma regra do protótipo do gêmeo digital). */
const PICKING_SQL = "nivel = 1 AND inoperante = 1 AND (corredor IN ('Z','A','B','C','D','E','F','G') OR (corredor = 'H' AND vaga <= 32))";

/** Grava (ou regrava) a foto da armazenagem com a data do último envio de
 * armazenagem. Idempotente: chamada depois de cada upload e antes de montar o
 * resumo (cobre o estoque que já estava no banco antes desta função existir).
 * Também regrava a foto do dia que ainda não tem picking/corredores (034). */
export async function sincronizarFotoArmazenagem(): Promise<void> {
  const [[up]] = await pool.query<any[]>(
    `SELECT DATE_FORMAT(MAX(uploaded_at), '%Y-%m-%d') AS data, MAX(uploaded_at) AS quando FROM uploads
     WHERE status = 'ok' AND kind IN ('armazenagem_estoque', 'armazenagem_capacidade')`,
  );
  if (!up?.data) return;
  const [[foto]] = await pool.query<any[]>("SELECT gerada_em, corredores FROM armazenagem_fotos WHERE data = ?", [up.data]);
  if (foto && foto.corredores !== null && new Date(foto.gerada_em).getTime() >= new Date(up.quando).getTime()) return;

  const [[cap]] = await pool.query<any[]>(
    `SELECT COUNT(*) AS total, SUM(inoperante = 1) AS inoperantes, SUM(ocupado = 1 AND inoperante = 0) AS ocupadas,
       SUM(${PICKING_SQL}) AS picking FROM capacidade`,
  );
  // Ocupação por corredor = ocupadas ÷ operacionais (total − inoperantes), como no mapa do galpão.
  const [porCorredor] = await pool.query<any[]>(
    `SELECT corredor, COUNT(*) AS total, SUM(inoperante = 1) AS inoperantes, SUM(ocupado = 1 AND inoperante = 0) AS ocupadas
     FROM capacidade WHERE corredor IS NOT NULL AND corredor <> '' GROUP BY corredor ORDER BY corredor`,
  );
  const corredores = porCorredor.map((r) => ({
    corredor: String(r.corredor), total: Number(r.total), inoperantes: Number(r.inoperantes ?? 0), ocupadas: Number(r.ocupadas ?? 0),
  }));
  const [[est]] = await pool.query<any[]>(
    `SELECT COUNT(DISTINCT codigo_produto) AS skus, SUM(quantidade) AS unidades, COUNT(*) AS paletes,
       COUNT(DISTINCT CONCAT(codigo_produto, '|', COALESCE(lote, ''))) AS lotes,
       SUM(CASE WHEN data_validade IS NOT NULL AND data_validade < DATE_ADD(?, INTERVAL 90 DAY) THEN quantidade ELSE 0 END) AS vencendo,
       SUM(CASE WHEN origem = 'BLOQUEADOS' THEN quantidade ELSE 0 END) AS bloqueadas
     FROM estoque`,
    [up.data],
  );
  await pool.query(
    `REPLACE INTO armazenagem_fotos (data, posicoes_total, posicoes_inoperantes, posicoes_ocupadas, posicoes_picking, corredores,
       skus, unidades, paletes, lotes, unidades_vencendo_90d, unidades_bloqueadas) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [up.data, Number(cap?.total ?? 0), Number(cap?.inoperantes ?? 0), Number(cap?.ocupadas ?? 0), Number(cap?.picking ?? 0),
      JSON.stringify(corredores), Number(est?.skus ?? 0),
      Number(est?.unidades ?? 0), Number(est?.paletes ?? 0), Number(est?.lotes ?? 0), Number(est?.vencendo ?? 0), Number(est?.bloqueadas ?? 0)],
  );
}

/* ------------------------------------------------------------------ */
/* Série mensal: os números de cabeçalho de cada área, mês a mês         */
/* ------------------------------------------------------------------ */

export type Indicadores = Record<string, number | null>;

const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const razao = (a: number, b: number) => (b > 0 ? a / b : null);

/** Indicadores por mês no intervalo [desde, ate) (meses). */
export async function serieMensal(desde: MesRef, ate: MesRef): Promise<Map<string, Indicadores>> {
  const p = [inicioDe(desde), inicioDe(ate)];
  const cfg = await lerConfig();
  const [
    [pedidos], [ciclos], [novos], [[primeiroPedido]], [itensGer], [itensApont], [carretas], [resumoNf], [terceiros],
    [devol], [avarias], [movs], [invent], [transp], [prazos], [fotos],
    [finFat], [finPed], [finExp], [finTransf], contagensRaw,
  ] = await Promise.all([
    pool.query<any[]>(
      `SELECT DATE_FORMAT(ped_emissao, '%Y-%m') AS ym, COUNT(*) AS pedidos, SUM(canal = 'B2B') AS b2b, SUM(canal = 'B2C') AS b2c,
         SUM(COALESCE(qtd_pedido, 0)) AS unidades, SUM(${FATURADO}) AS faturados,
         SUM(${FATURADO} AND qtd_pedido > 0 AND qtd_entregue / qtd_pedido < 0.999) AS incompletos,
         COUNT(DISTINCT CASE WHEN ${B2B} THEN CONCAT(cliente, '|', COALESCE(loja, '')) END) AS clientes,
         SUM(CASE WHEN ${B2B} THEN COALESCE(valor_pedido, 0) ELSE 0 END) AS valor_b2b,
         SUM(${B2B} AND valor_pedido IS NOT NULL) AS b2b_com_valor, SUM(${B2B}) AS pedidos_b2b_cli,
         DATE_FORMAT(MAX(ped_emissao), '%Y-%m-%d') AS ate
       FROM pedidos WHERE ped_emissao >= ? AND ped_emissao < ? GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(ped_emissao, '%Y-%m') AS ym, ciclo_emissao_romaneio_dias AS c FROM pedidos
       WHERE ped_emissao >= ? AND ped_emissao < ? AND ciclo_emissao_romaneio_dias IS NOT NULL`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(primeiro, '%Y-%m') AS ym, COUNT(*) AS novos FROM (
         SELECT cliente, loja, MIN(ped_emissao) AS primeiro FROM pedidos WHERE ${B2B} GROUP BY cliente, loja) t
       WHERE primeiro >= ? AND primeiro < ? GROUP BY ym`, p),
    pool.query<any[]>(`SELECT DATE_FORMAT(MIN(ped_emissao), '%Y-%m') AS ym FROM pedidos WHERE ${B2B}`),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(data_geracao, '%Y-%m') AS ym, COUNT(*) AS linhas, SUM(COALESCE(qtd_liberada, 0)) AS un_liberadas,
         COUNT(DISTINCT pedido) AS pedidos_sep
       FROM itens_separacao WHERE data_geracao >= ? AND data_geracao < ? GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(dt_apontamet, '%Y-%m') AS ym, COUNT(DISTINCT conferente) AS conferentes,
         COUNT(DISTINCT CONCAT(conferente, '|', DATE(dt_apontamet))) AS conf_dias, SUM(COALESCE(qtd_apontada, 0)) AS un_apontadas,
         COUNT(*) AS linhas_apontadas, SUM(COALESCE(tempo_separacao_horas, 0)) AS tsep_soma, SUM(tempo_separacao_horas IS NOT NULL) AS tsep_n,
         SUM(CASE WHEN canal = 'B2B' THEN COALESCE(qtd_apontada, 0) ELSE 0 END) AS un_b2b,
         SUM(CASE WHEN canal = 'B2C' THEN COALESCE(qtd_apontada, 0) ELSE 0 END) AS un_b2c,
         SUM(canal = 'B2B') AS linhas_b2b, SUM(canal = 'B2C') AS linhas_b2c
       FROM itens_separacao WHERE conferente IS NOT NULL AND dt_apontamet >= ? AND dt_apontamet < ? GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(data, '%Y-%m') AS ym, COUNT(*) AS carretas, SUM(COALESCE(qtd_total, 0)) AS unidades, SUM(COALESCE(paletes, 0)) AS paletes
       FROM carretas WHERE data >= ? AND data < ? GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(data, '%Y-%m') AS ym, COUNT(*) AS nfs, SUM(valor_nf) AS valor, SUM(valor_nf IS NOT NULL) AS com_valor,
         COUNT(DISTINCT CASE WHEN UPPER(origem) = 'BRG' AND UPPER(COALESCE(destino, 'GLP')) = 'GLP'
           THEN CONCAT(data, '|', COALESCE(NULLIF(lacre, ''), CONCAT('nf-', nf))) END) AS carretas_fabrica
       FROM recebimento_resumo WHERE data >= ? AND data < ? GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(data_recebimento, '%Y-%m') AS ym, COUNT(DISTINCT nf) AS nfs, SUM(COALESCE(quantidade, 0)) AS unidades
       FROM recebimento_terceiros WHERE data_recebimento >= ? AND data_recebimento < ? GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(data_conferencia, '%Y-%m') AS ym, COUNT(*) AS linhas, SUM(COALESCE(quantidade_recebida, 0)) AS unidades,
         COUNT(DISTINCT cliente) AS clientes, SUM(CASE WHEN condicao = 'DESCARTE' THEN COALESCE(quantidade_recebida, 0) ELSE 0 END) AS descarte,
         SUM(ofensor = 'LOGISTICA') AS logistica
       FROM devolucoes WHERE data_conferencia >= ? AND data_conferencia < ? GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(data, '%Y-%m') AS ym, COUNT(*) AS registros, SUM(COALESCE(quantidade, 0)) AS unidades, COUNT(DISTINCT codigo) AS produtos
       FROM avarias WHERE data >= ? AND data < ? AND ${SO_AVARIAS} GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(data_valor, '%Y-%m') AS ym, COUNT(*) AS movimentacoes,
         SUM(CASE WHEN tipo_movimentacao = 'STOCKENTRY' THEN ABS(quantidade) ELSE 0 END) AS entradas,
         SUM(CASE WHEN tipo_movimentacao = 'STOCKOUT' THEN ABS(quantidade) ELSE 0 END) AS saidas,
         SUM(CASE WHEN tipo_movimentacao = 'TRANSFERLOCATION_OUT' THEN ABS(quantidade) ELSE 0 END) AS transf_un,
         SUM(tipo_movimentacao = 'STOCKENTRY') AS n_entradas, SUM(tipo_movimentacao = 'STOCKOUT') AS n_saidas,
         SUM(tipo_movimentacao = 'TRANSFERLOCATION_OUT') AS n_transf,
         COUNT(DISTINCT usuario) AS operadores, SUM(usuario IS NOT NULL) AS com_usuario,
         COUNT(DISTINCT CASE WHEN usuario IS NOT NULL THEN CONCAT(usuario, '|', data_valor) END) AS op_dias
       FROM movimentos WHERE data_valor >= ? AND data_valor < ? GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(data, '%Y-%m') AS ym, COUNT(*) AS auditorias, SUM(COALESCE(total, 0)) AS contados, SUM(COALESCE(divergencia, 0)) AS divergencias
       FROM inventario_ciclico WHERE data >= ? AND data < ? GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(dt_romaneio, '%Y-%m') AS ym, COUNT(*) AS pedidos, COUNT(DISTINCT transportadora) AS transportadoras
       FROM pedidos WHERE canal = 'B2B' AND transportadora IS NOT NULL AND ${EH_TRANSPORTADORA} AND dt_romaneio >= ? AND dt_romaneio < ? GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(dt_romaneio, '%Y-%m') AS ym, ${PRAZO_SQL} AS prazo FROM pedidos
       WHERE canal = 'B2B' AND transportadora IS NOT NULL AND ${EH_TRANSPORTADORA} AND dt_romaneio >= ? AND dt_romaneio < ?`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(data, '%Y-%m') AS ym, DATE_FORMAT(data, '%Y-%m-%d') AS data, posicoes_total, posicoes_inoperantes, posicoes_ocupadas,
         skus, unidades, paletes, lotes, unidades_vencendo_90d, unidades_bloqueadas
       FROM armazenagem_fotos WHERE data >= ? AND data < ? ORDER BY data`, p),
    // Financeiro: mesmas definições da aba Financeiro (financeiro.ts) --
    // faturado pela data da NF, emitido/carteira a faturar pela emissão,
    // cargas expedidas pelo romaneio; intercompany (BRG) incluído, como lá.
    pool.query<any[]>(
      `SELECT DATE_FORMAT(${DIA_NF}, '%Y-%m') AS ym, COUNT(*) AS n, SUM(valor_pedido IS NOT NULL) AS com_valor,
         SUM(COALESCE(valor_pedido, 0)) AS valor,
         SUM(CASE WHEN canal = 'B2B' THEN COALESCE(valor_pedido, 0) ELSE 0 END) AS b2b,
         SUM(CASE WHEN canal = 'B2C' THEN COALESCE(valor_pedido, 0) ELSE 0 END) AS b2c,
         SUM(CASE WHEN ${INTERNO_SQL} THEN COALESCE(valor_pedido, 0) ELSE 0 END) AS interno,
         COUNT(DISTINCT CASE WHEN canal = 'B2B' AND cliente IS NOT NULL THEN cliente END) AS clientes
       FROM pedidos WHERE ${FATURADO_FIN} AND ${DIA_NF} >= ? AND ${DIA_NF} < ? GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(ped_emissao, '%Y-%m') AS ym, COUNT(*) AS n, SUM(valor_pedido IS NOT NULL) AS com_valor,
         SUM(COALESCE(valor_pedido, 0)) AS emitido, SUM(CASE WHEN NOT (${FATURADO_FIN}) THEN COALESCE(valor_pedido, 0) ELSE 0 END) AS aberto,
         SUM(NOT (${FATURADO_FIN})) AS aberto_n
       FROM pedidos WHERE ped_emissao >= ? AND ped_emissao < ? GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(dt_romaneio, '%Y-%m') AS ym, COUNT(*) AS n, SUM(valor_pedido IS NOT NULL) AS com_valor, SUM(COALESCE(valor_pedido, 0)) AS valor
       FROM pedidos WHERE dt_romaneio >= ? AND dt_romaneio < ? GROUP BY ym`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(data, '%Y-%m') AS ym, COUNT(*) AS nfs, SUM(valor_nf IS NOT NULL) AS com_valor, SUM(COALESCE(valor_nf, 0)) AS valor
       FROM recebimento_resumo WHERE data >= ? AND data < ? AND UPPER(origem) = 'BRG' AND UPPER(COALESCE(destino, 'GLP')) = 'GLP' GROUP BY ym`, p),
    // Contagens de inventário (fichas da aba Contagem): contas em resumoContagens.ts
    dadosDashboardContagens(),
  ]);

  const out = new Map<string, Indicadores>();
  for (let m = desde; cmp(m, ate) < 0; m = proximo(m)) out.set(ym(m), {});
  const set = (k: string, campos: Indicadores) => { const o = out.get(k); if (o) Object.assign(o, campos); };
  const porMes = <T,>(rows: T[], f: (r: T) => string) => { const m = new Map<string, T[]>(); for (const r of rows) { const k = f(r); m.set(k, [...(m.get(k) ?? []), r]); } return m; };

  for (const r of pedidos) {
    const b2bCli = n(r.pedidos_b2b_cli), comValor = n(r.b2b_com_valor);
    set(r.ym, {
      pedidos: n(r.pedidos), pedidos_b2b: n(r.b2b), pedidos_b2c: n(r.b2c), unidades_pedidas: n(r.unidades),
      faturados: n(r.faturados), pct_faturados: razao(n(r.faturados), n(r.pedidos)),
      incompletos: n(r.incompletos), pct_incompletos: razao(n(r.incompletos), n(r.faturados)),
      clientes_b2b: n(r.clientes), pct_b2b: razao(n(r.b2b), n(r.pedidos)),
      // Valor só conta se a maioria dos pedidos B2B tiver PED.VALOR (coluna nova em 2026-10).
      valor_b2b: comValor >= b2bCli * 0.5 && comValor > 0 ? n(r.valor_b2b) : null,
      ticket_medio_b2b: comValor >= b2bCli * 0.5 && comValor > 0 ? n(r.valor_b2b) / comValor : null,
      ate_dia: Number(String(r.ate ?? "").slice(8, 10)) || null,
    });
  }
  for (const [k, rs] of porMes(ciclos, (r: any) => r.ym)) set(k, { ciclo_emissao_romaneio_mediana: median(rs.map((r: any) => Number(r.c))) });
  for (const r of novos) set(r.ym, { clientes_novos: r.ym === primeiroPedido?.ym ? null : n(r.novos) });
  for (const r of itensGer) set(r.ym, { linhas_separadas: n(r.linhas), unidades_liberadas: n(r.un_liberadas) });
  for (const r of itensApont) {
    set(r.ym, {
      conferentes: n(r.conferentes), unidades_apontadas: n(r.un_apontadas), linhas_apontadas: n(r.linhas_apontadas),
      conferente_dias: n(r.conf_dias), un_por_conferente_dia: razao(n(r.un_apontadas), n(r.conf_dias)),
      tempo_medio_separacao_h: razao(n(r.tsep_soma), n(r.tsep_n)),
      unidades_apontadas_b2b: n(r.un_b2b), unidades_apontadas_b2c: n(r.un_b2c),
      linhas_apontadas_b2b: n(r.linhas_b2b), linhas_apontadas_b2c: n(r.linhas_b2c),
    });
  }
  for (const r of carretas) set(r.ym, { carretas_transf: n(r.carretas), unidades_transf: n(r.unidades), paletes_transf: n(r.paletes) });
  for (const r of resumoNf) {
    const carr = n(r.carretas_fabrica);
    set(r.ym, {
      nfs_transf: n(r.nfs), valor_transf: n(r.com_valor) ? n(r.valor) : null,
      carretas_fabrica: carr, km_fabrica: carr * Number(cfg.km_fabrica_cd ?? 0) * 2,
    });
  }
  for (const r of terceiros) set(r.ym, { nfs_terceiros: n(r.nfs), unidades_terceiros: n(r.unidades) });
  for (const r of devol) {
    set(r.ym, {
      devol_linhas: n(r.linhas), devol_unidades: n(r.unidades), devol_clientes: n(r.clientes),
      taxa_descarte: razao(n(r.descarte), n(r.unidades)), pct_ofensor_logistica: razao(n(r.logistica), n(r.linhas)),
    });
  }
  for (const r of avarias) set(r.ym, { avarias_registros: n(r.registros), avarias_unidades: n(r.unidades), avarias_produtos: n(r.produtos) });
  // Movimentação (WMS): movimentacoes = registros, como na aba Movimentação
  // (cada transferência de endereço gera 2: TRANSFERLOCATION_OUT + _ENTRY);
  // transferências contadas uma vez pela saída. Produtividade = registros
  // com operador ÷ operador-dias.
  for (const r of movs) {
    set(r.ym, {
      movimentacoes: n(r.movimentacoes), mov_entradas: n(r.entradas), mov_saidas: n(r.saidas), mov_transf_un: n(r.transf_un),
      mov_n_entradas: n(r.n_entradas), mov_n_saidas: n(r.n_saidas), mov_n_transf: n(r.n_transf),
      mov_operadores: n(r.operadores), mov_com_operador: n(r.com_usuario), mov_operador_dias: n(r.op_dias),
      mov_por_operador_dia: razao(n(r.com_usuario), n(r.op_dias)),
    });
  }
  for (const r of invent) {
    set(r.ym, { inventario_auditorias: n(r.auditorias), inventario_acuracia: n(r.contados) > 0 ? 1 - n(r.divergencias) / n(r.contados) : null });
  }
  for (const r of transp) set(r.ym, { despachados_b2b: n(r.pedidos), transportadoras: n(r.transportadoras) });
  for (const [k, rs] of porMes(prazos, (r: any) => r.ym)) {
    const vals = rs.map((r: any) => r.prazo).filter((v: any) => v !== null && v !== undefined).map(Number);
    set(k, { prazo_entrega_mediana: median(vals), cobertura_prazo: razao(vals.length, rs.length) });
  }
  // Última foto de cada mês.
  for (const f of fotos) {
    const operacionais = n(f.posicoes_total) - n(f.posicoes_inoperantes);
    set(f.ym, {
      ocupacao: razao(n(f.posicoes_ocupadas), operacionais), posicoes_ocupadas: n(f.posicoes_ocupadas), posicoes_operacionais: operacionais,
      skus: n(f.skus), estoque_unidades: n(f.unidades), paletes: n(f.paletes), lotes: n(f.lotes),
      vencendo_90d: n(f.unidades_vencendo_90d), bloqueadas: n(f.unidades_bloqueadas),
      foto_dia: Number(String(f.data).slice(8, 10)),
    });
  }
  // Valor em R$ só conta no mês em que a maioria dos pedidos traz VALOR.PEDIDO (coluna nova em 2026-10).
  const comValor = (r: any) => n(r.com_valor) > 0 && n(r.com_valor) >= n(r.n) * 0.5;
  for (const r of finFat) {
    if (!comValor(r)) continue;
    set(r.ym, {
      fin_faturado: n(r.valor), fin_faturados_n: n(r.n), fin_faturado_b2b: n(r.b2b), fin_faturado_b2c: n(r.b2c),
      fin_ticket: razao(n(r.valor), n(r.n)), fin_interno: n(r.interno), fin_pct_interno: razao(n(r.interno), n(r.valor)),
      fin_clientes_faturados: n(r.clientes),
    });
  }
  for (const r of finPed) if (comValor(r)) set(r.ym, { fin_emitido: n(r.emitido), fin_aberto: n(r.aberto), fin_aberto_n: n(r.aberto_n) });
  for (const r of finExp) if (comValor(r)) set(r.ym, { fin_expedido: n(r.valor), fin_expedido_n: n(r.n) });
  for (const r of finTransf) if (n(r.com_valor) > 0) set(r.ym, { fin_transf_valor: n(r.valor), fin_transf_nfs: n(r.nfs) });
  for (let m = desde; cmp(m, ate) < 0; m = proximo(m)) {
    const k = calcularContagens(contagensRaw, inicioDe(m), inicioDe(proximo(m))).resumo;
    if (!k.fichas) continue;
    set(ym(m), {
      inv_fichas: k.fichas, inv_finalizadas: k.finalizadas, inv_abertas: k.abertas, inv_posicoes: k.posicoes, inv_posicoes_completas: k.posicoes_completas,
      inv_paletes: k.paletes, inv_paletes_contados: k.paletes_contados, inv_paletes_divergentes: k.paletes_divergentes, inv_acuracidade: k.acuracidade,
      inv_dif_paletes: k.paletes_contados ? k.dif_paletes : null, inv_falta: k.falta, inv_sobra: k.sobra, inv_unidades: k.unidades,
      inv_picking: k.picking, inv_granel: k.granel, inv_conferentes: k.conferentes, inv_minutos: k.minutos, inv_fichas_com_tempo: k.fichas_com_tempo,
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Recebimento por dia: unidades, volumes (caixas) e paletes            */
/* ------------------------------------------------------------------ */

/** Mesmas regras da aba Recebimento e do Ritmo › Recebimento Total:
 * - fábrica (carretas): unidades = QTD total, paletes = paletes da carreta;
 *   caixas pelos itens da NF (Qtd.Embalag., ver caixas.ts);
 * - terceiros: unidades = QUANTIDADE; caixas idem; paletes ESTIMADOS pelo
 *   palete padrão de cada produto (ver paletes.ts) -- a planilha não traz.
 * Produto sem fator de caixa vira caixa pela média un/cx do mês (≈). */
async function recebimentoPorDia(p: string[], dias: string[]) {
  const [[fab], [fabCx], [ter], [terProd], padrao] = await Promise.all([
    pool.query<any[]>(
      `SELECT DATE_FORMAT(data, '%Y-%m-%d') AS dia, SUM(COALESCE(qtd_total, 0)) AS un, SUM(COALESCE(paletes, 0)) AS pal, COUNT(*) AS carretas
       FROM carretas WHERE data >= ? AND data < ? GROUP BY dia`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(c.data, '%Y-%m-%d') AS dia,
         SUM(CASE WHEN f.fator IS NOT NULL THEN i.qtd_receb ELSE 0 END) AS un_cf,
         SUM(CASE WHEN f.fator IS NOT NULL THEN (i.qtd_receb * 1e0) / f.fator ELSE 0 END) AS cx_cf,
         SUM(CASE WHEN f.fator IS NULL THEN i.qtd_receb ELSE 0 END) AS un_sf
       FROM recebimento_itens i JOIN carretas c ON c.nf = i.nf
       LEFT JOIN (${FATOR_CAIXA_SQL}) f ON f.codigo = i.codigo
       WHERE c.data >= ? AND c.data < ? GROUP BY dia`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(t.data_recebimento, '%Y-%m-%d') AS dia, SUM(COALESCE(t.quantidade, 0)) AS un, COUNT(DISTINCT t.nf) AS nfs,
         SUM(CASE WHEN f.fator IS NOT NULL THEN COALESCE(t.quantidade, 0) ELSE 0 END) AS un_cf,
         SUM(CASE WHEN f.fator IS NOT NULL THEN (COALESCE(t.quantidade, 0) * 1e0) / f.fator ELSE 0 END) AS cx_cf,
         SUM(CASE WHEN f.fator IS NULL THEN COALESCE(t.quantidade, 0) ELSE 0 END) AS un_sf
       FROM recebimento_terceiros t LEFT JOIN (${FATOR_CAIXA_SQL}) f ON f.codigo = UPPER(REPLACE(t.codigo, ' ', ''))
       WHERE t.data_recebimento >= ? AND t.data_recebimento < ? GROUP BY dia`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(data_recebimento, '%Y-%m-%d') AS dia, nf, UPPER(REPLACE(codigo, ' ', '')) AS codigo, SUM(COALESCE(quantidade, 0)) AS qtd
       FROM recebimento_terceiros WHERE data_recebimento >= ? AND data_recebimento < ? AND nf IS NOT NULL
       GROUP BY dia, nf, codigo`, p),
    paletesPadraoPorProduto(),
  ]);
  const media = (rows: any[]) => unidadesPorCaixaMedia(rows.reduce((s, r) => s + n(r.un_cf), 0), rows.reduce((s, r) => s + n(r.cx_cf), 0));
  const caixas = (r: any, m: number | null) => n(r.cx_cf) + (n(r.un_sf) > 0 && m ? n(r.un_sf) / m : 0);
  const mFab = media(fabCx), mTer = media(ter);
  const palTer = new Map<string, number>();
  let unSemPalete = 0, unTer = 0;
  for (const r of terProd) {
    const pal = paletesEstimados(n(r.qtd), padrao.get(r.codigo));
    unTer += n(r.qtd);
    if (pal === null) unSemPalete += n(r.qtd); else palTer.set(r.dia, (palTer.get(r.dia) ?? 0) + pal);
  }
  const porDia = <T,>(rows: T[], f: (r: T) => string) => new Map(rows.map((r) => [f(r), r]));
  const F = porDia(fab, (r: any) => r.dia), FC = porDia(fabCx, (r: any) => r.dia), T = porDia(ter, (r: any) => r.dia);
  const linhas = dias.map((dia) => {
    const f = F.get(dia) as any, fc = FC.get(dia) as any, t = T.get(dia) as any;
    const fab_un = n(f?.un), fab_pal = n(f?.pal), fab_cx = fc ? caixas(fc, mFab) : 0;
    const ter_un = n(t?.un), ter_cx = t ? caixas(t, mTer) : 0, ter_pal = palTer.get(dia) ?? 0;
    return {
      dia, carretas: n(f?.carretas), nfs_terceiros: n(t?.nfs),
      fab_un, fab_cx: Math.round(fab_cx), fab_pal, ter_un, ter_cx: Math.round(ter_cx), ter_pal,
      un: fab_un + ter_un, cx: Math.round(fab_cx + ter_cx), pal: fab_pal + ter_pal,
    };
  });
  const semFatorFab = fabCx.reduce((s, r) => s + n(r.un_sf), 0), semFatorTer = ter.reduce((s, r) => s + n(r.un_sf), 0);
  return {
    dias: linhas,
    // Quanto do total é estimativa (para a nota da tela).
    caixas_estimadas: semFatorFab + semFatorTer > 0,
    cobertura_paletes_terceiros: unTer > 0 ? 1 - unSemPalete / unTer : null,
  };
}

/* ------------------------------------------------------------------ */
/* Detalhes de um mês (séries diárias e rankings)                       */
/* ------------------------------------------------------------------ */

const ate5 = <T,>(a: T[], k = 5) => a.slice(0, k);

async function detalhesDoMes(m: MesRef) {
  const p = [inicioDe(m), inicioDe(proximo(m))];
  const [
    [pedDia], [recDia], [terDia], [devDia], [prodTop], [confTop], [motivos], [ofensores], [devCli], [avMot], [avProd],
    [transpTop], [prazosT], [cliTop], [sepDia], [avDia], [porUf], [terEmp], [terTransp], [canais],
    [movOp], [movDia], [movHora], [movTipo], [finDia], [finCli], [finUf], [finTransp], contagensRaw,
  ] = await Promise.all([
    pool.query<any[]>(`SELECT DATE_FORMAT(ped_emissao, '%Y-%m-%d') AS dia, COUNT(*) AS v FROM pedidos WHERE ped_emissao >= ? AND ped_emissao < ? GROUP BY dia ORDER BY dia`, p),
    pool.query<any[]>(`SELECT DATE_FORMAT(data, '%Y-%m-%d') AS dia, SUM(COALESCE(qtd_total, 0)) AS v FROM carretas WHERE data >= ? AND data < ? GROUP BY dia`, p),
    pool.query<any[]>(`SELECT DATE_FORMAT(data_recebimento, '%Y-%m-%d') AS dia, SUM(COALESCE(quantidade, 0)) AS v FROM recebimento_terceiros WHERE data_recebimento >= ? AND data_recebimento < ? GROUP BY dia`, p),
    pool.query<any[]>(`SELECT DATE_FORMAT(data_conferencia, '%Y-%m-%d') AS dia, SUM(COALESCE(quantidade_recebida, 0)) AS v FROM devolucoes WHERE data_conferencia >= ? AND data_conferencia < ? GROUP BY dia ORDER BY dia`, p),
    pool.query<any[]>(
      `SELECT produto AS codigo, MAX(desc_prod) AS descricao, SUM(COALESCE(qtd_liberada, 0)) AS v FROM itens_separacao
       WHERE data_geracao >= ? AND data_geracao < ? AND produto IS NOT NULL GROUP BY produto ORDER BY v DESC, codigo LIMIT 5`, p),
    pool.query<any[]>(
      `SELECT conferente AS nome, SUM(COALESCE(qtd_apontada, 0)) AS v, COUNT(DISTINCT DATE(dt_apontamet)) AS dias,
         SUM(CASE WHEN canal = 'B2B' THEN COALESCE(qtd_apontada, 0) ELSE 0 END) AS b2b,
         SUM(CASE WHEN canal = 'B2C' THEN COALESCE(qtd_apontada, 0) ELSE 0 END) AS b2c FROM itens_separacao
       WHERE conferente IS NOT NULL AND dt_apontamet >= ? AND dt_apontamet < ? GROUP BY conferente ORDER BY v DESC, nome LIMIT 8`, p),
    pool.query<any[]>(
      `SELECT COALESCE(NULLIF(motivo, ''), '(sem motivo)') AS nome, COUNT(*) AS linhas, SUM(COALESCE(quantidade_recebida, 0)) AS v FROM devolucoes
       WHERE data_conferencia >= ? AND data_conferencia < ? GROUP BY nome ORDER BY linhas DESC, v DESC, nome LIMIT 5`, p),
    pool.query<any[]>(
      `SELECT COALESCE(NULLIF(ofensor, ''), '(sem ofensor)') AS nome, COUNT(*) AS linhas FROM devolucoes
       WHERE data_conferencia >= ? AND data_conferencia < ? GROUP BY nome ORDER BY linhas DESC, nome`, p),
    pool.query<any[]>(
      `SELECT cliente AS nome, COUNT(*) AS linhas, SUM(COALESCE(quantidade_recebida, 0)) AS v FROM devolucoes
       WHERE data_conferencia >= ? AND data_conferencia < ? AND cliente IS NOT NULL AND cliente <> '' GROUP BY cliente ORDER BY v DESC, linhas DESC, nome LIMIT 5`, p),
    pool.query<any[]>(
      `SELECT COALESCE(NULLIF(obs, ''), '(sem motivo)') AS nome, COUNT(*) AS registros, SUM(COALESCE(quantidade, 0)) AS v FROM avarias
       WHERE data >= ? AND data < ? AND ${SO_AVARIAS} GROUP BY nome ORDER BY v DESC, registros DESC, nome LIMIT 5`, p),
    pool.query<any[]>(
      `SELECT codigo, MAX(descricao) AS descricao, SUM(COALESCE(quantidade, 0)) AS v FROM avarias
       WHERE data >= ? AND data < ? AND ${SO_AVARIAS} GROUP BY codigo ORDER BY v DESC, codigo LIMIT 5`, p),
    pool.query<any[]>(
      `SELECT transportadora AS nome, COUNT(*) AS pedidos FROM pedidos
       WHERE canal = 'B2B' AND transportadora IS NOT NULL AND ${EH_TRANSPORTADORA} AND dt_romaneio >= ? AND dt_romaneio < ?
       GROUP BY transportadora ORDER BY pedidos DESC, nome LIMIT 6`, p),
    pool.query<any[]>(
      `SELECT transportadora AS nome, UPPER(COALESCE(uf_entrega, '')) AS uf, ${PRAZO_SQL} AS prazo FROM pedidos
       WHERE canal = 'B2B' AND transportadora IS NOT NULL AND ${EH_TRANSPORTADORA} AND dt_romaneio >= ? AND dt_romaneio < ?`, p),
    pool.query<any[]>(
      `SELECT cliente, COALESCE(loja, '') AS loja, MAX(cliente_nome) AS nome, COUNT(*) AS pedidos, SUM(COALESCE(qtd_pedido, 0)) AS unidades,
         SUM(valor_pedido) AS valor FROM pedidos
       WHERE ${B2B} AND ped_emissao >= ? AND ped_emissao < ? GROUP BY cliente, loja ORDER BY valor DESC, pedidos DESC, cliente, loja LIMIT 5`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(dt_apontamet, '%Y-%m-%d') AS dia, SUM(COALESCE(qtd_apontada, 0)) AS v,
         SUM(CASE WHEN canal = 'B2B' THEN COALESCE(qtd_apontada, 0) ELSE 0 END) AS b2b,
         SUM(CASE WHEN canal = 'B2C' THEN COALESCE(qtd_apontada, 0) ELSE 0 END) AS b2c FROM itens_separacao
       WHERE conferente IS NOT NULL AND dt_apontamet >= ? AND dt_apontamet < ? GROUP BY dia`, p),
    pool.query<any[]>(`SELECT DATE_FORMAT(data, '%Y-%m-%d') AS dia, SUM(COALESCE(quantidade, 0)) AS v FROM avarias WHERE data >= ? AND data < ? AND ${SO_AVARIAS} GROUP BY dia`, p),
    pool.query<any[]>(
      `SELECT UPPER(uf_entrega) AS uf, COUNT(*) AS pedidos, SUM(canal = 'B2B') AS b2b,
         COUNT(DISTINCT CASE WHEN ${B2B} THEN CONCAT(cliente, '|', COALESCE(loja, '')) END) AS clientes
       FROM pedidos WHERE ped_emissao >= ? AND ped_emissao < ? AND uf_entrega IS NOT NULL AND uf_entrega <> '' GROUP BY uf`, p),
    pool.query<any[]>(
      `SELECT COALESCE(NULLIF(empresa, ''), '(sem empresa)') AS nome, COUNT(DISTINCT nf) AS nfs, SUM(COALESCE(quantidade, 0)) AS v
       FROM recebimento_terceiros WHERE data_recebimento >= ? AND data_recebimento < ? GROUP BY nome ORDER BY v DESC, nfs DESC, nome LIMIT 5`, p),
    pool.query<any[]>(
      `SELECT COALESCE(NULLIF(transportadora, ''), '(sem transportadora)') AS nome, COUNT(DISTINCT nf) AS nfs, SUM(COALESCE(quantidade, 0)) AS v
       FROM recebimento_terceiros WHERE data_recebimento >= ? AND data_recebimento < ? GROUP BY nome ORDER BY nfs DESC, v DESC, nome LIMIT 5`, p),
    // Mesma tabela "BASE B2B / BASE B2C -> canal de venda (ORIGEM PV)" da aba Expedição.
    pool.query<any[]>(
      `SELECT COALESCE(canal, 'Canal não identificado') AS base, COALESCE(NULLIF(origem_pv, ''), 'Origem não informada') AS origem, COUNT(*) AS pedidos
       FROM pedidos WHERE ped_emissao >= ? AND ped_emissao < ? GROUP BY base, origem`, p),
    // Movimentação (WMS) -- operadores pelo usuário do registro; nome sem o domínio do e-mail.
    pool.query<any[]>(
      `SELECT usuario AS nome, COUNT(*) AS v, COUNT(DISTINCT data_valor) AS dias,
         SUM(tipo_movimentacao = 'STOCKENTRY') AS ent, SUM(tipo_movimentacao = 'STOCKOUT') AS sai,
         SUM(tipo_movimentacao = 'TRANSFERLOCATION_OUT') AS transf
       FROM movimentos WHERE usuario IS NOT NULL AND data_valor >= ? AND data_valor < ?
       GROUP BY usuario ORDER BY v DESC, nome LIMIT 8`, p),
    pool.query<any[]>(
      `SELECT DATE_FORMAT(data_valor, '%Y-%m-%d') AS dia, COUNT(*) AS v, SUM(tipo_movimentacao = 'STOCKENTRY') AS ent,
         SUM(tipo_movimentacao = 'STOCKOUT') AS sai, SUM(tipo_movimentacao = 'TRANSFERLOCATION_OUT') AS transf,
         COUNT(DISTINCT usuario) AS operadores
       FROM movimentos WHERE data_valor >= ? AND data_valor < ? GROUP BY dia`, p),
    pool.query<any[]>(
      `SELECT HOUR(data_criacao) AS hora, COUNT(*) AS v FROM movimentos
       WHERE data_valor >= ? AND data_valor < ? AND data_criacao IS NOT NULL GROUP BY hora ORDER BY hora`, p),
    pool.query<any[]>(
      `SELECT COALESCE(tipo_movimentacao, '?') AS tipo, COUNT(*) AS registros, SUM(ABS(COALESCE(quantidade, 0))) AS un
       FROM movimentos WHERE data_valor >= ? AND data_valor < ? GROUP BY tipo ORDER BY registros DESC, tipo`, p),
    // Financeiro (definições da aba Financeiro; intercompany incluído)
    pool.query<any[]>(
      `SELECT DATE_FORMAT(${DIA_NF}, '%Y-%m-%d') AS dia, SUM(CASE WHEN canal = 'B2B' THEN COALESCE(valor_pedido, 0) ELSE 0 END) AS b2b,
         SUM(CASE WHEN canal = 'B2C' THEN COALESCE(valor_pedido, 0) ELSE 0 END) AS b2c
       FROM pedidos WHERE ${FATURADO_FIN} AND ${DIA_NF} >= ? AND ${DIA_NF} < ? GROUP BY dia`, p),
    pool.query<any[]>(
      `SELECT cliente, MAX(cliente_nome) AS nome, MAX(${INTERNO_SQL}) AS interno, COUNT(*) AS pedidos, SUM(COALESCE(valor_pedido, 0)) AS valor
       FROM pedidos WHERE ${FATURADO_FIN} AND canal = 'B2B' AND cliente IS NOT NULL AND ${DIA_NF} >= ? AND ${DIA_NF} < ?
       GROUP BY cliente ORDER BY valor DESC, cliente LIMIT 5`, p),
    pool.query<any[]>(
      `SELECT UPPER(TRIM(uf_entrega)) AS uf, COUNT(*) AS pedidos, SUM(COALESCE(valor_pedido, 0)) AS valor
       FROM pedidos WHERE ${FATURADO_FIN} AND uf_entrega IS NOT NULL AND TRIM(uf_entrega) <> '' AND ${DIA_NF} >= ? AND ${DIA_NF} < ? GROUP BY uf`, p),
    pool.query<any[]>(
      `SELECT COALESCE(NULLIF(TRIM(transportadora), ''), '(sem transportadora)') AS nome, COUNT(*) AS pedidos, SUM(COALESCE(valor_pedido, 0)) AS valor
       FROM pedidos WHERE dt_romaneio >= ? AND dt_romaneio < ? GROUP BY nome ORDER BY valor DESC, nome LIMIT 5`, p),
    dadosDashboardContagens(),
  ]);

  // Série diária completa do mês (dias sem registro = 0) até hoje.
  const dias: string[] = [];
  const fimMes = cmp(m, mesAtual()) === 0 ? hoje() : null;
  for (let d = new Date(`${inicioDe(m)}T12:00:00`); d.getMonth() + 1 === m.mes; d.setDate(d.getDate() + 1)) {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (fimMes && iso > fimMes) break;
    dias.push(iso);
  }
  const serie = (...fontes: any[][]) => {
    const tot = new Map<string, number>();
    for (const rows of fontes) for (const r of rows) tot.set(r.dia, (tot.get(r.dia) ?? 0) + n(r.v));
    return dias.map((dia) => ({ dia, v: tot.get(dia) ?? 0 }));
  };

  const receb = await recebimentoPorDia(p, dias);
  const prazoPorT = new Map<string, number[]>();
  const prazoPorUf = new Map<string, { pedidos: number; prazos: number[] }>();
  for (const r of prazosT) {
    const u = prazoPorUf.get(r.uf) ?? { pedidos: 0, prazos: [] };
    u.pedidos += 1;
    if (r.prazo !== null && r.prazo !== undefined) {
      prazoPorT.set(r.nome, [...(prazoPorT.get(r.nome) ?? []), Number(r.prazo)]);
      u.prazos.push(Number(r.prazo));
    }
    if (r.uf) prazoPorUf.set(r.uf, u);
  }
  const totalOfensor = ofensores.reduce((s: number, r: any) => s + n(r.linhas), 0);
  const nomesConf = rotulosNomes(confTop.map((r: any) => r.nome)); // conferentes pelo primeiro nome (server/nomes.ts)
  return {
    diario: {
      pedidos: serie(pedDia),
      recebimento: serie(recDia, terDia),
      devolucao: serie(devDia),
      separacao: serie(sepDia),
      avarias: serie(avDia),
    },
    // Unidades separadas por dia e canal (painel Conferentes).
    separacao_canal: (() => {
      const m = new Map(sepDia.map((r: any) => [r.dia, r]));
      return dias.map((dia) => ({ dia, b2b: n((m.get(dia) as any)?.b2b), b2c: n((m.get(dia) as any)?.b2c) }));
    })(),
    // Por UF de entrega: pedidos/clientes pela emissão; prazo B2B pelo romaneio (mediana só com 10+ pedidos com data).
    ufs: porUf.map((r) => {
      const pz = prazoPorUf.get(r.uf);
      return {
        uf: r.uf, pedidos: n(r.pedidos), b2b: n(r.b2b), clientes: n(r.clientes),
        prazo_mediana: pz && pz.prazos.length >= 10 ? median(pz.prazos) : null, com_prazo: pz?.prazos.length ?? 0,
      };
    }),
    recebimento_dia: receb,
    movimentacao: movimentacaoDoMes(dias, movOp, movDia, movHora, movTipo),
    financeiro: (() => {
      const D = new Map(finDia.map((r: any) => [r.dia, r]));
      return {
        dias: dias.map((dia) => { const r = D.get(dia) as any; return { dia, b2b: n(r?.b2b), b2c: n(r?.b2c) }; }),
        clientes: finCli.map((r) => ({ nome: String(r.nome ?? `Cliente ${r.cliente}`).slice(0, 60), codigo: String(r.cliente), pedidos: n(r.pedidos), valor: n(r.valor), interno: n(r.interno) > 0 })),
        ufs: finUf.map((r) => ({ uf: String(r.uf), pedidos: n(r.pedidos), valor: n(r.valor) })),
        transportadoras: finTransp.map((r) => ({ nome: String(r.nome), pedidos: n(r.pedidos), valor: n(r.valor) })),
      };
    })(),
    inventario: (() => {
      const k = calcularContagens(contagensRaw, p[0]!, p[1]!);
      return {
        dias: dias.map((dia) => ({ dia, ok: k.por_dia.get(dia)?.ok ?? 0, div: k.por_dia.get(dia)?.div ?? 0 })),
        conferentes: k.conferentes.slice(0, 8),
        produtos: k.produtos.filter((x) => x.paletes_contados > 0).slice(0, 5),
        fichas: k.fichas,
      };
    })(),
    canais: canais.map((r) => ({ base: String(r.base), origem: String(r.origem), pedidos: n(r.pedidos) })),
    terceiros_empresas: terEmp.map((r) => ({ nome: r.nome, nfs: n(r.nfs), v: n(r.v) })),
    terceiros_transportadoras: terTransp.map((r) => ({ nome: r.nome, nfs: n(r.nfs), v: n(r.v) })),
    produtos_expedidos: prodTop.map((r) => ({ nome: `${r.codigo} · ${r.descricao ?? ""}`.trim(), v: n(r.v) })),
    conferentes: confTop.map((r) => ({ nome: nomesConf[r.nome] ?? primeiroNome(r.nome), v: n(r.v), b2b: n(r.b2b), b2c: n(r.b2c), dias: n(r.dias), por_dia: razao(n(r.v), n(r.dias)) })),
    devolucao_motivos: motivos.map((r) => ({ nome: r.nome, linhas: n(r.linhas), v: n(r.v) })),
    devolucao_ofensores: ofensores.map((r) => ({ nome: r.nome, linhas: n(r.linhas), pct: razao(n(r.linhas), totalOfensor) })),
    devolucao_clientes: devCli.map((r) => ({ nome: r.nome, linhas: n(r.linhas), v: n(r.v) })),
    avarias_motivos: avMot.map((r) => ({ nome: r.nome, registros: n(r.registros), v: n(r.v) })),
    avarias_produtos: avProd.map((r) => ({ nome: `${r.codigo} · ${r.descricao ?? ""}`.trim(), v: n(r.v) })),
    transportadoras: transpTop.map((r) => {
      const pz = prazoPorT.get(r.nome) ?? [];
      return { nome: r.nome, pedidos: n(r.pedidos), prazo_mediana: pz.length >= MIN_PEDIDOS_PRAZO ? median(pz) : null, com_prazo: pz.length };
    }),
    clientes: cliTop.map((r) => ({ nome: r.nome ?? `Cliente ${r.cliente}`, codigo: r.loja ? `${r.cliente}-${r.loja}` : r.cliente, pedidos: n(r.pedidos), unidades: n(r.unidades), valor: r.valor === null ? null : n(r.valor) })),
  };
}

/* ------------------------------------------------------------------ */
/* Movimentação (operadores do WMS)                                     */
/* ------------------------------------------------------------------ */

const TIPOS_MOV: Record<string, string> = {
  STOCKENTRY: "Entrada no estoque", STOCKOUT: "Saída do estoque",
  TRANSFERLOCATION_OUT: "Transferência (saída do endereço)", TRANSFERLOCATION_ENTRY: "Transferência (entrada no endereço)",
};

function movimentacaoDoMes(dias: string[], op: any[], porDia: any[], porHora: any[], porTipo: any[]) {
  const D = new Map(porDia.map((r) => [r.dia, r]));
  const nomesOp = rotulosNomes(op.map((r) => r.nome)); // sempre pelo primeiro nome (server/nomes.ts)
  return {
    operadores: op.map((r) => ({
      nome: nomesOp[r.nome] ?? primeiroNome(r.nome), v: n(r.v), dias: n(r.dias), entradas: n(r.ent), saidas: n(r.sai), transferencias: n(r.transf),
      por_dia: razao(n(r.v), n(r.dias)),
    })),
    dias: dias.map((dia) => {
      const r = D.get(dia) as any;
      return { dia, total: n(r?.v), entradas: n(r?.ent), saidas: n(r?.sai), transferencias: n(r?.transf), operadores: n(r?.operadores) };
    }),
    horas: porHora.filter((r) => r.hora !== null).map((r) => ({ hora: n(r.hora), v: n(r.v) })),
    tipos: porTipo.map((r) => ({ tipo: String(r.tipo), nome: TIPOS_MOV[r.tipo] ?? String(r.tipo), registros: n(r.registros), un: n(r.un) })),
  };
}

/* ------------------------------------------------------------------ */
/* Endpoints                                                            */
/* ------------------------------------------------------------------ */

export async function resumoDoMes(m: MesRef) {
  await sincronizarFotoArmazenagem();
  const ant = anterior(m);
  const temAnterior = cmp(ant, parseYm(INICIO_RESUMO)) >= 0;
  const [serie, det] = await Promise.all([serieMensal(temAnterior ? ant : m, proximo(m)), detalhesDoMes(m)]);
  const atual = serie.get(ym(m)) ?? {};
  const anteriorInd = temAnterior ? serie.get(ym(ant)) ?? {} : null;
  const parcial = cmp(m, mesAtual()) === 0;
  return {
    periodo: { ...m, nome: nomeMes(m), inicio: inicioDe(m), parcial, hoje: hoje() },
    anterior: temAnterior ? { ...ant, nome: nomeMes(ant), indicadores: anteriorInd } : null,
    indicadores: atual,
    detalhes: det,
  };
}

export async function resumoDoAno(ano: number) {
  await sincronizarFotoArmazenagem();
  const ini = parseYm(INICIO_RESUMO);
  const desde = cmp({ ano, mes: 1 }, ini) < 0 ? ini : { ano, mes: 1 };
  const fimAno = { ano: ano + 1, mes: 1 };
  const ate = cmp(fimAno, proximo(mesAtual())) > 0 ? proximo(mesAtual()) : fimAno;
  const serie = cmp(desde, ate) < 0 ? await serieMensal(desde, ate) : new Map<string, Indicadores>();
  const meses = [...serie.entries()].map(([k, ind]) => ({ ...parseYm(k), nome: nomeMes(parseYm(k)), parcial: cmp(parseYm(k), mesAtual()) === 0, indicadores: ind }));
  // Totais do ano: somas para volumes; razões recalculadas a partir das somas.
  const soma = (k: string) => meses.reduce((s, m) => s + (m.indicadores[k] ?? 0), 0);
  const ultimaFoto = [...meses].reverse().find((m) => m.indicadores.ocupacao !== undefined && m.indicadores.ocupacao !== null);
  const totais: Indicadores = {
    pedidos: soma("pedidos"), pedidos_b2b: soma("pedidos_b2b"), pedidos_b2c: soma("pedidos_b2c"), unidades_pedidas: soma("unidades_pedidas"),
    faturados: soma("faturados"), incompletos: soma("incompletos"), pct_incompletos: razao(soma("incompletos"), soma("faturados")),
    unidades_apontadas: soma("unidades_apontadas"), un_por_conferente_dia: razao(soma("unidades_apontadas"), soma("conferente_dias")),
    unidades_transf: soma("unidades_transf"), carretas_transf: soma("carretas_transf"), unidades_terceiros: soma("unidades_terceiros"),
    nfs_terceiros: soma("nfs_terceiros"), devol_linhas: soma("devol_linhas"), devol_unidades: soma("devol_unidades"),
    avarias_unidades: soma("avarias_unidades"), avarias_registros: soma("avarias_registros"), despachados_b2b: soma("despachados_b2b"),
    carretas_fabrica: soma("carretas_fabrica"), km_fabrica: soma("km_fabrica"), movimentacoes: soma("movimentacoes"),
    mov_n_entradas: soma("mov_n_entradas"), mov_n_saidas: soma("mov_n_saidas"), mov_n_transf: soma("mov_n_transf"),
    mov_por_operador_dia: razao(soma("mov_com_operador"), soma("mov_operador_dias")),
    valor_b2b: meses.some((m) => m.indicadores.valor_b2b !== null && m.indicadores.valor_b2b !== undefined) ? soma("valor_b2b") : null,
    ...(meses.some((m) => m.indicadores.fin_faturado !== undefined) ? {
      fin_faturado: soma("fin_faturado"), fin_faturados_n: soma("fin_faturados_n"), fin_ticket: razao(soma("fin_faturado"), soma("fin_faturados_n")),
      fin_interno: soma("fin_interno"), fin_expedido: soma("fin_expedido"),
    } : {}),
    ...(meses.some((m) => m.indicadores.inv_fichas) ? {
      inv_fichas: soma("inv_fichas"), inv_paletes_contados: soma("inv_paletes_contados"), inv_paletes_divergentes: soma("inv_paletes_divergentes"),
      inv_acuracidade: razao(soma("inv_paletes_contados") - soma("inv_paletes_divergentes"), soma("inv_paletes_contados")),
      inv_unidades: soma("inv_unidades"),
    } : {}),
    ocupacao: ultimaFoto?.indicadores.ocupacao ?? null,
  };
  return { ano, meses, totais, mesesComDados: meses.filter((m) => (m.indicadores.pedidos ?? 0) > 0).length };
}
