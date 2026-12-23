import type { PoolConnection } from "mysql2/promise";
import {
  listSheetNames,
  loadRowsBySheet,
  loadSheetsStreaming,
  resolveSheetName,
  stdCode,
  toDate,
  toDateOnlySqlString,
  toDateTimeSqlString,
  toNumber,
  toStringOrNull,
  type HeaderSpec,
  type Row,
  ehMaterialMeMp,
} from "./xlsxUtil.js";
import { appendRows, mergeByKey, replaceAll } from "./dbInsert.js";

const ORIGEM_PV_B2B = new Set([
  "..-Manual",
  "01-WebServices/DIRETO\t(ShopLine/E-Rede)",
  "03-WEBTRADE",
]);

function classificaCanalCombinado(origemPv: unknown): "B2B" | "B2C" {
  return ORIGEM_PV_B2B.has(String(origemPv ?? "").trim()) ? "B2B" : "B2C";
}

/** Resolve o canal (B2B/B2C) de um pedido: usa a coluna CANAL se já vier
 * definida na linha (upload legado por aba, ou preenchimento manual, onde o
 * usuário escolhe direto) -- senão classifica pela coluna ORIGEM PV (relatório
 * combinado atual). */
function resolveCanalPedido(r: Row): "B2B" | "B2C" {
  const explicito = toStringOrNull(r["CANAL"]);
  if (explicito === "B2B" || explicito === "B2C") return explicito;
  return classificaCanalCombinado(r["ORIGEM PV"]);
}

/** ORIGEM PV pra exibição: espaços/tabs internos viram um espaço só (o
 * relatório traz, por ex., "01-WebServices/DIRETO\t(ShopLine/E-Rede)").
 * A classificação B2B/B2C continua usando o valor original. */
function origemPvExibicao(v: unknown): string | null {
  const s = toStringOrNull(v);
  return s === null ? null : s.replace(/\s+/g, " ").trim() || null;
}

function cicloDias(fim: Date | null, inicio: Date | null): number | null {
  if (!fim || !inicio) return null;
  const dias = (fim.getTime() - inicio.getTime()) / 86400000;
  return dias < 0 ? null : Math.round(dias * 1000) / 1000;
}

/** Nome da transportadora sem espaços repetidos; vazio vira null. */
function transportadoraNome(v: unknown): string | null {
  const s = toStringOrNull(v);
  return s === null ? null : s.replace(/\s+/g, " ").trim() || null;
}

/** "1  -000265156" (série - nota) -> "265156". Sem dígitos ou só zeros -> null. */
function numeroNf(v: unknown): string | null {
  const s = toStringOrNull(v);
  if (s === null) return null;
  const grupos = s.match(/\d+/g);
  if (!grupos) return null;
  const numero = grupos[grupos.length - 1]!.replace(/^0+/, "");
  return numero === "" ? null : numero.slice(0, 20);
}

export function mapPedidoRow(r: Row) {
  const canal = resolveCanalPedido(r);
  const nome = toStringOrNull(r["CLI NOME"]);
  const nomeOk = nome && !["#NAME?", "NAO LOCALIZADO"].includes(nome.toUpperCase()) ? nome : null;
  const pedEmissao = toDate(r["PED.EMISSAO"]);
  const dtRomaneio = toDate(r["DT.ROMANEIO"]);
  const dataEntregaTransp = toDate(r["DATA.ENTREGA.TRANSP"]);

  return [
    toStringOrNull(r["PEDIDO"]),
    toStringOrNull(r["CLIENTE"]),
    nomeOk,
    canal,
    origemPvExibicao(r["ORIGEM PV"]),
    toStringOrNull(r["STATUS.PEDIDO"]),
    toStringOrNull(r["STATUS.ENTREGA"]),
    toStringOrNull(r["STATUS.TRANSP"]),
    toNumber(r["QTD.PEDIDO"]),
    toNumber(r["QTD.ENTREGUE"]),
    toNumber(r["VOLUME"]),
    toDateOnlySqlString(pedEmissao),
    toDateOnlySqlString(r["DT.LIB.PED."]),
    toDateOnlySqlString(r["NF EMISSAO"]),
    toDateOnlySqlString(dtRomaneio),
    toDateOnlySqlString(dataEntregaTransp),
    toDateOnlySqlString(r["DATA.STATUS.TRANSP"]),
    toStringOrNull(r["AGENDA ENTREGA?"]),
    toStringOrNull(r["Risco"]),
    toStringOrNull(r["UF_ENTREGA"]),
    cicloDias(dtRomaneio, pedEmissao),
    cicloDias(dataEntregaTransp, pedEmissao),
    transportadoraNome(r["NOME.TRANSP"]),
    toStringOrNull(r["MUNICIPIO"]),
    toStringOrNull(r["LOJA"]),
    toNumber(r["PED.VALOR"]),
    toStringOrNull(r["REP.NOME"]),
    toStringOrNull(r["Descri Segmento"]),
    numeroNf(r["NR. NF"]),
  ];
}

