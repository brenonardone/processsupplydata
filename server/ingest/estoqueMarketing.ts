import type { PoolConnection } from "mysql2/promise";
import { loadSheetsByHeader, stdCode, toDateOnlySqlString, toNumber, toStringOrNull, type Row, ehMaterialMeMp } from "./xlsxUtil.js";
import { replaceAll } from "./dbInsert.js";

const COLUMNS = "(data_entrada, codigo, descricao, categoria, marca, quantidade, endereco, nf, aba, palete, caixa, observacao)";

/** Coluna cujo cabeçalho começa com `prefixo` (ignora °/º/acentos e caixa) --
 * "N° do palete" / "Nº do palete" / "N° Caixa" variam entre versões. */
function porPrefixo(r: Row, prefixo: RegExp): unknown {
  const k = Object.keys(r).find((c) => prefixo.test(c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim()));
  return k ? r[k] : null;
}

export function mapEstoqueMarketingRow(r: Row) {
  return [
    toDateOnlySqlString(r["Data entrada"]),
    stdCode(r["Código"]),
    toStringOrNull(r["Descrição"]),
    toStringOrNull(r["Categoria"]),
    toStringOrNull(r["Marca"]),
    toNumber(r["Quantidade"]),
    toStringOrNull(r["Endereço Prat."]),
    toStringOrNull(r["NF"]),
    toStringOrNull(r["ABA"]) ?? "Mkt",
    toStringOrNull(porPrefixo(r, /^n.{0,2}\s*do palete/i)),
    toStringOrNull(porPrefixo(r, /^n.{0,2}\s*caixa/i)),
    toStringOrNull(r["Observação"])?.slice(0, 255) ?? null,
  ];
}

const linhaValida = (r: Row) => toStringOrNull(r["Código"]) !== null && !ehMaterialMeMp(r["Código"]);

export async function ingestEstoqueMarketingFromRows(conn: PoolConnection, rows: Row[]): Promise<number> {
  return replaceAll(conn, "estoque_marketing", COLUMNS, rows.filter(linhaValida).map(mapEstoqueMarketingRow));
}

/** "Endereço Prat." / "ENDERECO PRAT" / "Endereço  Prat" (e acentos em NFD,
 * de arquivo salvo no Mac) -> "endereco prat" -- para achar e casar as
 * colunas sem depender da grafia exata do cabeçalho. */
const normCab = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[.:°º]/g, " ").replace(/\s+/g, " ").trim();

/** Nome canônico (o que o mapEstoqueMarketingRow lê) de cada coluna conhecida. */
const CANONICAS: [RegExp, string][] = [
  [/^data( de)? entrada$/, "Data entrada"], [/^(codigo|cod)$/, "Código"], [/^descricao$/, "Descrição"], [/^categoria$/, "Categoria"],
  [/^marca$/, "Marca"], [/^(quantidade|qtd|qtde)$/, "Quantidade"], [/^endereco( prat(eleira)?)?$/, "Endereço Prat."], [/^nf$/, "NF"],
  [/^(observacao|observacoes|obs)$/, "Observação"],
];
function canonizar(r: Row): Row {
  const o: Row = {};
  for (const [k, v] of Object.entries(r)) {
    const n = normCab(k);
    const canon = CANONICAS.find(([re]) => re.test(n))?.[1];
    o[canon ?? k] = v;
  }
  return o;
}

/** Aba de estoque = cabeçalho com Quantidade e mais Código, Descrição ou
 * Endereço (o "Catálogo" tem Código/Descrição mas não Quantidade; "Listas"
 * não tem nada disso). Não exige o título "Código": numa planilha real ele
 * foi sobrescrito por um link colado na célula B1 (ver acharColunaCodigo). */
const ehAbaDeEstoque = (cab: string[]) => {
  const n = cab.map(normCab);
  return n.some((c) => /^(quantidade|qtd|qtde)$/.test(c)) && n.some((c) => /^(codigo|cod|descricao)$|^endereco/.test(c));
};

/** Valor com cara de código de produto: MK1537, MR5534, IM002, HP01, 6099587. */
const PARECE_CODIGO = /^[a-z]{0,4}\d{2,}[a-z0-9-]*$/i;
const ehConhecida = (k: string) => CANONICAS.some(([re]) => re.test(normCab(k))) || /^n.{0,2}\s*(do )?(palete|caixa)/i.test(normCab(k));

/** Aba sem a coluna "Código" pelo título: procura a coluna do código pelo
 * CONTEÚDO -- primeiro a coluna logo antes de "Descrição" (o lugar dela na
 * planilha oficial), depois qualquer coluna de título desconhecido -- que
 * tenha pelo menos 80% dos valores com cara de código de produto. Na
 * planilha oficial atual o título da coluna B da "Mk - Mkt" é um link do
 * SharePoint (fica assim, decisão da operação) -- é o caso normal, sem aviso. */
