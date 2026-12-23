import { Planilha, type LinhaPlanilha } from "./xlsx";

/** Datas são tratadas em UTC de ponta a ponta: o dia da planilha é o dia da
 * tela, seja qual for o fuso do aparelho. */
export type Row = Record<string, unknown>;

/** Mesma normalização de nome usada por `resolveSheetName`, sobre uma
 * lista de nomes (usada pelo carregamento em streaming, que só sabe o nome
 * das abas antes de decidir quais vale a pena ler de verdade). */
function normSheetName(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

export function resolveSheetName(names: string[], nameOrCandidates: string | string[]): string | undefined {
  const candidates = Array.isArray(nameOrCandidates) ? nameOrCandidates : [nameOrCandidates];
  for (const name of candidates) {
    if (names.includes(name)) return name;
  }
  for (const name of candidates) {
    const target = normSheetName(name);
    const match = names.find((n) => normSheetName(n) === target);
    if (match) return match;
  }
  return undefined;
}

export function resolveSheetNameOrThrow(names: string[], nameOrCandidates: string | string[]): string {
  const resolved = resolveSheetName(names, nameOrCandidates);
  if (!resolved) {
    const wanted = Array.isArray(nameOrCandidates) ? nameOrCandidates.join(" / ") : nameOrCandidates;
    throw new Error(`Aba "${wanted}" não encontrada. Abas disponíveis no arquivo: ${names.join(", ")}`);
  }
  return resolved;
}

/** Linha do cabeçalho: número fixo, nome de uma coluna conhecida (âncora) ou
 * um teste sobre os títulos -- os dois últimos procuram nas primeiras linhas. */
export type HeaderSpec = number | { anchor: string; maxScan?: number } | { teste: (cabecalho: string[]) => boolean; maxScan?: number };

const titulo = (v: unknown) => String(v ?? "").trim();

/** Lê a aba com o cabeçalho pedido; null se ele não aparecer. */
function lerAba(p: Planilha, nome: string, header: HeaderSpec): Row[] | null {
  const maxScan = typeof header === "object" ? header.maxScan ?? 10 : Infinity;
  const ehCabecalho = (l: LinhaPlanilha) => {
    if (typeof header === "number") return l.numero === header;
    const cab = Array.from(l.celulas.slice(1), titulo);
    return "anchor" in header ? cab.includes(header.anchor) : header.teste(cab);
  };
  let titulos: (string | null)[] | null = null;
  const rows: Row[] = [];
  for (const l of p.linhas(nome)) {
    if (!titulos) {
      if (l.numero > maxScan) return null;
      // no modo `teste`, coluna de título apagado vira "(coluna N)" para ser reconhecida pelo conteúdo
      if (ehCabecalho(l)) titulos = Array.from(l.celulas, (c, i) => titulo(c) || (typeof header === "object" && "teste" in header && i > 0 ? `(coluna ${i})` : null));
      continue;
    }
    const obj: Row = {};
    let temValor = false;
    for (let i = 1; i < titulos.length; i++) {
      const k = titulos[i];
      const v = l.celulas[i] ?? null;
      if (!k || l.celulas.length <= i) continue;
      if (v !== null && v !== "") temValor = true;
      obj[k] = v;
    }
    if (temValor) rows.push(obj);
  }
  return titulos ? rows : null;
}

const nomes = (p: Planilha) => p.abas.map((a) => a.nome);

export async function listSheetNames(buffer: Uint8Array): Promise<string[]> {
  return nomes(new Planilha(buffer));
}

export async function loadSheetsStreaming(buffer: Uint8Array, wanted: Map<string, HeaderSpec>): Promise<Map<string, Row[]>> {
  const p = new Planilha(buffer);
  const saida = new Map<string, Row[]>();
  for (const [nome, header] of wanted) {
    if (!nomes(p).includes(nome)) continue;
    const rows = lerAba(p, nome, header);
    if (!rows) throw new Error(`Cabeçalho "${typeof header === "object" && "anchor" in header ? header.anchor : "esperado"}" não encontrado na aba "${nome}".`);
    saida.set(nome, rows);
  }
  return saida;
}

/** Coluna "escondida" com o nome da aba de origem (`comAba: true`). */
export const ABA_ORIGEM = "__ABA__";

/** Aba de matéria-prima/material de embalagem do Recebimento ("MP-ME GLP"...):
 * não entra em métrica nenhuma do dashboard. */
export function ehAbaMpMe(nome: unknown): boolean {
  return /\bMP\s*-?\s*ME\b|\bME\s*-?\s*MP\b/.test(String(nome ?? "").toUpperCase());
}

/** Todas as abas cujo cabeçalho passa no `teste`, na ordem do Excel. */
export async function loadSheetsByHeader(buffer: Uint8Array, teste: (cabecalho: string[]) => boolean, maxScan = 15): Promise<{ aba: string; rows: Row[] }[]> {
  const p = new Planilha(buffer);
  return nomes(p).flatMap((aba) => {
    const rows = lerAba(p, aba, { teste, maxScan });
    return rows ? [{ aba, rows }] : [];
  });
}

/** Junta as linhas de toda aba que tiver a coluna `anchor`. */
export async function loadRowsByAnchor(buffer: Uint8Array, anchor: string, maxScan = 10, opts?: { comAba?: boolean }): Promise<Row[]> {
  const p = new Planilha(buffer);
  let achou = false;
  const saida: Row[] = [];
  for (const aba of nomes(p)) {
    const rows = lerAba(p, aba, { anchor, maxScan });
    if (!rows) continue;
    achou = true;
    for (const r of rows) { if (opts?.comAba) r[ABA_ORIGEM] = aba; saida.push(r); }
  }
  if (!achou) throw new Error(`Nenhuma aba do arquivo tem uma coluna "${anchor}".`);
  return saida;
}

/** Uma aba só: a de nome conhecido, se tiver a coluna `anchor`; senão, a
 * primeira do arquivo que tiver. */
export async function loadRowsBySheet(buffer: Uint8Array, nameCandidates: string | string[], anchor: string, maxScan = 10): Promise<Row[]> {
  const p = new Planilha(buffer);
  const peloNome = resolveSheetName(nomes(p), nameCandidates);
  for (const aba of [...(peloNome ? [peloNome] : []), ...nomes(p)]) {
    const rows = lerAba(p, aba, { anchor, maxScan });
    if (rows) return rows;
  }
  const wanted = Array.isArray(nameCandidates) ? nameCandidates.join(" / ") : nameCandidates;
  throw new Error(`Aba "${wanted}" não encontrada e nenhuma outra aba tem a coluna "${anchor}". Abas disponíveis no arquivo: ${nomes(p).join(", ")}`);
}

/** Só pelo nome da aba, sem recorrer a outra; null se não existir. */
export async function loadRowsByExactSheet(buffer: Uint8Array, nameCandidates: string | string[], anchor: string, maxScan = 10): Promise<Row[] | null> {
  const p = new Planilha(buffer);
  const aba = resolveSheetName(nomes(p), nameCandidates);
  return aba ? lerAba(p, aba, { anchor, maxScan }) : null;
}

/** Código de produto pode vir como texto ("609.9810") ou número (76764).
 * Padroniza tudo para string, sem casas decimais artificiais (mesma regra
 * de `_std_code` no clean.py original). */
export function stdCode(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") {
    return Number.isInteger(v) ? String(v) : String(v);
  }
  return String(v).trim();
}