const PEDIDOS_COLUMNS = `(pedido, cliente, cliente_nome, canal, origem_pv, status_pedido, status_entrega,
  status_transp, qtd_pedido, qtd_entregue, volume, ped_emissao, dt_lib_pedido, nf_emissao,
  dt_romaneio, data_entrega_transp, data_status_transp, agenda_entrega, risco, uf_entrega,
  ciclo_emissao_romaneio_dias, ciclo_emissao_entrega_dias, transportadora, municipio,
  loja, valor_pedido, representante, segmento, nr_nf)`;

/** `scopeToChannel` restringe a substituição a um canal só (usado pelo
 * preenchimento manual, onde cada envio da grade é de uma área B2B OU B2C
 * de cada vez -- sem isso, enviar a área B2C apagaria os pedidos B2B que já
 * estavam lá). O upload de planilha não usa essa opção porque o arquivo
 * sempre representa os dois canais de uma vez (via ORIGEM PV por linha). */
export async function ingestPedidosFromRows(
  conn: PoolConnection,
  rows: Row[],
  _opts?: { scopeToChannel?: "B2B" | "B2C" }
): Promise<number> {
  // CUMULATIVO (migration 028): cada pedido que reaparece no envio é
  // substituído (status/entrega mudam com o tempo), os novos entram e os
  // pedidos que não estão no envio ficam como estavam. `scopeToChannel`
  // (preenchimento manual por área) deixou de apagar o canal inteiro.
  return mergeByKey(conn, "pedidos", PEDIDOS_COLUMNS, rows.map(mapPedidoRow), ["pedido"], [0]);
}

/** Acha as abas pelas colunas, não pelo nome fixo: se existir uma aba com
 * "PEDIDO" chamada (ou parecida com) "BASE B2B"/"BASE B2C", cada uma vira
 * um canal; senão, é um extrato já combinado numa aba só (ex.: "Planilha1"),
 * cujo canal vem da coluna ORIGEM PV linha a linha (ver resolveCanalPedido). */
export async function ingestPedidos(conn: PoolConnection, buffer: Buffer): Promise<number> {
  const names = await listSheetNames(buffer);
  const nomeB2b = resolveSheetName(names, "BASE B2B");
  const nomeB2c = resolveSheetName(names, "BASE B2C");

  let rows: Row[];
  if (nomeB2b || nomeB2c) {
    const wanted = new Map<string, HeaderSpec>();
    if (nomeB2b) wanted.set(nomeB2b, { anchor: "PEDIDO" });
    if (nomeB2c) wanted.set(nomeB2c, { anchor: "PEDIDO" });
    const sheets = await loadSheetsStreaming(buffer, wanted);
    rows = [
      ...(nomeB2b ? (sheets.get(nomeB2b) ?? []).map((r) => ({ ...r, CANAL: "B2B" })) : []),
      ...(nomeB2c ? (sheets.get(nomeB2c) ?? []).map((r) => ({ ...r, CANAL: "B2C" })) : []),
    ];
  } else {
    rows = await loadRowsBySheet(buffer, "Planilha1", "PEDIDO");
  }

  return ingestPedidosFromRows(conn, rows);
}

function tempoSeparacaoHoras(geracao: Date | null, apontamento: Date | null): number | null {
  if (!geracao || !apontamento) return null;
  const h = (apontamento.getTime() - geracao.getTime()) / 3600000;
  return h < 0 ? null : Math.round(h * 1000) / 1000;
}

function agingHoras(liberacao: Date | null, apontamento: Date | null, status: number | null): number | null {
  if (!liberacao || !apontamento || status !== 2) return null;
  const h = (apontamento.getTime() - liberacao.getTime()) / 3600000;
  return h < 0 ? null : Math.round(h * 1000) / 1000;
}

/** Combina a data (sem hora) de "Dt Apontamet" com a hora de "Hr Apontamen"
 * (chega como datetime.time / string "HH:MM:SS" do Excel) -- mesma lógica
 * do clean_itens original. */
function combinaDataHora(data: Date | null, hora: unknown): Date | null {
  if (!data) return null;
  let h = 0, mnt = 0, s = 0;
  if (hora instanceof Date) {
    h = hora.getHours(); mnt = hora.getMinutes(); s = hora.getSeconds();
  } else if (typeof hora === "string" && /^\d{1,2}:\d{2}(:\d{2})?$/.test(hora.trim())) {
    const [hh, mm, ss] = hora.trim().split(":");
    h = Number(hh); mnt = Number(mm); s = Number(ss ?? 0);
  } else {
    return data;
  }
  const d = new Date(data);
  d.setHours(h, mnt, s, 0);
  return d;
}

/** Canal do item: usa a coluna CANAL se já vier definida na linha (upload
 * legado por aba, cruzamento feito com a tabela de pedidos, ou
 * preenchimento manual) -- senão "Canal não identificado". */
