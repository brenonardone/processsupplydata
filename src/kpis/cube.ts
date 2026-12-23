/**
 * Cubo granular dia x dimensão, para o filtro client-side das páginas
 * originais (dashboard.html / ritmo_operacional_julagost.html) -- porta
 * fiel de src/cube.py, agregando as linhas da base local. Não recalcula KPI nenhum, só agrega
 * as mesmas colunas já tratadas na ingestão -- qualquer proporção continua
 * sendo derivada no cliente a partir das contagens brutas.
 */
import { linhas, type Linha } from "../dados/tabelas";
import { agrupar, chave, conta, dia, distintos, minimo, prazo, semEspacos, soma } from "./grupo";
import { padronizarNome } from "../nomes";
import { fatorCaixa } from "./caixas";
import { cuboClientesServico, cuboDevolucaoCruzamento } from "./clientes";
import { paletesEstimados, paletesPadraoPorProduto } from "./paletes";
import { cubosFinanceiro, daFabrica } from "./financeiro";

/** Unidades com e sem fator de caixa, e as caixas das que têm (ver caixas.ts). */
function emCaixas(g: Linha[], fatores: Map<string, number>, col: string) {
  let un_com_fator = 0, cx_com_fator = 0, un_sem_fator = 0;
  for (const i of g) {
    const f = fatores.get(i.codigo), q = i[col] ?? 0;
    if (f) { un_com_fator += q; cx_com_fator += q / f; } else un_sem_fator += q;
  }
  return { un_com_fator, cx_com_fator, un_sem_fator };
}

export async function cuboExpedicao() {
  const rows = agrupar(linhas("pedidos").filter((p) => p.ped_emissao !== null),
    (p) => ({ dia: dia(p.ped_emissao), canal: p.canal, origem_pv: p.origem_pv, status_entrega: p.status_entrega })).map(({ d, g }) => ({
    ...d,
    pedidos: g.length,
    faturados: conta(g, (p) => p.status_pedido === "FATURADO" || p.status_pedido === "FATURADO-PARCIAL"),
    atrasados: conta(g, (p) => p.status_entrega === "ENTREGUE COM ATRASO" || p.status_entrega === "EM TRANSPORTE ATRASADO"),
    com_status: conta(g, (p) => p.status_entrega !== null),
    qtd_pedida: soma(g, "qtd_pedido"),
    qtd_entregue: soma(g, "qtd_entregue"),
    volume: soma(g, "volume"),
  }));
  return rows.map((r) => ({
    dia: r.dia,
    canal: r.canal,
    origem_pv: r.origem_pv,
    status_entrega: r.status_entrega,
    pedidos: Number(r.pedidos),
    faturados: Number(r.faturados),
    atrasados: Number(r.atrasados),
    com_status: Number(r.com_status),
    qtd_pedida: Number(r.qtd_pedida ?? 0),
    qtd_entregue: Number(r.qtd_entregue ?? 0),
    volume: Number(r.volume ?? 0),
  }));
}

/** Formato compacto (colunas + linhas em array) pros cubos grandes: o
 * dashboard expande de volta pra objetos ao carregar (expandeCubo). Corta
 * ~60% do JSON -- que também vai embutido no HTML exportado. */
function colunar(c: string[], r: unknown[][]) {
  return { c, r };
}

/** Transportadoras (só B2B -- no B2C os marketplaces não devolvem data de
 * entrega, então prazo/ranking não são confiáveis): 1 linha por dia de ROMANEIO × transportadora ×
 * UF × prazo (dias entre o romaneio e DATA.ENTREGA.TRANSP; null = sem data
 * de entrega informada ou data inconsistente/negativa). O cliente tira
 * mediana/P90 ponderando por `pedidos`. Prazo só é confiável no B2B (os
 * marketplaces do B2C não devolvem a data de entrega) -- a tela decide. */