/** Código de material de embalagem (ME) ou matéria-prima (MP), ex.:
 * "ME3743.3", "MP 1020" -- não é produto acabado e fica FORA do dashboard
 * inteiro: as ingestões descartam essas linhas antes de gravar (a planilha
 * de Recebimento, por exemplo, traz uma aba "MP-ME GLP" junto das
 * transferências, e uma bobina de embalagem em "unidades" distorcia
 * totais, caixas e o Top produtos). Prefixo ME/MP seguido de número,
 * ignorando espaços e maiúsculas. Mesmo critério em SQL na migration 020. */
export function ehMaterialMeMp(v: unknown): boolean {
  if (v === null || v === undefined) return false;
  return /^(ME|MP)[\d.\-]/.test(String(v).replace(/\s+/g, "").toUpperCase());
}

/** Lote sem os zeros à esquerda ("08472901001" -> "8472901001"): umas
 * exportações trazem o zero e outras não, e a ordem FIFO (alfabética por
 * lote) furava misturando os dois formatos. Lote só de zeros vira "0".
 * Mesmo critério em SQL na migration 022 (dados já gravados). */
export function normalizaLote(v: unknown): string | null {
  const s = stdCode(v);
  if (s === null) return null;
  const semZeros = s.replace(/^0+/, "");
  return semZeros === "" ? "0" : semZeros;
}

export function toNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (v instanceof Date) return null;
  const s = String(v).trim();
  if (s === "" || s === "-") return null;
  const normalized = /,\d{1,2}$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

const PT_DATETIME = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

const PT_MONTH_YEAR = /^([a-zç]{3})[\/\-]?(\d{2}|\d{4})$/i;
const PT_MONTHS: Record<string, number> = {
  jan: 0, fev: 1, mar: 2, abr: 3, mai: 4, jun: 5,
  jul: 6, ago: 7, set: 8, out: 9, nov: 10, dez: 11,
};