export function mapItemRow(r: Row) {
  const canal = toStringOrNull(r["CANAL"]) ?? "Canal não identificado";
  const dataGeracao = toDate(r["Data Geracao"]);
  const dtApontamet = toDate(r["Dt Apontamet"]);
  const dataLiberac = toDate(r["Data Liberac"]);
  const status = toNumber(r["Status"]);
  const apontamentoCompleto = combinaDataHora(dtApontamet, r["Hr Apontamen"]);

  return [
    toStringOrNull(r["Pedido"]),
    toStringOrNull(r["Ord. Separac"] ?? r["Ord. Separac."]),
    toStringOrNull(r["ITEM"] ?? r["Item"]),
    stdCode(r["Produto"]),
    toStringOrNull(r["Desc Prod"]),
    canal,
    toNumber(r["Qtd Liberada"]),
    toNumber(r["Qtd Apontada"]),
    toStringOrNull(r["Conferente"]),
    status,
    toDateTimeSqlString(dataGeracao),
    toDateTimeSqlString(dtApontamet),
    toDateTimeSqlString(dataLiberac),
    tempoSeparacaoHoras(dataGeracao, dtApontamet),
    agingHoras(dataLiberac, apontamentoCompleto, status),
    toNumber(r["Qtd.Embalag."]),
  ];
}

const ITENS_COLUMNS = `(pedido, ordem_separacao, item, produto, desc_prod, canal, qtd_liberada, qtd_apontada, conferente,
  status, data_geracao, dt_apontamet, data_liberac, tempo_separacao_horas, aging_horas, qtd_embalag)`;

/** Mesmo raciocínio de `ingestPedidosFromRows`: `scopeToChannel` restringe a
 * substituição a um canal só, para o preenchimento manual por área. */
export async function ingestItensFromRows(
  conn: PoolConnection,
  rows: Row[],
  _opts?: { scopeToChannel?: "B2B" | "B2C" }
): Promise<number> {
  const mapped = rows.filter((r) => !ehMaterialMeMp(r["Produto"])).map(mapItemRow);
  // CUMULATIVO (migration 028): a unidade é o ITEM da ORDEM DE SEPARAÇÃO
  // (Ord. Separac + ITEM) -- item que reaparece no envio é substituído
  // (apontamento, conferente e status mudam), item novo entra e o resto fica
  // (um envio com só parte de uma OS não apaga os outros itens dela). Linhas
  // antigas (sem OS gravada) dentro do período de geração do envio saem na
  // primeira carga nova, pra não duplicar.
  const geracoes = mapped.map((r) => r[10]).filter((d): d is string => typeof d === "string" && d.length >= 10).map((d) => d.slice(0, 10)).sort();
  if (geracoes.length) {
    await conn.query(
      "DELETE FROM itens_separacao WHERE ordem_separacao IS NULL AND DATE(data_geracao) BETWEEN ? AND ?",
      [geracoes[0], geracoes[geracoes.length - 1]]
    );
  }
  return mergeByKey(conn, "itens_separacao", ITENS_COLUMNS, mapped, ["ordem_separacao", "item"], [1, 2]);
}

/** Mesmo raciocínio de `ingestPedidos`: acha as abas pela coluna "Pedido",
 * não pelo nome fixo "PROD B2B"/"PROD B2C". */
export async function ingestItensSeparacao(conn: PoolConnection, buffer: Buffer): Promise<number> {
  const names = await listSheetNames(buffer);
  const nomeProdB2b = resolveSheetName(names, "PROD B2B");
  const nomeProdB2c = resolveSheetName(names, "PROD B2C");

  let rows: Row[];
  if (nomeProdB2b || nomeProdB2c) {
    const wanted = new Map<string, HeaderSpec>();
    if (nomeProdB2b) wanted.set(nomeProdB2b, { anchor: "Pedido" });
    if (nomeProdB2c) wanted.set(nomeProdB2c, { anchor: "Pedido" });
    const sheets = await loadSheetsStreaming(buffer, wanted);
    rows = [
      ...(nomeProdB2b ? (sheets.get(nomeProdB2b) ?? []).map((r) => ({ ...r, CANAL: "B2B" })) : []),
      ...(nomeProdB2c ? (sheets.get(nomeProdB2c) ?? []).map((r) => ({ ...r, CANAL: "B2C" })) : []),
    ];
  } else {
    // extrato combinado (ex.: conferentes_atual.xlsx) -- sem coluna de canal
    // própria; classificamos cruzando "Pedido" com o canal já cadastrado
    // na tabela de pedidos (upload de expedição feito antes deste).
    const [pedidoRows] = await conn.query<any[]>("SELECT pedido, canal FROM pedidos");
    const canalPorPedido = new Map<string, "B2B" | "B2C">(
      pedidoRows.map((p: any) => [p.pedido, p.canal])
    );
    const combinadas = await loadRowsBySheet(buffer, "Planilha1", "Pedido");
    rows = combinadas.map((r) => {
      const pedido = toStringOrNull(r["Pedido"]);
      const canal = (pedido && canalPorPedido.get(pedido)) || "Canal não identificado";
      return { ...r, CANAL: canal };
    });
  }

  return ingestItensFromRows(conn, rows);
}
