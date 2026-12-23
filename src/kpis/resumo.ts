/**
 * Resumo Mensal e Anual (página /resumo): os indicadores de todas as áreas
 * consolidados por mês, para apresentação à diretoria. Todas as somas usam
 * intervalos [início do mês, início do mês seguinte) -- funciona igual para
 * colunas DATE e DATETIME. As definições seguem as das abas do Controle Geral
 * (ver comentário de cada bloco); onde o resumo difere, está dito no README.
 */
import { base, linhas, type Linha } from "../dados/tabelas";
import { TABELAS_COM_DATA } from "../ingest/corte";
import { median } from "./util";
import { lerConfig } from "./config";
import { fatorCaixa, unidadesPorCaixaMedia } from "./caixas";
import { paletesEstimados, paletesPadraoPorProduto } from "./paletes";
import { primeiroNome, rotulosNomes } from "../nomes";
import { daFabrica, diaNf, faturado, interno } from "./financeiro";
import { agrupar, conta, dia, distintos, incompleto, maximo, minimo, porTexto, prazo, semEspacos, soma } from "./grupo";
import { quando } from "./texto";
import { dadosDashboardContagens } from "./inventarioDashboard";
import { calcularContagens } from "./resumoContagens";

const MAX_MESES = 36;
/** Primeiro mês do resumo: o do registro mais antigo (até 36 meses atrás). */
export function inicioResumo(): string {
  const a = mesAtual(), limite = ym({ ano: a.ano - MAX_MESES / 12, mes: a.mes });
  let ini = ym(a);
  for (const { table, col } of TABELAS_COM_DATA) for (const l of base.linhas(table)) {
    const m = l[col]?.slice(0, 7);
    if (m && m >= limite && m < ini) ini = m;
  }
  return ini;
}

const b2b = (p: Linha) => p.canal === "B2B" && !!p.cliente && String(p.cliente) !== "0";
const statusFaturado = (p: Linha) => ["FATURADO", "FATURADO-PARCIAL"].includes(String(p.status_pedido ?? "").toUpperCase());
/** Retirada, motorista próprio e "não separar" não são transportadoras (mesma regra do Controle Geral). */
const porTransportadora = (p: Linha) => p.canal === "B2B" && p.transportadora !== null && !/^(RETIRA|NOSSO MOTORISTA|NAO SEPARAR)/i.test(p.transportadora);
/** Avarias no Resumo: só avaria física -- registros de VENCIDO ficam fora. */
const soAvaria = (a: Linha) => !/^VENCID/i.test(a.obs ?? "");
const clienteLoja = (p: Linha) => (b2b(p) ? `${p.cliente}|${p.loja ?? ""}` : null);
/** Linhas da tabela com a data em [de, ate). */
const noPeriodo = (tabela: string, col: string, p: string[]) => linhas(tabela).filter((l) => l[col] !== null && l[col] >= p[0]! && l[col] < p[1]!);
const mais = (...cols: string[]) => (a: any, b: any) => { for (const c of cols) { const d = (b[c] ?? -Infinity) - (a[c] ?? -Infinity); if (d) return d; } return 0; };
const ordenar = <T,>(rows: T[], cols: string[], nome = "nome") => rows.sort((a, b) => mais(...cols)(a, b) || porTexto((r: any) => r[nome])(a, b));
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

/** Meses disponíveis: do início do histórico até o mês corrente, agrupados por ano. */
export function periodosResumo() {
  const ini = parseYm(inicioResumo());
  const fim = cmp(mesAtual(), ini) < 0 ? ini : mesAtual();
  const meses: (MesRef & { parcial: boolean })[] = [];
  for (let m = ini; cmp(m, fim) <= 0; m = proximo(m)) meses.push({ ...m, parcial: cmp(m, mesAtual()) === 0 });
  const anos = [...new Set(meses.map((m) => m.ano))].map((ano) => ({ ano, meses: meses.filter((m) => m.ano === ano) }));
  return { inicio: inicioResumo(), atual: mesAtual(), anos };
}