export async function cuboTransportadoras() {
  const rows = agrupar(linhas("pedidos").filter((p) => p.dt_romaneio !== null && p.transportadora !== null && p.canal === "B2B"),
    (p) => ({ dia: dia(p.dt_romaneio), canal: p.canal, transportadora: p.transportadora, uf: p.uf_entrega, prazo: prazo(p) }))
    .map(({ d, g }) => ({ ...d, pedidos: g.length, qtd: soma(g, "qtd_pedido") }));
  return colunar(
    ["dia", "canal", "transportadora", "uf", "prazo", "pedidos", "qtd"],
    rows.map((r) => [r.dia, r.canal, r.transportadora, r.uf ?? "", r.prazo === null ? null : Number(r.prazo), Number(r.pedidos), Number(r.qtd ?? 0)]),
  );
}

/** Destinos: dia de romaneio × canal × UF × município. Só os municípios mais
 * frequentes (top MAX_MUNICIPIOS no total) ganham linha própria; o resto
 * entra com município vazio (soma da UF) -- evita ~1 linha por pedido no
 * B2C, onde há milhares de municípios com 1-2 pedidos. */
const MAX_MUNICIPIOS = 80;
export async function cuboDestinos() {
  const peds = linhas("pedidos").filter((p) => p.dt_romaneio !== null);
  const cidade = (p: Linha) => `${chave(p.municipio)}|${chave(p.uf_entrega)}`;
  const frequentes = new Set(agrupar(peds.filter((p) => p.municipio !== null), (p) => ({ k: cidade(p) }))
    .sort((a, b) => b.g.length - a.g.length).slice(0, MAX_MUNICIPIOS).map((x) => x.d.k));
  const rows = agrupar(peds.filter((p) => p.uf_entrega !== null),
    (p) => ({ dia: dia(p.dt_romaneio), canal: p.canal, uf: p.uf_entrega, municipio: frequentes.has(cidade(p)) ? p.municipio : "" }))
    .map(({ d, g }) => ({ ...d, pedidos: g.length, qtd: soma(g, "qtd_pedido") }));
  return colunar(
    ["dia", "canal", "uf", "municipio", "pedidos", "qtd"],
    rows.map((r) => [r.dia, r.canal, r.uf, r.municipio ?? "", Number(r.pedidos), Number(r.qtd ?? 0)]),
  );
}

/** Carretas da FÁBRICA (origem BRG = Embu-Guaçu) rumo ao GLP, por dia e
 * turno, a partir do resumo por NF (aba "CONTROLE DE TRANSF - ENVIO"). Uma
 * carreta = um lacre; NF sem lacre conta como uma carreta própria. Terceiros
 * ficam fora (não saem da fábrica). `nfs` e `paletes` entram só como contexto. */
export async function cuboCarretasFabrica() {
  const rows = agrupar(linhas("recebimento_resumo").filter(daFabrica), (r) => ({ dia: r.data, turno: r.turno ?? "(sem turno)" }))
    .map(({ d, g }) => ({ ...d, carretas: distintos(g, (r) => r.lacre || `nf-${r.nf}`), nfs: g.length, paletes: soma(g, "qtd_paletes") }));
  return rows.map((r) => ({ dia: r.dia, turno: r.turno, carretas: Number(r.carretas), nfs: Number(r.nfs), paletes: Number(r.paletes ?? 0) }));
}

/** Dias trabalhados por conferente: 1 linha por dia de APONTAMENTO
 * (Dt Apontamet) × conferente × canal -- não pela data de geração, que
 * conta dias em que o item só foi gerado e conferido depois (inflava os
 * dias). O cliente conta os dias distintos no período filtrado e divide a
 * quantidade apontada do ranking por eles (média por dia). */
export async function cuboConferentesDias() {
  const rows = agrupar(linhas("itens_separacao").filter((i) => i.conferente !== null && i.dt_apontamet !== null),
    (i) => ({ dia: dia(i.dt_apontamet), conferente: i.conferente, canal: i.canal })).map(({ d, g }) => ({ ...d, itens: g.length }));
  return rows.map((r) => ({ dia: r.dia, conferente: padronizarNome(r.conferente), canal: r.canal, itens: Number(r.itens) }));
}

