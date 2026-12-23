/**
 * Cubo granular dia x dimensão, para o filtro client-side das páginas
 * originais (dashboard.html / ritmo_operacional_julagost.html) -- porta
 * fiel de src/cube.py, mas cada função já agrega direto no MySQL (GROUP BY)
 * em vez de fazer groupby em pandas. Não recalcula KPI nenhum, só agrega
 * as mesmas colunas já tratadas na ingestão -- qualquer proporção continua
 * sendo derivada no cliente a partir das contagens brutas.
 */
import { pool } from "../db/pool.js";
import { padronizarNome } from "../nomes.js";
import { FATOR_CAIXA_SQL } from "./caixas.js";
import { cuboClientesServico, cuboDevolucaoCruzamento } from "./clientes.js";
import { paletesEstimados, paletesPadraoPorProduto } from "./paletes.js";
import { cubosFinanceiro } from "./financeiro.js";

export async function cuboExpedicao() {
  const [rows] = await pool.query<any[]>(`
    SELECT DATE(ped_emissao) AS dia, canal, origem_pv, status_entrega,
      COUNT(*) AS pedidos,
      SUM(status_pedido IN ('FATURADO','FATURADO-PARCIAL')) AS faturados,
      SUM(status_entrega IN ('ENTREGUE COM ATRASO','EM TRANSPORTE ATRASADO')) AS atrasados,
      SUM(status_entrega IS NOT NULL) AS com_status,
      SUM(qtd_pedido) AS qtd_pedida,
      SUM(qtd_entregue) AS qtd_entregue,
      SUM(volume) AS volume
    FROM pedidos
    WHERE ped_emissao IS NOT NULL
    GROUP BY dia, canal, origem_pv, status_entrega
  `);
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
  const [rows] = await pool.query<any[]>(`
    SELECT DATE(dt_romaneio) AS dia, canal, transportadora, uf_entrega AS uf,
      CASE WHEN data_entrega_transp IS NOT NULL AND data_entrega_transp >= dt_romaneio
           THEN DATEDIFF(data_entrega_transp, dt_romaneio) END AS prazo,
      COUNT(*) AS pedidos, SUM(qtd_pedido) AS qtd
    FROM pedidos
    WHERE dt_romaneio IS NOT NULL AND transportadora IS NOT NULL AND canal = 'B2B'
    GROUP BY dia, canal, transportadora, uf, prazo
  `);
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
  const [rows] = await pool.query<any[]>(`
    SELECT DATE(p.dt_romaneio) AS dia, p.canal, p.uf_entrega AS uf,
      CASE WHEN t.municipio IS NULL THEN '' ELSE p.municipio END AS municipio,
      COUNT(*) AS pedidos, SUM(p.qtd_pedido) AS qtd
    FROM pedidos p
    LEFT JOIN (
      SELECT municipio, uf_entrega FROM pedidos
      WHERE municipio IS NOT NULL AND dt_romaneio IS NOT NULL
      GROUP BY municipio, uf_entrega ORDER BY COUNT(*) DESC LIMIT ${MAX_MUNICIPIOS}
    ) t ON t.municipio = p.municipio AND t.uf_entrega <=> p.uf_entrega
    WHERE p.dt_romaneio IS NOT NULL AND p.uf_entrega IS NOT NULL
    GROUP BY dia, p.canal, p.uf_entrega, municipio
  `);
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
  const [rows] = await pool.query<any[]>(`
    SELECT data AS dia, COALESCE(turno, '(sem turno)') AS turno,
      COUNT(DISTINCT COALESCE(NULLIF(lacre, ''), CONCAT('nf-', nf))) AS carretas,
      COUNT(*) AS nfs, SUM(COALESCE(qtd_paletes, 0)) AS paletes
    FROM recebimento_resumo
    WHERE data IS NOT NULL AND UPPER(origem) = 'BRG' AND UPPER(COALESCE(destino, 'GLP')) = 'GLP'
    GROUP BY dia, turno
  `);
  return rows.map((r) => ({ dia: r.dia, turno: r.turno, carretas: Number(r.carretas), nfs: Number(r.nfs), paletes: Number(r.paletes ?? 0) }));
}

/** Dias trabalhados por conferente: 1 linha por dia de APONTAMENTO
 * (Dt Apontamet) × conferente × canal -- não pela data de geração, que
 * conta dias em que o item só foi gerado e conferido depois (inflava os
 * dias). O cliente conta os dias distintos no período filtrado e divide a
 * quantidade apontada do ranking por eles (média por dia). */
export async function cuboConferentesDias() {
  const [rows] = await pool.query<any[]>(`
    SELECT DATE(dt_apontamet) AS dia, conferente, canal, COUNT(*) AS itens
    FROM itens_separacao
    WHERE conferente IS NOT NULL AND dt_apontamet IS NOT NULL
    GROUP BY dia, conferente, canal
  `);
  return rows.map((r) => ({ dia: r.dia, conferente: padronizarNome(r.conferente), canal: r.canal, itens: Number(r.itens) }));
}