function acharColunaCodigo(rs: Row[]): string | null {
  const chaves = rs.length ? Object.keys(rs[0]!) : [];
  if (chaves.some((k) => /^(codigo|cod)$/.test(normCab(k)))) return null;
  const iDesc = chaves.findIndex((k) => normCab(k) === "descricao");
  const candidatas = [...new Set([...(iDesc > 0 ? [chaves[iDesc - 1]!] : []), ...chaves.filter((k) => !ehConhecida(k))])];
  for (const k of candidatas) {
    const vals = rs.map((r) => r[k]).filter((v) => v !== null && v !== undefined && String(v).trim() !== "");
    if (vals.length >= 3 && vals.filter((v) => PARECE_CODIGO.test(String(v).trim())).length >= vals.length * 0.8) return k;
  }
  return null;
}
const encurta = (s: string, n = 45) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const ehLink = (s: string) => /^https?:\/\//i.test(s.trim());
/** "MR", "MR - Vestuário", "Estoque MR"... -> MR; o resto (Mk - Mkt, ESTOQ...) -> Mkt. */
const abaDe = (nome: string) => (/\bmr\b/.test(normCab(nome)) ? "MR" : "Mkt");

/** Resultado do envio com quantas linhas vieram de cada aba (aparece na tela de upload). */
export interface ResultadoMarketing { linhas: number; detalhe: string }

/** Snapshot do estoque de material de marketing (bolsas, uniformes, brindes)
 * -- mesma semântica de "foto atual" que armazenagem_estoque: cada envio
 * substitui o anterior por inteiro. A planilha oficial tem duas abas de
 * estoque com o mesmo cabeçalho: "Mk - Mkt" (antes chamada ESTOQ) e "MR"
 * (vestuário/coqueteleiras, geralmente na rua Y, com palete/caixa/observação
 * e linhas ainda sem endereço) -- as duas entram, marcadas em `aba` (MR
 * pelo nome da aba; qualquer outra aba de estoque conta como Mkt). A aba
 * "Catálogo" só alimenta Descrição/Categoria/Marca por fórmula (já lemos o
 * resultado em cache) e "Listas" é lista de apoio de dropdown. */
export async function ingestEstoqueMarketing(conn: PoolConnection, buffer: Buffer): Promise<ResultadoMarketing> {
  // Todas as abas de estoque entram, achadas pelo CABEÇALHO e não pelo nome:
  // antes a aba principal só era achada com o nome "ESTOQ"/"Mk - Mkt" e a
  // coluna "Endereço Prat." escritos exatamente assim -- qualquer diferença
  // fazia cair na primeira aba com essa coluna (a MR), que entrava duas vezes
  // e a Mkt ficava de fora.
  const abas = await loadSheetsByHeader(buffer, ehAbaDeEstoque);
  if (!abas.length) throw new Error("nenhuma aba com as colunas de estoque (Quantidade e Código/Descrição/Endereço — abas Mk - Mkt e MR).");
  const rows: Row[] = [];
  const contagem: string[] = [], avisos: string[] = [];
  for (const { aba, rows: rs } of abas) {
    // título da coluna do código apagado/sobrescrito: acha pelo conteúdo e avisa
    const semTitulo = acharColunaCodigo(rs);
    const base = semTitulo ? rs.map((r) => { const o: Row = {}; for (const [k, v] of Object.entries(r)) o[k === semTitulo ? "Código" : k] = v; return o; }) : rs;
    // título = link do SharePoint é o formato atual da planilha: lê sem avisar;
    // outro título (ou em branco) só é informado, para conferir
    if (semTitulo && !ehLink(semTitulo)) {
      const tem = semTitulo.startsWith("(coluna ") ? "título em branco" : `título "${encurta(semTitulo)}"`;
      avisos.push(`na aba "${aba}" a coluna do código (${tem}) foi reconhecida pelo conteúdo`);
    }
    const validas = base.map(canonizar).filter(linhaValida).map((r) => ({ ...r, ABA: abaDe(aba) }));
    if (!validas.length && rs.length) avisos.push(`a aba "${aba}" não teve nenhuma linha com código de produto`);
    rows.push(...validas);
    contagem.push(`${aba}: ${validas.length.toLocaleString("pt-BR")}`);
  }
  const linhas = await ingestEstoqueMarketingFromRows(conn, rows);
  return { linhas, detalhe: `Linhas por aba — ${contagem.join(" · ")}.${avisos.length ? ` Obs.: ${avisos.join("; ")}.` : ""}` };
}