export async function cuboConferentes() {
  const rows = agrupar(linhas("itens_separacao").filter((i) => i.conferente !== null && i.data_geracao !== null),
    (i) => ({ dia: dia(i.data_geracao), conferente: i.conferente, canal: i.canal })).map(({ d, g }) => ({
    ...d,
    itens: g.length,
    pedidos: distintos(g, (i) => i.pedido),
    qtd_apontada: soma(g, "qtd_apontada"),
    qtd_liberada: soma(g, "qtd_liberada"),
    tempo_separacao_soma_horas: soma(g, "tempo_separacao_horas"),
    tempo_separacao_n: conta(g, (i) => i.tempo_separacao_horas !== null),
    aging_soma_horas: soma(g, "aging_horas"),
    aging_n: conta(g, (i) => i.aging_horas !== null),
    sem_apontamento: conta(g, (i) => i.dt_apontamet === null),
  }));
  return rows.map((r) => ({
    dia: r.dia,
    conferente: padronizarNome(r.conferente),
    canal: r.canal,
    itens: Number(r.itens),
    pedidos: Number(r.pedidos),
    qtd_apontada: Number(r.qtd_apontada ?? 0),
    qtd_liberada: Number(r.qtd_liberada ?? 0),
    tempo_separacao_soma_horas: Number(r.tempo_separacao_soma_horas ?? 0),
    tempo_separacao_n: Number(r.tempo_separacao_n),
    aging_soma_horas: Number(r.aging_soma_horas ?? 0),
    aging_n: Number(r.aging_n),
    sem_apontamento: Number(r.sem_apontamento),
  }));
}

export async function cuboConferentesTotais() {
  const rows = agrupar(linhas("itens_separacao").filter((i) => i.data_geracao !== null), (i) => ({ dia: dia(i.data_geracao), canal: i.canal }))
    .map(({ d, g }) => ({ ...d, itens: g.length, qtd_apontada: soma(g, "qtd_apontada"), qtd_liberada: soma(g, "qtd_liberada"), sem_apontamento: conta(g, (i) => i.dt_apontamet === null) }));
  return rows.map((r) => ({
    dia: r.dia,
    canal: r.canal,
    itens: Number(r.itens),
    qtd_apontada: Number(r.qtd_apontada ?? 0),
    qtd_liberada: Number(r.qtd_liberada ?? 0),
    sem_apontamento: Number(r.sem_apontamento),
  }));
}

export async function cuboMovimentacao() {
  const rows = agrupar(linhas("movimentos").filter((m) => m.usuario !== null && m.data_valor !== null),
    (m) => ({ dia: dia(m.data_valor), usuario: m.usuario, tipo: m.tipo_movimentacao }))
    .map(({ d, g }) => ({ ...d, movimentacoes: g.length, unidades: soma(g, (m) => Math.abs(m.quantidade ?? 0)) }));
  return rows.map((r) => ({
    dia: r.dia,
    usuario: padronizarNome(r.usuario),
    tipo: r.tipo,
    movimentacoes: Number(r.movimentacoes),
    unidades: Number(r.unidades ?? 0),
  }));
}

export async function cuboRecebimento() {
  const rows = agrupar(linhas("carretas").filter((c) => c.data !== null), (c) => ({ dia: c.data, turno: c.turno, transportadora: c.transportadora }))
    .map(({ d, g }) => ({ ...d, carretas: g.length, qtd: soma(g, "qtd_total"), paletes: soma(g, "paletes") }));
  return rows.map((r) => ({
    dia: r.dia,
    turno: r.turno,
    transportadora: r.transportadora,
    carretas: Number(r.carretas),
    qtd: Number(r.qtd ?? 0),
    paletes: Number(r.paletes ?? 0),
  }));
}

/** Caixas (volumes) recebidas, no mesmo grão/dimensões de cuboRecebimento
 * (dia × turno × transportadora, herdados da carreta pela NF) pra responder
 * aos mesmos filtros. Array à parte de propósito: não mexe em nenhum número
 * de cuboRecebimento. Nada é arredondado aqui -- a divisão é em DOUBLE
 * (literal 1e0) pra não truncar em 4 casas por linha. `codigo_sem_fator` só
 * vem preenchido nas linhas de produto sem Qtd.Embalag. cadastrado: o
 * cliente estima as caixas delas pela média do recorte filtrado e conta
 * quantos produtos distintos foram estimados. Ver kpis/caixas.ts. */