export async function cuboConferentes() {
  const [rows] = await pool.query<any[]>(`
    SELECT DATE(data_geracao) AS dia, conferente, canal,
      COUNT(*) AS itens,
      COUNT(DISTINCT pedido) AS pedidos,
      SUM(qtd_apontada) AS qtd_apontada,
      SUM(qtd_liberada) AS qtd_liberada,
      SUM(COALESCE(tempo_separacao_horas, 0)) AS tempo_separacao_soma_horas,
      SUM(tempo_separacao_horas IS NOT NULL) AS tempo_separacao_n,
      SUM(COALESCE(aging_horas, 0)) AS aging_soma_horas,
      SUM(aging_horas IS NOT NULL) AS aging_n,
      SUM(dt_apontamet IS NULL) AS sem_apontamento
    FROM itens_separacao
    WHERE conferente IS NOT NULL AND data_geracao IS NOT NULL
    GROUP BY dia, conferente, canal
  `);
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
  const [rows] = await pool.query<any[]>(`
    SELECT DATE(data_geracao) AS dia, canal,
      COUNT(*) AS itens,
      SUM(qtd_apontada) AS qtd_apontada,
      SUM(qtd_liberada) AS qtd_liberada,
      SUM(dt_apontamet IS NULL) AS sem_apontamento
    FROM itens_separacao
    WHERE data_geracao IS NOT NULL
    GROUP BY dia, canal
  `);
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
  const [rows] = await pool.query<any[]>(`
    SELECT DATE(data_valor) AS dia, usuario, tipo_movimentacao AS tipo,
      COUNT(*) AS movimentacoes,
      SUM(ABS(quantidade)) AS unidades
    FROM movimentos
    WHERE usuario IS NOT NULL AND data_valor IS NOT NULL
    GROUP BY dia, usuario, tipo
  `);
  return rows.map((r) => ({
    dia: r.dia,
    usuario: padronizarNome(r.usuario),
    tipo: r.tipo,
    movimentacoes: Number(r.movimentacoes),
    unidades: Number(r.unidades ?? 0),
  }));
}

export async function cuboRecebimento() {
  const [rows] = await pool.query<any[]>(`
    SELECT data AS dia, turno, transportadora,
      COUNT(*) AS carretas,
      SUM(qtd_total) AS qtd,
      SUM(paletes) AS paletes
    FROM carretas
    WHERE data IS NOT NULL
    GROUP BY dia, turno, transportadora
  `);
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
  const [rows] = await pool.query<any[]>(`
    SELECT c.data AS dia, c.turno, c.transportadora,
      CASE WHEN f.fator IS NULL THEN i.codigo END AS codigo_sem_fator,
      SUM(CASE WHEN f.fator IS NOT NULL THEN i.qtd_receb ELSE 0 END) AS un_com_fator,
      SUM(CASE WHEN f.fator IS NOT NULL THEN (i.qtd_receb * 1e0) / f.fator ELSE 0 END) AS cx_com_fator,
      SUM(CASE WHEN f.fator IS NULL THEN i.qtd_receb ELSE 0 END) AS un_sem_fator
    FROM recebimento_itens i
    JOIN carretas c ON c.nf = i.nf
    LEFT JOIN (${FATOR_CAIXA_SQL}) f ON f.codigo = i.codigo
    WHERE c.data IS NOT NULL
    GROUP BY dia, c.turno, c.transportadora, codigo_sem_fator
  `);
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
  const [rows] = await pool.query<any[]>(`
    SELECT c.nf, c.data AS dia, c.hora_saida, c.placa, c.turno, c.transportadora,
      c.paletes, c.qtd_total AS qtd,
      SUM(CASE WHEN i.nf IS NOT NULL AND f.fator IS NOT NULL THEN i.qtd_receb ELSE 0 END) AS un_com_fator,
      SUM(CASE WHEN i.nf IS NOT NULL AND f.fator IS NOT NULL THEN (i.qtd_receb * 1e0) / f.fator ELSE 0 END) AS cx_com_fator,
      SUM(CASE WHEN i.nf IS NOT NULL AND f.fator IS NULL THEN i.qtd_receb ELSE 0 END) AS un_sem_fator,
      COUNT(i.nf) AS itens
    FROM carretas c
    LEFT JOIN recebimento_itens i ON i.nf = c.nf
    LEFT JOIN (${FATOR_CAIXA_SQL}) f ON f.codigo = i.codigo
    WHERE c.data IS NOT NULL
    GROUP BY c.nf, c.data, c.hora_saida, c.placa, c.turno, c.transportadora, c.paletes, c.qtd_total
  `);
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
  const [rows] = await pool.query<any[]>(`
    SELECT t.nf, t.data_recebimento AS dia, MIN(t.horario_chegada) AS hora, MIN(t.placa) AS placa,
      MIN(t.empresa) AS empresa, MIN(t.transportadora) AS transportadora,
      SUM(COALESCE(t.quantidade, 0)) AS qtd,
      SUM(CASE WHEN f.fator IS NOT NULL THEN COALESCE(t.quantidade, 0) ELSE 0 END) AS un_com_fator,
      SUM(CASE WHEN f.fator IS NOT NULL THEN (COALESCE(t.quantidade, 0) * 1e0) / f.fator ELSE 0 END) AS cx_com_fator,
      SUM(CASE WHEN f.fator IS NULL THEN COALESCE(t.quantidade, 0) ELSE 0 END) AS un_sem_fator
    FROM recebimento_terceiros t
    LEFT JOIN (${FATOR_CAIXA_SQL}) f ON f.codigo = UPPER(REPLACE(t.codigo, ' ', ''))
    WHERE t.data_recebimento IS NOT NULL AND t.nf IS NOT NULL
    GROUP BY t.nf, t.data_recebimento
  `);
  // Paletes ESTIMADOS (a planilha de Terceiros não tem palete): por NF, soma
  // de ceil(unidades do produto / palete padrão do produto) -- ver
  // kpis/paletes.ts. `un_sem_palete` = unidades de produtos sem histórico
  // confiável (ficam fora da estimativa; a tela mostra a cobertura).
  const padrao = await paletesPadraoPorProduto();
  const [porProduto] = await pool.query<any[]>(`
    SELECT nf, data_recebimento AS dia, UPPER(REPLACE(codigo, ' ', '')) AS codigo,
      SUM(COALESCE(quantidade, 0)) AS qtd
    FROM recebimento_terceiros
    WHERE data_recebimento IS NOT NULL AND nf IS NOT NULL
    GROUP BY nf, data_recebimento, codigo
  `);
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
  const [rows] = await pool.query<any[]>(`
    SELECT data_conferencia AS dia, motivo, ofensor,
      COUNT(*) AS devolucoes,
      SUM(quantidade_recebida) AS qtd
    FROM devolucoes
    WHERE data_conferencia IS NOT NULL
    GROUP BY dia, motivo, ofensor
  `);
  return rows.map((r) => ({
    dia: r.dia,
    motivo: r.motivo,
    ofensor: r.ofensor,
    devolucoes: Number(r.devolucoes),
    qtd: Number(r.qtd ?? 0),
  }));
}

