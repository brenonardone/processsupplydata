import type { PoolConnection } from "mysql2/promise";
import { loadRowsByAnchor, stdCode, toDateOnlySqlString, toNumber, toStringOrNull, type Row, ehMaterialMeMp, ehAbaMpMe, ABA_ORIGEM } from "./xlsxUtil.js";
import { mergeByKey } from "./dbInsert.js";
import { codigoNormalizado } from "../kpis/caixas.js";

const CARRETAS_COLUMNS = `(nf, data, turno, placa, motorista, transportadora, hora_saida,
  itens_linhas, qtd_total, paletes, lacre, responsavel, conferente_receb)`;
const PRODUTOS_COLUMNS = "(nf, codigo, descricao, qtd_enviada, linhas_lotes)";
const ITENS_COLUMNS = "(nf, codigo, qtd_receb)";

function horaSaidaToHHMM(v: unknown): string | null {
  if (v instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(v.getHours())}:${pad(v.getMinutes())}`;
  }
  const s = toStringOrNull(v);
  if (!s) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
}

/** Agrupa o log item-a-item (produto/lote/palete por linha) em carretas
 * (grão = 1 linha por NF de transferência) e no ranking de produtos
 * transferidos -- mesma regra de clean_recebimento/clean_recebimento_produtos
 * no pipeline Python original. Usado tanto para o log vindo de planilha
 * quanto digitado/colado na grade manual (mesmas colunas). */
export function agruparRecebimento(rows: Row[]) {
  type Grupo = {
    nf: string; data: string | null; turno: string | null; placa: string | null;
    motorista: string | null; transportadora: string | null; horaSaida: string | null;
    responsavel: string | null; conferenteReceb: string | null; lacre: string | null;
    itensLinhas: number; qtdTotal: number; paletes: Set<string>;
  };
  const grupos = new Map<string, Grupo>();

  for (const r of rows) {
    const nfRaw = r["NFT"];
    const nf = typeof nfRaw === "number" ? String(Math.trunc(nfRaw)) : String(nfRaw ?? "").trim();
    if (!nf) continue;
    let g = grupos.get(nf);
    if (!g) {
      g = {
        nf,
        data: toDateOnlySqlString(r["DATA"]),
        turno: toStringOrNull(r["TURNO"]),
        placa: toStringOrNull(r["PLACA"]),
        motorista: toStringOrNull(r["MOTORISTA"]),
        transportadora: toStringOrNull(r["TRANSPORTADORA"]),
        horaSaida: horaSaidaToHHMM(r["HORA SAIDA"]),
        responsavel: toStringOrNull(r["RESPONSÁVEL"] ?? r["RESPONSÁVEL "]),
        conferenteReceb: toStringOrNull(r["RESPONSÁVEL RECEB."]),
        lacre: toStringOrNull(r["LACRE"]),
        itensLinhas: 0,
        qtdTotal: 0,
        paletes: new Set(),
      };
      grupos.set(nf, g);
    }
    g.itensLinhas += 1;
    g.qtdTotal += toNumber(r["QTD. ENVIADA"]) ?? 0;
    const palete = toStringOrNull(r["PALETE"]);
    if (palete) g.paletes.add(palete);
  }

  const carretas = [...grupos.values()].map((g) => [
    g.nf, g.data, g.turno, g.placa, g.motorista, g.transportadora, g.horaSaida,
    g.itensLinhas, g.qtdTotal, g.paletes.size, g.lacre, g.responsavel, g.conferenteReceb,
  ]);

  // Por NF × produto (e não mais agregado por produto): o ranking de produtos
  // é somado na consulta (kpis/recebimento.ts), e assim dá pra substituir só
  // as NFs que reaparecem num envio cumulativo (migration 028).
  const produtos = new Map<string, { nf: string; codigo: string; descricao: string | null; qtd: number; linhas: number }>();
  for (const r of rows) {
    const codigo = stdCode(r["CÓDIGO"]);
    if (!codigo) continue;
    const nfRaw = r["NFT"];
    const nf = typeof nfRaw === "number" ? String(Math.trunc(nfRaw)) : String(nfRaw ?? "").trim();
    if (!nf) continue;
    const chave = nf + "\u0000" + codigo;
    let p = produtos.get(chave);
    if (!p) {
      p = { nf, codigo, descricao: toStringOrNull(r["DESCRIÇÃO"]), qtd: 0, linhas: 0 };
      produtos.set(chave, p);
    }
    p.qtd += toNumber(r["QTD. ENVIADA"]) ?? 0;
    p.linhas += 1;
  }
  const produtosRows = [...produtos.values()].map((p) => [p.nf, p.codigo, p.descricao, p.qtd, p.linhas]);

  // NF × produto × unidades RECEBIDAS, base das caixas (ver kpis/caixas.ts).
  // Separado de propósito do qtd_total/qtd_enviada acima (que seguem usando
  // QTD. ENVIADA, sem mudança): aqui vale "QTDA RECEB." e, se vazia, cai pra
  // "QTD. ENVIADA". Linha sem código não é descartada -- entra como um
  // produto sem fator (estimado pela média), pra não perder unidade.
  const itens = new Map<string, number>();
  for (const r of rows) {
    const nfRaw = r["NFT"];
    const nf = typeof nfRaw === "number" ? String(Math.trunc(nfRaw)) : String(nfRaw ?? "").trim();
    if (!nf) continue;
    const codigo = codigoNormalizado(stdCode(r["CÓDIGO"])) ?? "(SEM CÓDIGO)";
    const unidades = toNumber(r["QTDA RECEB."]) ?? toNumber(r["QTD. ENVIADA"]) ?? 0;
    const chave = nf + "\u0000" + codigo;
    itens.set(chave, (itens.get(chave) ?? 0) + unidades);
  }
  const itensRows = [...itens.entries()].map(([chave, qtd]) => {
    const [nf, codigo] = chave.split("\u0000");
    return [nf, codigo, qtd];
  });

  return { carretas, produtosRows, itensRows };
}

export async function ingestRecebimentoFromRows(conn: PoolConnection, rows: Row[]): Promise<number> {
  // ME/MP (aba "MP-ME GLP") fora: NF só com ME/MP some inteira, NF mista
  // fica só com os produtos acabados -- ver ehMaterialMeMp.
  const { carretas, produtosRows, itensRows } = agruparRecebimento(rows.filter((r) => !ehMaterialMeMp(r["CÓDIGO"])));
  // CUMULATIVO (migration 028): a unidade é a NF de transferência -- NF que
  // reaparece é substituída (carreta, produtos e caixas), NF nova entra, o
  // resto do histórico fica. Linhas antigas do ranking de produtos (sem NF,
  // agregadas por código) saem na primeira carga nova: o ranking é refeito
  // a partir das NFs gravadas daqui pra frente.
  await conn.query("DELETE FROM recebimento_produtos WHERE nf IS NULL");
  await mergeByKey(conn, "carretas", CARRETAS_COLUMNS, carretas, ["nf"], [0]);
  await mergeByKey(conn, "recebimento_produtos", PRODUTOS_COLUMNS, produtosRows, ["nf"], [0]);
  await mergeByKey(conn, "recebimento_itens", ITENS_COLUMNS, itensRows, ["nf"], [0]);
  return carretas.length;
}

/** Junta as linhas de toda aba que tiver a coluna "NFT" -- em vez de
 * depender do nome da(s) aba(s) (que muda de exportação pra exportação:
 * duas abas "CONTROLE DE TRANSF. EG X GLP" + "MP-ME GLP" numa, um extrato
 * combinado numa "Planilha1" só em outra), o que importa é a coluna
 * existir; a ordem/nome das outras colunas na planilha não afeta nada,
 * cada valor é lido pelo nome do cabeçalho. Cobre os dois formatos de
 * graça: no de 2 abas, as duas têm "NFT" e entram; no combinado, só a
 * aba com os dados entra. Descarta linhas sem data/NF -- mesma regra de
 * _unifica_transferencias no clean.py original. */
export async function ingestRecebimento(conn: PoolConnection, buffer: Buffer): Promise<number> {
  // A aba "MP-ME GLP" (matéria-prima / material de embalagem) também tem a
  // coluna NFT, mas não entra em métrica nenhuma -- descartada pelo nome.
  const rows = await loadRowsByAnchor(buffer, "NFT", 10, { comAba: true });
  const filtradas = rows.filter((r) => !ehAbaMpMe(r[ABA_ORIGEM]) && toStringOrNull(r["DATA"]) && toStringOrNull(r["NFT"]));
  return ingestRecebimentoFromRows(conn, filtradas);
}

// ---------------------------------------------------------------------------
// RESUMO POR CARRETA (aba "CONTROLE DE TRANSF - ENVIO") -- 1 linha por NF,
// já vem pronta (não precisa agrupar), com valor total em R$ e qtd de
// paletes -- dado que o log item-a-item não tem. Tabela separada de
// `carretas` porque é uma fonte de dado diferente, com grão igual mas
// colunas diferentes (aqui não tem detalhe de produto/item).
// ---------------------------------------------------------------------------

const RESUMO_COLUMNS = `(nf, data, origem, destino, veiculo, solicitante_carro_extra, turno,
  placa, motorista, valor_nf, qtd_paletes, lacre, responsavel)`;

export function mapResumoRow(r: Row) {
  const nfRaw = r["N° NF"];
  const nf = typeof nfRaw === "number" ? String(Math.trunc(nfRaw)) : String(nfRaw ?? "").trim();
  return [
    nf,
    toDateOnlySqlString(r["DATA"]),
    toStringOrNull(r["ORIGEM"]),
    toStringOrNull(r["DESTINO"]),
    toStringOrNull(r["VEICULO"]),
    toStringOrNull(r["SOLICITANTE CARRO EXTRA"]),
    toStringOrNull(r["TURNO"]),
    toStringOrNull(r["PLACA"]),
    toStringOrNull(r["MOTORISTA"]),
    toNumber(r["TOTAL R$ NF"]),
    toNumber(r["QTD PALETES"]),
    toStringOrNull(r["LACRE"]),
    toStringOrNull(r["RESPONSÁVEL"]),
  ];
}

export async function ingestRecebimentoResumoFromRows(conn: PoolConnection, rows: Row[]): Promise<number> {
  const validas = rows.filter((r) => toStringOrNull(r["N° NF"]) !== null);
  // CUMULATIVO (migration 028): por NF.
  return mergeByKey(conn, "recebimento_resumo", RESUMO_COLUMNS, validas.map(mapResumoRow), ["nf"], [0]);
}

/** Mesmo raciocínio de `ingestRecebimento`: junta as linhas de toda aba que
 * tiver a coluna "N° NF", sem depender do nome da aba (que tanto pode ser
 * "CONTROLE DE TRANSF - ENVIO" quanto um extrato combinado numa
 * "Planilha1") nem do número exato da linha do cabeçalho -- na aba
 * original o título mesclado "CONTROLE DE ENVIOS E TRANSFERÊNCIAS" (com uma
 * célula de fórmula "VALOR TOTAL" somando a coluna toda) empurra o
 * cabeçalho de verdade pra linha 2. */
export async function ingestRecebimentoResumo(conn: PoolConnection, buffer: Buffer): Promise<number> {
  const rows = await loadRowsByAnchor(buffer, "N° NF");
  const soMpMe = await nfsSoMpMe(buffer);
  return ingestRecebimentoResumoFromRows(conn, rows.filter((r) => !soMpMe.has(nfTexto(r["N° NF"]))));
}

function nfTexto(v: unknown): string {
  return typeof v === "number" ? String(Math.trunc(v)) : String(v ?? "").trim();
}

/** NFs que aparecem SÓ na aba "MP-ME GLP" do mesmo arquivo (carreta só de
 * matéria-prima/embalagem) -- saem do resumo em R$ também. NF que tem
 * produto acabado na aba de transferências continua (o valor da NF não
 * vem separado por item, então não dá pra descontar a parte de MP/ME).
 * Arquivo sem abas com NFT (ex.: extrato só do resumo) -> nada a tirar. */
async function nfsSoMpMe(buffer: Buffer): Promise<Set<string>> {
  let rows: Row[];
  try {
    rows = await loadRowsByAnchor(buffer, "NFT", 10, { comAba: true });
  } catch {
    return new Set();
  }
  const mpMe = new Set<string>(), outras = new Set<string>();
  for (const r of rows) {
    const nf = nfTexto(r["NFT"]);
    if (!nf) continue;
    (ehAbaMpMe(r[ABA_ORIGEM]) ? mpMe : outras).add(nf);
  }
  return new Set([...mpMe].filter((nf) => !outras.has(nf)));
}