export async function cuboRecebimentoCaixas() {
  const fatores = fatorCaixa();
  const carretas = new Map(linhas("carretas").filter((c) => c.data !== null).map((c) => [chave(c.nf), c]));
  const rows = agrupar(linhas("recebimento_itens").filter((i) => carretas.has(chave(i.nf))), (i) => {
    const c = carretas.get(chave(i.nf))!;
    return { dia: c.data, turno: c.turno, transportadora: c.transportadora, codigo_sem_fator: fatores.has(i.codigo) ? null : i.codigo };
  }).map(({ d, g }) => ({ ...d, ...emCaixas(g, fatores, "qtd_receb") }));
  return rows.map((r) => ({
    dia: r.dia,
    turno: r.turno,
    transportadora: r.transportadora,
    codigo_sem_fator: r.codigo_sem_fator,
    un_com_fator: Number(r.un_com_fator ?? 0),
    cx_com_fator: Number(r.cx_com_fator ?? 0),
    un_sem_fator: Number(r.un_sem_fator ?? 0),
  }));
}

/** Uma linha por carreta (NF), pra visão "Resumo do dia" da aba
 * Recebimento: horário, placa, paletes, unidades e as mesmas somas brutas
 * de caixas de cuboRecebimentoCaixas (com/sem fator). O cliente converte
 * as sem fator pela média un/cx do dia escolhido -- mesma regra do card, então a
 * soma das NFs do dia bate com o card filtrado naquele dia. */
export async function cuboRecebimentoNf() {
  const fatores = fatorCaixa();
  const itensPorNf = new Map(agrupar(linhas("recebimento_itens"), (i) => ({ nf: i.nf })).map(({ d, g }) => [chave(d.nf), g]));
  const rows = linhas("carretas").filter((c) => c.data !== null).map((c): any => {
    const g = itensPorNf.get(chave(c.nf)) ?? [];
    return { ...c, dia: c.data, qtd: c.qtd_total, ...emCaixas(g, fatores, "qtd_receb"), itens: g.length };
  });
  return rows.map((r) => ({
    nf: r.nf,
    dia: r.dia,
    hora_saida: r.hora_saida,
    placa: r.placa,
    turno: r.turno,
    transportadora: r.transportadora,
    paletes: Number(r.paletes ?? 0),
    qtd: Number(r.qtd ?? 0),
    un_com_fator: Number(r.un_com_fator ?? 0),
    cx_com_fator: Number(r.cx_com_fator ?? 0),
    un_sem_fator: Number(r.un_sem_fator ?? 0),
    tem_itens: Number(r.itens ?? 0) > 0,
  }));
}

/** Mesma visão "Resumo do dia" de cuboRecebimentoNf, para Recebimento
 * Terceiros: 1 linha por NF × dia, com horário de CHEGADA (essa planilha
 * tem), empresa, placa e unidades (QUANTIDADE) separadas em com/sem fator
 * de caixa. Sem paletes: a planilha de terceiros não tem essa coluna. */