export async function cuboAvarias() {
  const [rows] = await pool.query<any[]>(`
    SELECT data AS dia, obs AS motivo,
      COUNT(*) AS registros,
      SUM(quantidade) AS qtd
    FROM avarias
    WHERE data IS NOT NULL
    GROUP BY dia, motivo
  `);
  return rows.map((r) => ({
    dia: r.dia,
    motivo: r.motivo,
    registros: Number(r.registros),
    qtd: Number(r.qtd ?? 0),
  }));
}

export async function cuboRecebimentoTerceiros() {
  const [rows] = await pool.query<any[]>(`
    SELECT data_recebimento AS dia, transportadora, empresa,
      COUNT(*) AS registros,
      SUM(quantidade) AS qtd
    FROM recebimento_terceiros
    WHERE data_recebimento IS NOT NULL
    GROUP BY dia, transportadora, empresa
  `);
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
  const [devolucao] = await pool.query<any[]>(`
    SELECT data_conferencia AS dia, conferente,
      COUNT(*) AS registros,
      SUM(quantidade_recebida) AS qtd
    FROM devolucoes
    WHERE conferente IS NOT NULL AND data_conferencia IS NOT NULL
    GROUP BY dia, conferente
  `);
  const [recebimento] = await pool.query<any[]>(`
    SELECT data AS dia, conferente_receb AS conferente,
      COUNT(*) AS registros,
      SUM(qtd_total) AS qtd
    FROM carretas
    WHERE conferente_receb IS NOT NULL AND data IS NOT NULL
    GROUP BY dia, conferente_receb
  `);
  const [recebimentoTerceiros] = await pool.query<any[]>(`
    SELECT data_recebimento AS dia, conferente,
      COUNT(*) AS registros,
      SUM(quantidade) AS qtd
    FROM recebimento_terceiros
    WHERE conferente IS NOT NULL AND data_recebimento IS NOT NULL
    GROUP BY dia, conferente
  `);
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
  const [rows] = await pool.query<any[]>(`
    SELECT data AS dia, rua,
      COUNT(*) AS auditorias,
      SUM(total) AS total,
      SUM(divergencia) AS divergencia
    FROM inventario_ciclico
    WHERE data IS NOT NULL
    GROUP BY dia, rua
  `);
  return rows.map((r) => ({
    dia: r.dia,
    rua: r.rua,
    auditorias: Number(r.auditorias),
    total: Number(r.total ?? 0),
    divergencia: Number(r.divergencia ?? 0),
  }));
}

export async function cuboCondicoesAmbientais() {
  const [rows] = await pool.query<any[]>(`
    SELECT data AS dia, zona, rua, local,
      COUNT(*) AS leituras,
      SUM(temperatura) AS temperatura_soma,
      SUM(umidade) AS umidade_soma
    FROM condicoes_ambientais
    WHERE data IS NOT NULL
    GROUP BY dia, zona, rua, local
  `);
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