/** Datas em formato "dd/mm/aaaa" ou "dd/mm/aaaa, HH:mm:ss" (texto, não
 * célula-data do Excel) -- mesmo padrão tratado com dayfirst=True no
 * pandas original. Também aceita "mmm-aa"/"mmm/aaaa" (ex.: "fev-27") --
 * formato comum em colunas de validade que só têm mês/ano, assumindo dia
 * 01 (mesma convenção que o próprio Excel usa por baixo desse formato de
 * exibição). Também aceita Date nativo (célula já formatada como data pelo
 * Excel) e valores ISO. */
export function toDate(v: unknown): Date | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  const s = String(v).trim();
  if (s === "" || s === "-" || s === "/  /") return null;
  const m = PT_DATETIME.exec(s);
  if (m) {
    const [, d, mo, y, h, mi, se] = m;
    return new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h ?? 0), Number(mi ?? 0), Number(se ?? 0)));
  }
  const my = PT_MONTH_YEAR.exec(s);
  if (my) {
    const mes = PT_MONTHS[my[1].toLowerCase()];
    if (mes !== undefined) {
      const anoRaw = Number(my[2]);
      const ano = anoRaw < 100 ? 2000 + anoRaw : anoRaw;
      return new Date(Date.UTC(ano, mes, 1));
    }
  }
  // ISO com hora e sem fuso ("2026-10-05 08:30") também vale como UTC
  const parsed = new Date(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s) ? `${s.replace(" ", "T")}Z` : s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function toDateOnlySqlString(v: unknown): string | null {
  const d = toDate(v);
  if (!d) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function toDateTimeSqlString(v: unknown): string | null {
  const d = toDate(v);
  if (!d) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export function toStringOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (s === "" || s === "-" || s === "nan" || s.toUpperCase() === "NAN") return null;
  return s;
}

/** Parser de texto delimitado (CSV) respeitando aspas -- mesma lógica de
 * quoting do parseTsv usado na grade de colar do Excel (campo entre aspas
 * duplas pode conter o delimitador, quebra de linha, e "" vira aspa
 * literal), só que aqui o delimitador é vírgula em vez de tab. */
function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i += 1; continue;
      }
      field += c; i += 1; continue;
    }
    if (c === '"' && field === "") { inQuotes = true; i += 1; continue; }
    if (c === delimiter) { row.push(field); field = ""; i += 1; continue; }
    if (c === "\r") { i += 1; continue; }
    if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; i += 1; continue; }
    field += c; i += 1;
  }
  row.push(field);
  rows.push(row);
  if (rows.length > 1 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === "") rows.pop();
  return rows;
}

/** Converte um arquivo .csv em linhas objeto (chave = cabeçalho da primeira
 * linha), mesmo tratamento de espaços nas pontas que `sheetToRows` aplica
 * às planilhas Excel. */
export function parseCsvRows(text: string): Row[] {
  // o Excel em português separa por ";", os outros por "," (vale o que mais aparece no cabeçalho)
  const limpo = text.replace(/^\uFEFF/, "");
  const primeira = limpo.split(/\r?\n/, 1)[0]!;
  const [headerLine, ...dataLines] = parseDelimited(limpo, primeira.split(";").length > primeira.split(",").length ? ";" : ",");
  if (!headerLine) return [];
  const headers = headerLine.map((h) => h.trim());
  return dataLines
    .filter((cells) => cells.some((c) => c.trim() !== ""))
    .map((cells) => {
      const obj: Row = {};
      headers.forEach((key, i) => {
        if (!key) return;
        obj[key] = cells[i] ?? null;
      });
      return obj;
    });
}

/** Converte um arquivo .json em linhas objeto -- aceita tanto o formato
 * `{columns: string[], rows: unknown[][]}` (como os extratos exportados
 * direto do Protheus) quanto uma lista de objetos `[{...}, {...}]`. */
export function parseJsonRows(text: string): Row[] {
  const data = JSON.parse(text);
  if (Array.isArray(data)) {
    return data.map((r) => (r && typeof r === "object" ? (r as Row) : {}));
  }
  if (data && typeof data === "object" && Array.isArray((data as any).columns) && Array.isArray((data as any).rows)) {
    const columns: string[] = (data as any).columns;
    const rows: unknown[][] = (data as any).rows;
    return rows.map((cells) => {
      const obj: Row = {};
      columns.forEach((key, i) => { if (key) obj[key] = cells[i] ?? null; });
      return obj;
    });
  }
  throw new Error('JSON inválido: esperado uma lista de objetos ou {"columns": [...], "rows": [...]}.');
}