export async function cuboRecebimentoTerceirosNf() {
  const fatores = fatorCaixa();
  const terceiros = linhas("recebimento_terceiros").filter((t) => t.data_recebimento !== null && t.nf !== null)
    .map((t): any => ({ ...t, codigo: t.codigo === null ? null : semEspacos(t.codigo) }));
  const rows = agrupar(terceiros, (t) => ({ nf: t.nf, dia: t.data_recebimento })).map(({ d, g }) => ({
    ...d, hora: minimo(g, "horario_chegada"), placa: minimo(g, "placa"), empresa: minimo(g, "empresa"), transportadora: minimo(g, "transportadora"),
    qtd: soma(g, "quantidade"), ...emCaixas(g, fatores, "quantidade"),
  }));
  // Paletes ESTIMADOS (a planilha de Terceiros não tem palete): por NF, soma
  // de ceil(unidades do produto / palete padrão do produto) -- ver
  // kpis/paletes.ts. `un_sem_palete` = unidades de produtos sem histórico
  // confiável (ficam fora da estimativa; a tela mostra a cobertura).
  const padrao = await paletesPadraoPorProduto();
  const porProduto = agrupar(terceiros, (t) => ({ nf: t.nf, dia: t.data_recebimento, codigo: t.codigo }))
    .map(({ d, g }) => ({ ...d, qtd: soma(g, "quantidade") }));
  const estimativa = new Map<string, { paletes: number; semPalete: number }>();
  for (const p of porProduto) {
    const qtd = Number(p.qtd ?? 0);
    const pal = paletesEstimados(qtd, padrao.get(p.codigo));
    const chave = `${p.nf}|${p.dia}`;
    const cur = estimativa.get(chave) ?? { paletes: 0, semPalete: 0 };
    if (pal === null) cur.semPalete += qtd; else cur.paletes += pal;
    estimativa.set(chave, cur);
  }

  return rows.map((r) => ({
    nf: r.nf,
    dia: r.dia,
    hora: r.hora,
    placa: r.placa,
    empresa: r.empresa,
    transportadora: r.transportadora,
    paletes: estimativa.get(`${r.nf}|${r.dia}`)?.paletes ?? 0,
    un_sem_palete: estimativa.get(`${r.nf}|${r.dia}`)?.semPalete ?? 0,
    qtd: Number(r.qtd ?? 0),
    un_com_fator: Number(r.un_com_fator ?? 0),
    cx_com_fator: Number(r.cx_com_fator ?? 0),
    un_sem_fator: Number(r.un_sem_fator ?? 0),
    tem_itens: true,
  }));
}

export async function cuboDevolucao() {
  const rows = agrupar(linhas("devolucoes").filter((r) => r.data_conferencia !== null), (r) => ({ dia: r.data_conferencia, motivo: r.motivo, ofensor: r.ofensor }))
    .map(({ d, g }) => ({ ...d, devolucoes: g.length, qtd: soma(g, "quantidade_recebida") }));
  return rows.map((r) => ({
    dia: r.dia,
    motivo: r.motivo,
    ofensor: r.ofensor,
    devolucoes: Number(r.devolucoes),
    qtd: Number(r.qtd ?? 0),
  }));
}

export async function cuboAvarias() {
  const rows = agrupar(linhas("avarias").filter((r) => r.data !== null), (r) => ({ dia: r.data, motivo: r.obs }))
    .map(({ d, g }) => ({ ...d, registros: g.length, qtd: soma(g, "quantidade") }));
  return rows.map((r) => ({
    dia: r.dia,
    motivo: r.motivo,
    registros: Number(r.registros),
    qtd: Number(r.qtd ?? 0),
  }));
}

export async function cuboRecebimentoTerceiros() {
  const rows = agrupar(linhas("recebimento_terceiros").filter((r) => r.data_recebimento !== null), (r) => ({ dia: r.data_recebimento, transportadora: r.transportadora, empresa: r.empresa }))
    .map(({ d, g }) => ({ ...d, registros: g.length, qtd: soma(g, "quantidade") }));
  return rows.map((r) => ({
    dia: r.dia,
    transportadora: r.transportadora,
    empresa: r.empresa,
    registros: Number(r.registros),
    qtd: Number(r.qtd ?? 0),
  }));
}

/** Indicadores de Conferentes -- cruza o "CONFERENTE" da Devolução, o
 * "RESPONSÁVEL RECEB." do Recebimento (quem confere na chegada, distinto do
 * "RESPONSÁVEL" que despacha do lado EG) e o conferente já existente em
 * Recebimento Terceiros, numa única dimensão (dia x área x conferente) --
 * mesmo padrão de cubo granular das outras áreas, filtrável pela barra de
 * filtro genérica (dimKey='conferente', dimKey2='area'). */
export async function cuboIndicadoresConferentes() {
  const contar = (tabela: string, data: string, conferente: string, qtd: string) =>
    agrupar(linhas(tabela).filter((r) => r[conferente] !== null && r[data] !== null), (r) => ({ dia: r[data], conferente: r[conferente] }))
      .map(({ d, g }) => ({ ...d, registros: g.length, qtd: soma(g, qtd) }));
  const devolucao = contar("devolucoes", "data_conferencia", "conferente", "quantidade_recebida");
  const recebimento = contar("carretas", "data", "conferente_receb", "qtd_total");
  const recebimentoTerceiros = contar("recebimento_terceiros", "data_recebimento", "conferente", "quantidade");
  const tag = (rows: any[], area: string) => rows.map((r) => ({
    dia: r.dia,
    area,
    conferente: padronizarNome(r.conferente),
    registros: Number(r.registros),
    qtd: Number(r.qtd ?? 0),
  }));
  return [
    ...tag(devolucao, "devolucao"),
    ...tag(recebimento, "recebimento"),
    ...tag(recebimentoTerceiros, "recebimento_terceiros"),
  ];
}