export function mesValido(m: MesRef): boolean {
  if (!Number.isInteger(m.ano) || !Number.isInteger(m.mes) || m.mes < 1 || m.mes > 12) return false;
  return cmp(m, parseYm(inicioResumo())) >= 0 && cmp(m, mesAtual()) <= 0;
}

/* ------------------------------------------------------------------ */
/* Foto da armazenagem                                                  */
/* ------------------------------------------------------------------ */

/** Posições de picking: não há coluna que as marque na capacidade; vale o
 * nível 1 marcado como inoperante para armazenagem. */
const picking = (c: Linha) => c.nivel === 1 && c.inoperante;

/** Grava (ou regrava) a foto da armazenagem com a data do último envio de
 * armazenagem. Chamada depois de cada envio e antes de montar o resumo. */
export async function sincronizarFotoArmazenagem(): Promise<void> {
  const up = base.linhas("uploads").filter((u) => u.status === "ok" && (u.kind === "armazenagem_estoque" || u.kind === "armazenagem_capacidade")).at(-1);
  if (!up) return;
  const data = quando(up.em).slice(0, 10);
  // o envio entra na marca pela posição no histórico: dois envios no mesmo minuto têm a mesma hora
  const marca = `${up.em}#${base.linhas("uploads").indexOf(up)}`;
  if (base.linhas("armazenagem_fotos").some((f) => f.data === data && f.gerada_em === marca)) return;
  const cap = linhas("capacidade"), est = linhas("estoque");
  const vence = new Date(Date.parse(data) + 90 * 86400000).toISOString().slice(0, 10);
  const ocupada = (c: Linha) => c.ocupado && !c.inoperante;
  // Ocupação por corredor = ocupadas ÷ operacionais (total − inoperantes), como no mapa do galpão.
  const corredores = agrupar(cap.filter((c) => c.corredor), (c) => ({ corredor: String(c.corredor) })).sort(porTexto((r) => r.d.corredor))
    .map(({ d, g }) => ({ ...d, total: g.length, inoperantes: conta(g, (c) => c.inoperante), ocupadas: conta(g, ocupada) }));
  base.apagar("armazenagem_fotos", (f) => f.data === data);
  base.linhas("armazenagem_fotos").push({
    data, gerada_em: marca, posicoes_total: cap.length, posicoes_inoperantes: conta(cap, (c) => c.inoperante), posicoes_ocupadas: conta(cap, ocupada),
    posicoes_picking: conta(cap, picking), corredores, skus: distintos(est, (e) => e.codigo_produto), unidades: soma(est, "quantidade"), paletes: est.length,
    lotes: distintos(est, (e) => (e.codigo_produto === null ? null : `${e.codigo_produto}|${e.lote ?? ""}`)),
    unidades_vencendo_90d: soma(est, (e) => (e.data_validade !== null && e.data_validade < vence ? e.quantidade : 0)),
    unidades_bloqueadas: soma(est, (e) => (e.origem === "BLOQUEADOS" ? e.quantidade : 0)),
  });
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
  const cfg = lerConfig();
  const porYm = (rows: Linha[], col: string | ((r: Linha) => string), f: (g: Linha[]) => Linha): any[] =>
    agrupar(rows, (r) => ({ ym: (typeof col === "string" ? r[col] : col(r)).slice(0, 7) })).map(({ d, g }) => ({ ...d, ...f(g) }));
  const se = (teste: (r: Linha) => unknown, col: string) => (r: Linha) => (teste(r) ? r[col] : 0);
  const canal = (c: string) => (r: Linha) => r.canal === c;
  const todos = linhas("pedidos");

  const emitidos = noPeriodo("pedidos", "ped_emissao", p);
  const pedidos = porYm(emitidos, "ped_emissao", (g) => ({
    pedidos: g.length, b2b: conta(g, canal("B2B")), b2c: conta(g, canal("B2C")), unidades: soma(g, "qtd_pedido"),
    faturados: conta(g, statusFaturado), incompletos: conta(g, (r) => statusFaturado(r) && incompleto(r)), clientes: distintos(g, clienteLoja),
    valor_b2b: soma(g, se(b2b, "valor_pedido")), b2b_com_valor: conta(g, (r) => b2b(r) && r.valor_pedido !== null), pedidos_b2b_cli: conta(g, b2b),
    ate: dia(maximo(g, "ped_emissao")),
  }));
  const ciclos = emitidos.filter((r) => r.ciclo_emissao_romaneio_dias !== null).map((r) => ({ ym: r.ped_emissao.slice(0, 7), c: r.ciclo_emissao_romaneio_dias }));
  const primeiros = agrupar(todos.filter((r) => b2b(r)), (r) => ({ cliente: r.cliente, loja: r.loja })).map(({ g }) => ({ primeiro: minimo(g, "ped_emissao") as string | null }));
  const novos = porYm(primeiros.filter((r) => r.primeiro !== null && r.primeiro >= p[0]! && r.primeiro < p[1]!), "primeiro", (g) => ({ novos: g.length }));
  const primeiroPedido = { ym: (minimo(todos.filter((r) => b2b(r)), "ped_emissao") as string | null)?.slice(0, 7) };
  const itensGer = porYm(noPeriodo("itens_separacao", "data_geracao", p), "data_geracao", (g) => ({ linhas: g.length, un_liberadas: soma(g, "qtd_liberada") }));
  const itensApont = porYm(noPeriodo("itens_separacao", "dt_apontamet", p).filter((r) => r.conferente !== null), "dt_apontamet", (g) => ({
    conferentes: distintos(g, (r) => r.conferente), conf_dias: distintos(g, (r) => `${r.conferente}|${dia(r.dt_apontamet)}`), un_apontadas: soma(g, "qtd_apontada"),
    linhas_apontadas: g.length, tsep_soma: soma(g, "tempo_separacao_horas"), tsep_n: conta(g, (r) => r.tempo_separacao_horas !== null),
    un_b2b: soma(g, se(canal("B2B"), "qtd_apontada")), un_b2c: soma(g, se(canal("B2C"), "qtd_apontada")), linhas_b2b: conta(g, canal("B2B")), linhas_b2c: conta(g, canal("B2C")),
  }));
  const carretas = porYm(noPeriodo("carretas", "data", p), "data", (g) => ({ carretas: g.length, unidades: soma(g, "qtd_total"), paletes: soma(g, "paletes") }));
  const nfsTransf = noPeriodo("recebimento_resumo", "data", p);
  const resumoNf = porYm(nfsTransf, "data", (g) => ({
    nfs: g.length, valor: soma(g, "valor_nf"), com_valor: conta(g, (r) => r.valor_nf !== null),
    carretas_fabrica: distintos(g, (r) => (daFabrica(r) ? `${r.data}|${r.lacre || `nf-${r.nf}`}` : null)),
  }));
  const terceiros = porYm(noPeriodo("recebimento_terceiros", "data_recebimento", p), "data_recebimento", (g) => ({ nfs: distintos(g, (r) => r.nf), unidades: soma(g, "quantidade") }));
  const devol = porYm(noPeriodo("devolucoes", "data_conferencia", p), "data_conferencia", (g) => ({
    linhas: g.length, unidades: soma(g, "quantidade_recebida"), clientes: distintos(g, (r) => r.cliente),
    descarte: soma(g, se((r) => r.condicao === "DESCARTE", "quantidade_recebida")), logistica: conta(g, (r) => r.ofensor === "LOGISTICA"),
  }));
  const avarias = porYm(noPeriodo("avarias", "data", p).filter(soAvaria), "data", (g) => ({ registros: g.length, unidades: soma(g, "quantidade"), produtos: distintos(g, (r) => r.codigo) }));
  const tipo = (t: string) => (r: Linha) => r.tipo_movimentacao === t;
  const unDo = (t: string) => (r: Linha) => (r.tipo_movimentacao === t ? Math.abs(r.quantidade ?? 0) : 0);
  const movs = porYm(noPeriodo("movimentos", "data_valor", p), "data_valor", (g) => ({
    movimentacoes: g.length, entradas: soma(g, unDo("STOCKENTRY")), saidas: soma(g, unDo("STOCKOUT")), transf_un: soma(g, unDo("TRANSFERLOCATION_OUT")),
    n_entradas: conta(g, tipo("STOCKENTRY")), n_saidas: conta(g, tipo("STOCKOUT")), n_transf: conta(g, tipo("TRANSFERLOCATION_OUT")),
    operadores: distintos(g, (r) => r.usuario), com_usuario: conta(g, (r) => r.usuario !== null), op_dias: distintos(g, (r) => (r.usuario === null ? null : `${r.usuario}|${r.data_valor}`)),
  }));
  const invent = porYm(noPeriodo("inventario_ciclico", "data", p), "data", (g) => ({ auditorias: g.length, contados: soma(g, "total"), divergencias: soma(g, "divergencia") }));
  const romaneados = noPeriodo("pedidos", "dt_romaneio", p), despachados = romaneados.filter(porTransportadora);
  const transp = porYm(despachados, "dt_romaneio", (g) => ({ pedidos: g.length, transportadoras: distintos(g, (r) => r.transportadora) }));
  const prazos = despachados.map((r) => ({ ym: r.dt_romaneio.slice(0, 7), prazo: prazo(r) }));
  const fotos: any[] = noPeriodo("armazenagem_fotos", "data", p).sort((a, b) => a.data.localeCompare(b.data)).map((f) => ({ ...f, ym: f.data.slice(0, 7) }));
  // Financeiro: mesmas definições da aba Financeiro (financeiro.ts) --
  // faturado pela data da NF, emitido/carteira a faturar pela emissão,
  // cargas expedidas pelo romaneio; vendas internas incluídas, como lá.
  const comNf = (r: Linha) => r.valor_pedido !== null;
  const finFat = porYm(todos.filter((r) => faturado(r) && diaNf(r) !== null && diaNf(r)! >= p[0]! && diaNf(r)! < p[1]!), (r) => diaNf(r)!, (g) => ({
    n: g.length, com_valor: conta(g, comNf), valor: soma(g, "valor_pedido"), b2b: soma(g, se(canal("B2B"), "valor_pedido")), b2c: soma(g, se(canal("B2C"), "valor_pedido")),
    interno: soma(g, se(interno, "valor_pedido")), clientes: distintos(g, (r) => (r.canal === "B2B" ? r.cliente : null)),
  }));
  const finPed = porYm(emitidos, "ped_emissao", (g) => ({
    n: g.length, com_valor: conta(g, comNf), emitido: soma(g, "valor_pedido"), aberto: soma(g, se((r) => !faturado(r), "valor_pedido")), aberto_n: conta(g, (r) => !faturado(r)),
  }));
  const finExp = porYm(romaneados, "dt_romaneio", (g) => ({ n: g.length, com_valor: conta(g, comNf), valor: soma(g, "valor_pedido") }));
  const finTransf = porYm(nfsTransf.filter(daFabrica), "data", (g) => ({ nfs: g.length, com_valor: conta(g, (r) => r.valor_nf !== null), valor: soma(g, "valor_nf") }));
  // Contagens de inventário (fichas da aba Contagem): contas em resumoContagens.ts
  const contagensRaw = await dadosDashboardContagens();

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
  const fatores = fatorCaixa(), padrao = await paletesPadraoPorProduto();
  const noDia = (rows: Linha[], col: string, f: (g: Linha[]) => Linha): any[] => agrupar(rows, (r) => ({ dia: dia(r[col]) })).map(({ d, g }) => ({ ...d, ...f(g) }));
  const emCaixas = (g: Linha[], qtd: string, fator: (r: Linha) => number | undefined) => ({
    un_cf: soma(g, (r) => (fator(r) ? r[qtd] : 0)), cx_cf: soma(g, (r) => (fator(r) ? (r[qtd] ?? 0) / fator(r)! : 0)), un_sf: soma(g, (r) => (fator(r) ? 0 : r[qtd])),
  });
  const daCarreta = noPeriodo("carretas", "data", p);
  const fab = noDia(daCarreta, "data", (g) => ({ un: soma(g, "qtd_total"), pal: soma(g, "paletes"), carretas: g.length }));
  const diasNf = new Map<unknown, string[]>();
  for (const c of daCarreta) if (c.nf !== null) diasNf.set(c.nf, [...(diasNf.get(c.nf) ?? []), c.data]);
  const fabCx = noDia(linhas("recebimento_itens").flatMap((i) => (diasNf.get(i.nf) ?? []).map((data) => ({ ...i, data }))), "data", (g) => emCaixas(g, "qtd_receb", (r) => fatores.get(r.codigo)));
  const deTerceiros = noPeriodo("recebimento_terceiros", "data_recebimento", p).map((r) => ({ ...r, codigo: r.codigo === null ? null : semEspacos(r.codigo) }) as Linha);
  const ter = noDia(deTerceiros, "data_recebimento", (g) => ({ un: soma(g, "quantidade"), nfs: distintos(g, (r) => r.nf), ...emCaixas(g, "quantidade", (r) => fatores.get(r.codigo)) }));
  const terProd = agrupar(deTerceiros.filter((r) => r.nf !== null), (r) => ({ dia: dia(r.data_recebimento)!, nf: r.nf, codigo: r.codigo })).map(({ d, g }) => ({ ...d, qtd: soma(g, "quantidade") }));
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
  const porData = dias.map((dia) => {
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
    dias: porData,
    // Quanto do total é estimativa (para a nota da tela).
    caixas_estimadas: semFatorFab + semFatorTer > 0,
    cobertura_paletes_terceiros: unTer > 0 ? 1 - unSemPalete / unTer : null,
  };
}

/* ------------------------------------------------------------------ */
/* Detalhes de um mês (séries diárias e rankings)                       */
/* ------------------------------------------------------------------ */

async function detalhesDoMes(m: MesRef) {
  const p = [inicioDe(m), inicioDe(proximo(m))];
  const por = (rows: Linha[], dims: (r: Linha) => Linha, f: (g: Linha[]) => Linha): any[] => agrupar(rows, dims).map(({ d, g }) => ({ ...d, ...f(g) }));
  const noDia = (rows: Linha[], col: string, f: (g: Linha[]) => Linha) => por(rows, (r) => ({ dia: dia(r[col]) }), f).sort((a, b) => a.dia.localeCompare(b.dia));
  const se = (teste: (r: Linha) => unknown, col: string) => (r: Linha) => (teste(r) ? r[col] : 0);
  const canal = (c: string) => (r: Linha) => r.canal === c;
  const ou = (v: string | null, padrao: string) => v || padrao;

  const emitidos = noPeriodo("pedidos", "ped_emissao", p), terc = noPeriodo("recebimento_terceiros", "data_recebimento", p);
  const devs = noPeriodo("devolucoes", "data_conferencia", p), avs = noPeriodo("avarias", "data", p).filter(soAvaria);
  const romaneados = noPeriodo("pedidos", "dt_romaneio", p), despachados = romaneados.filter(porTransportadora);
  const apont = noPeriodo("itens_separacao", "dt_apontamet", p).filter((r) => r.conferente !== null), movs = noPeriodo("movimentos", "data_valor", p);
  const nfs = linhas("pedidos").filter((r) => faturado(r) && diaNf(r) !== null && diaNf(r)! >= p[0]! && diaNf(r)! < p[1]!);

  const pedDia = noDia(emitidos, "ped_emissao", (g) => ({ v: g.length }));
  const recDia = noDia(noPeriodo("carretas", "data", p), "data", (g) => ({ v: soma(g, "qtd_total") }));
  const terDia = noDia(terc, "data_recebimento", (g) => ({ v: soma(g, "quantidade") }));
  const devDia = noDia(devs, "data_conferencia", (g) => ({ v: soma(g, "quantidade_recebida") }));
  const avDia = noDia(avs, "data", (g) => ({ v: soma(g, "quantidade") }));
  const canais2 = (g: Linha[]) => ({ v: soma(g, "qtd_apontada"), b2b: soma(g, se(canal("B2B"), "qtd_apontada")), b2c: soma(g, se(canal("B2C"), "qtd_apontada")) });
  const sepDia = noDia(apont, "dt_apontamet", canais2);
  const prodTop = ordenar(por(noPeriodo("itens_separacao", "data_geracao", p).filter((r) => r.produto !== null), (r) => ({ codigo: r.produto }),
    (g) => ({ descricao: maximo(g, "desc_prod"), v: soma(g, "qtd_liberada") })), ["v"], "codigo").slice(0, 5);
  const confTop = ordenar(por(apont, (r) => ({ nome: r.conferente }), (g) => ({ ...canais2(g), dias: distintos(g, (r) => dia(r.dt_apontamet)) })), ["v"]).slice(0, 8);
  const linhasUn = (g: Linha[]) => ({ linhas: g.length, v: soma(g, "quantidade_recebida") });
  const motivos = ordenar(por(devs, (r) => ({ nome: ou(r.motivo, "(sem motivo)") }), linhasUn), ["linhas", "v"]).slice(0, 5);
  const ofensores = ordenar(por(devs, (r) => ({ nome: ou(r.ofensor, "(sem ofensor)") }), linhasUn), ["linhas"]);
  const devCli = ordenar(por(devs.filter((r) => r.cliente), (r) => ({ nome: r.cliente }), linhasUn), ["v", "linhas"]).slice(0, 5);
  const avMot = ordenar(por(avs, (r) => ({ nome: ou(r.obs, "(sem motivo)") }), (g) => ({ registros: g.length, v: soma(g, "quantidade") })), ["v", "registros"]).slice(0, 5);
  const avProd = ordenar(por(avs, (r) => ({ codigo: r.codigo }), (g) => ({ descricao: maximo(g, "descricao"), v: soma(g, "quantidade") })), ["v"], "codigo").slice(0, 5);
  const transpTop = ordenar(por(despachados, (r) => ({ nome: r.transportadora }), (g) => ({ pedidos: g.length })), ["pedidos"]).slice(0, 6);
  const prazosT = despachados.map((r) => ({ nome: r.transportadora as string, uf: String(r.uf_entrega ?? "").toUpperCase(), prazo: prazo(r) }));
  const cliTop = ordenar(por(emitidos.filter(b2b), (r) => ({ cliente: r.cliente, loja: r.loja ?? "" }), (g) => ({ nome: maximo(g, "cliente_nome"), pedidos: g.length,
    unidades: soma(g, "qtd_pedido"), valor: g.some((r) => r.valor_pedido !== null) ? soma(g, "valor_pedido") : null })), ["valor", "pedidos"], "cliente").slice(0, 5);
  const porUf = por(emitidos.filter((r) => r.uf_entrega), (r) => ({ uf: r.uf_entrega.toUpperCase() }), (g) => ({ pedidos: g.length, b2b: conta(g, canal("B2B")), clientes: distintos(g, clienteLoja) }));
  const nfUn = (g: Linha[]) => ({ nfs: distintos(g, (r) => r.nf), v: soma(g, "quantidade") });
  const terEmp = ordenar(por(terc, (r) => ({ nome: ou(r.empresa, "(sem empresa)") }), nfUn), ["v", "nfs"]).slice(0, 5);
  const terTransp = ordenar(por(terc, (r) => ({ nome: ou(r.transportadora, "(sem transportadora)") }), nfUn), ["nfs", "v"]).slice(0, 5);
  // Mesma tabela "BASE B2B / BASE B2C -> canal de venda (ORIGEM PV)" da aba Expedição.
  const canais = por(emitidos, (r) => ({ base: r.canal ?? "Canal não identificado", origem: ou(r.origem_pv, "Origem não informada") }), (g) => ({ pedidos: g.length }));
  // Movimentação (WMS) -- operadores pelo usuário do registro.
  const tipo = (t: string) => (r: Linha) => r.tipo_movimentacao === t;
  const tipos = (g: Linha[]) => ({ v: g.length, ent: conta(g, tipo("STOCKENTRY")), sai: conta(g, tipo("STOCKOUT")), transf: conta(g, tipo("TRANSFERLOCATION_OUT")) });
  const movOp = ordenar(por(movs.filter((r) => r.usuario !== null), (r) => ({ nome: r.usuario }), (g) => ({ ...tipos(g), dias: distintos(g, (r) => r.data_valor) })), ["v"]).slice(0, 8);
  const movDia = noDia(movs, "data_valor", (g) => ({ ...tipos(g), operadores: distintos(g, (r) => r.usuario) }));
  const movHora = por(movs.filter((r) => r.data_criacao !== null), (r) => ({ hora: Number(r.data_criacao.slice(11, 13)) || 0 }), (g) => ({ v: g.length })).sort((a, b) => a.hora - b.hora);
  const movTipo = ordenar(por(movs, (r) => ({ tipo: r.tipo_movimentacao ?? "?" }), (g) => ({ registros: g.length, un: soma(g, (r) => Math.abs(r.quantidade ?? 0)) })), ["registros"], "tipo");
  // Financeiro (definições da aba Financeiro; vendas internas incluídas)
  const pedValor = (g: Linha[]) => ({ pedidos: g.length, valor: soma(g, "valor_pedido") });
  const finDia = por(nfs, (r) => ({ dia: diaNf(r) }), (g) => ({ b2b: soma(g, se(canal("B2B"), "valor_pedido")), b2c: soma(g, se(canal("B2C"), "valor_pedido")) }));
  const finCli = ordenar(por(nfs.filter((r) => r.canal === "B2B" && r.cliente !== null), (r) => ({ cliente: r.cliente }),
    (g) => ({ ...pedValor(g), nome: maximo(g, "cliente_nome"), interno: Math.max(...g.map(interno)) })), ["valor"], "cliente").slice(0, 5);
  const finUf = por(nfs.filter((r) => r.uf_entrega?.trim()), (r) => ({ uf: r.uf_entrega.trim().toUpperCase() }), pedValor);
  const finTransp = ordenar(por(romaneados, (r) => ({ nome: ou(r.transportadora?.trim(), "(sem transportadora)") }), pedValor), ["valor"]).slice(0, 5);
  const contagensRaw = await dadosDashboardContagens();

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
  const nomesConf = rotulosNomes(confTop.map((r: any) => r.nome)); // conferentes pelo primeiro nome (src/nomes.ts)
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
  const nomesOp = rotulosNomes(op.map((r) => r.nome)); // sempre pelo primeiro nome (src/nomes.ts)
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
/* O que a tela pede                                                    */
/* ------------------------------------------------------------------ */

export async function resumoDoMes(m: MesRef) {
  await sincronizarFotoArmazenagem();
  const ant = anterior(m);
  const temAnterior = cmp(ant, parseYm(inicioResumo())) >= 0;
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
  const ini = parseYm(inicioResumo());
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