export async function cuboInventarioCiclico() {
  const rows = agrupar(linhas("inventario_ciclico").filter((r) => r.data !== null), (r) => ({ dia: r.data, rua: r.rua }))
    .map(({ d, g }) => ({ ...d, auditorias: g.length, total: soma(g, "total"), divergencia: soma(g, "divergencia") }));
  return rows.map((r) => ({
    dia: r.dia,
    rua: r.rua,
    auditorias: Number(r.auditorias),
    total: Number(r.total ?? 0),
    divergencia: Number(r.divergencia ?? 0),
  }));
}

export async function cuboCondicoesAmbientais() {
  const rows = agrupar(linhas("condicoes_ambientais").filter((r) => r.data !== null), (r) => ({ dia: r.data, zona: r.zona, rua: r.rua, local: r.local }))
    .map(({ d, g }) => ({ ...d, leituras: g.length, temperatura_soma: soma(g, "temperatura"), umidade_soma: soma(g, "umidade") }));
  return rows.map((r) => ({
    dia: r.dia,
    zona: r.zona,
    rua: r.rua,
    local: r.local,
    leituras: Number(r.leituras),
    temperatura_soma: Number(r.temperatura_soma ?? 0),
    umidade_soma: Number(r.umidade_soma ?? 0),
  }));
}

export async function buildCube() {
  const [
    expedicao,
    conferentes,
    conferentes_dias,
    conferentes_totais,
    movimentacao,
    recebimento,
    recebimento_caixas,
    recebimento_nf,
    recebimento_terceiros_nf,
    devolucao,
    avarias,
    recebimento_terceiros,
    indicadores_conferentes,
    inventario_ciclico,
    condicoes_ambientais,
    transportadoras,
    destinos,
    carretas_fabrica,
    clientes_servico,
    dev_cruzamento,
    financeiro,
  ] = await Promise.all([
    cuboExpedicao(),
    cuboConferentes(),
    cuboConferentesDias(),
    cuboConferentesTotais(),
    cuboMovimentacao(),
    cuboRecebimento(),
    cuboRecebimentoCaixas(),
    cuboRecebimentoNf(),
    cuboRecebimentoTerceirosNf(),
    cuboDevolucao(),
    cuboAvarias(),
    cuboRecebimentoTerceiros(),
    cuboIndicadoresConferentes(),
    cuboInventarioCiclico(),
    cuboCondicoesAmbientais(),
    cuboTransportadoras(),
    cuboDestinos(),
    cuboCarretasFabrica(),
    cuboClientesServico(),
    cuboDevolucaoCruzamento(),
    cubosFinanceiro(),
  ]);
  return {
    meta: {
      grao: "dia x dimensao por area -- proporcoes devem ser recalculadas no cliente a partir das contagens brutas, nunca a partir de medias/percentuais ja prontos.",
    },
    expedicao,
    conferentes,
    conferentes_dias,
    conferentes_totais,
    movimentacao,
    recebimento,
    recebimento_caixas,
    recebimento_nf,
    recebimento_terceiros_nf,
    devolucao,
    avarias,
    recebimento_terceiros,
    indicadores_conferentes,
    inventario_ciclico,
    condicoes_ambientais,
    transportadoras,
    destinos,
    carretas_fabrica,
    clientes_servico,
    dev_clientes: dev_cruzamento.clientes,
    dev_linhas: dev_cruzamento.linhas,
    // aba Financeiro (server/kpis/financeiro.ts): fin_eventos, fin_uf, fin_segmento,
    // fin_representante, fin_transp, fin_clientes (+ fin_clientes_nomes), fin_transf
    ...financeiro,
  };
}
