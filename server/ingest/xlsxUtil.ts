import ExcelJS from "exceljs";
import { randomUUID } from "crypto";
import { promises as fsp } from "fs";
import os from "os";
import path from "path";

export type Row = Record<string, unknown>;

/** Resolve o valor "de exibição" de uma célula: formulas usam o resultado
 * em cache (mesmo comportamento do openpyxl usado no pipeline Python
 * original -- nunca recalculamos fórmulas, só lemos o valor já resolvido). */
function cellToValue(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === "object") {
    if ("result" in (v as any)) return cellToValue((v as any).result);
    if ("richText" in (v as any)) {
      return (v as any).richText.map((t: any) => t.text).join("");
    }
    if ("text" in (v as any)) return (v as any).text;
    if ("error" in (v as any)) return null;
    // fórmula sem resultado em cache (ex.: linha-molde de uma planilha
    // template, nunca recalculada pelo Excel porque a célula de referência
    // está vazia) -- tratamos como célula vazia em vez de devolver o objeto
    // da fórmula como se fosse dado real (isso já causou contagem de
    // centenas de linhas fantasma numa planilha real; ver auditoria do
    // Controle_Estoque_Marketing.xlsx).
    if ("formula" in (v as any)) return null;
  }
  return v;
}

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

/** A tipagem do ExcelJS não declara `.name`/`.id` em `WorksheetReader`,
 * mas em tempo de execução eles vêm preenchidos (casados com `workbook.xml`
 * + rels) antes de qualquer linha ser lida -- ver worksheet-reader.js /
 * workbook-reader.js na própria lib. */
type NamedWorksheetReader = InstanceType<typeof ExcelJS.stream.xlsx.WorksheetReader> & { name: string };

/** Escreve o buffer recebido do upload (multer memoryStorage) num arquivo
 * temporário e devolve o caminho -- o `WorkbookReader` em streaming, quando
 * usado como iterador assíncrono (o jeito que a gente usa aqui pra poder
 * pular aba sem ler ela), tem um bug real da própria lib com um
 * `Readable.from(buffer)` como entrada: em arquivos sem `sharedStrings.xml`
 * (comuns em planilhas sem nenhum texto compartilhado), a aba acaba sendo
 * processada antes de `xl/workbook.xml` e o parser quebra com "Cannot read
 * properties of undefined (reading 'sheets')". Passando um caminho de
 * arquivo em vez do stream em memória (o mesmo `fs.createReadStream` que a
 * própria lib usa internamente) o bug não aparece -- confirmado testando os
 * dois caminhos com o arquivo real que disparou o erro. */
/** Alguns exports (WMS, openpyxl, outras ferramentas) gravam as planilhas
 * (`xl/worksheets/*.xml`) ANTES do índice das abas (`xl/workbook.xml` e
 * `xl/_rels/workbook.xml.rels`). O leitor em streaming do ExcelJS depende
 * de ler o índice primeiro: sem isso, ou cai com "Cannot read properties of
 * undefined (reading 'sheets')" -- de forma INTERMITENTE, o mesmo arquivo
 * ora sobe ora não --, ou lê a aba com nome genérico ("Sheet1") e a
 * importação termina com 0 linhas. Aqui o zip é reordenado em memória (sem
 * descomprimir nem mexer nos dados de nenhuma entrada): índice das abas
 * primeiro, o resto na ordem original. Arquivo já na ordem do Excel (ou
 * zip64/ilegível) volta intacto. */
export function reordenarEntradasXlsx(buf: Buffer): Buffer {
  const EOCD_SIG = 0x06054b50, CD_SIG = 0x02014b50;
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) { eocd = i; break; }
  }
  if (eocd < 0) return buf;
  const total = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (total === 0xffff || cdOffset === 0xffffffff || cdOffset >= buf.length) return buf;

  interface Entrada { nome: string; cdPos: number; cdLen: number; off: number; ini: number; fim: number }
  const entradas: Entrada[] = [];
  let p = cdOffset;
  for (let i = 0; i < total; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== CD_SIG) return buf;
    const n = buf.readUInt16LE(p + 28), e = buf.readUInt16LE(p + 30), c = buf.readUInt16LE(p + 32);
    entradas.push({ nome: buf.toString("utf8", p + 46, p + 46 + n), cdPos: p, cdLen: 46 + n + e + c, off: buf.readUInt32LE(p + 42), ini: 0, fim: 0 });
    p += 46 + n + e + c;
  }
  // Cada entrada ocupa do seu offset até o offset da próxima (ou o início do
  // diretório central) -- inclui o "data descriptor", se houver.
  const fisica = [...entradas].sort((a, b) => a.off - b.off);
  fisica.forEach((en, i) => { en.ini = en.off; en.fim = i + 1 < fisica.length ? fisica[i + 1].off : cdOffset; });

  const pos = (nome: string) => fisica.findIndex((en) => en.nome === nome);
  const iRels = pos("xl/_rels/workbook.xml.rels"), iWb = pos("xl/workbook.xml");
  const iSheet = fisica.findIndex((en) => /^xl\/worksheets\/[^/]+\.xml$/.test(en.nome));
  if (iRels < 0 || iWb < 0 || iSheet < 0) return buf;
  if (iRels < iWb && iWb < iSheet) return buf; // já na ordem do Excel

  const prioridade = ["[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels", "xl/workbook.xml", "xl/sharedStrings.xml", "xl/styles.xml"];
  const nova = [
    ...prioridade.map((n) => fisica.find((en) => en.nome === n)).filter((en): en is Entrada => !!en),
    ...fisica.filter((en) => !prioridade.includes(en.nome)),
  ];
  const partes: Buffer[] = [];
  const novoOff = new Map<Entrada, number>();
  let atual = 0;
  for (const en of nova) {
    novoOff.set(en, atual);
    partes.push(buf.subarray(en.ini, en.fim));
    atual += en.fim - en.ini;
  }
  const cdNovo = atual;
  for (const en of nova) {
    const copia = Buffer.from(buf.subarray(en.cdPos, en.cdPos + en.cdLen));
    copia.writeUInt32LE(novoOff.get(en)!, 42);
    partes.push(copia);
    atual += en.cdLen;
  }
  const fimEocd = Buffer.from(buf.subarray(eocd));
  fimEocd.writeUInt32LE(atual - cdNovo, 12);
  fimEocd.writeUInt32LE(cdNovo, 16);
  partes.push(fimEocd);
  return Buffer.concat(partes);
}

async function withTempXlsxFile<T>(buffer: Buffer, fn: (filePath: string) => Promise<T>): Promise<T> {
  const filePath = path.join(os.tmpdir(), `xlsx-upload-${randomUUID()}.xlsx`);
  try {
    await fsp.writeFile(filePath, reordenarEntradasXlsx(buffer));
    return await fn(filePath);
  } finally {
    await fsp.unlink(filePath).catch(() => {});
  }
}

async function listSheetNamesFromPath(filePath: string): Promise<string[]> {
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(filePath, {});
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  for await (const _worksheetReader of reader) {
    // não usamos o conteúdo aqui -- só drenamos o stream até o fim para que
    // `reader.model.sheets` (abaixo) fique populado.
  }
  // A ordem de chegada das abas no zip (ordem física dos arquivos
  // xl/worksheets/sheetN.xml) NÃO é necessariamente a ordem de exibição das
  // abas no Excel -- se o usuário reordenou/arrastou abas na planilha, a
  // ordem física diverge da ordem declarada em `xl/workbook.xml` (que é o
  // que `wb.worksheets` usa no carregamento eager). Usamos
  // `reader.model.sheets`, montado a partir de `workbook.xml` assim que o
  // parse termina, pra manter a mesma ordem/semântica do fallback "primeira
  // aba do arquivo" já usado em vários tipos de upload.
  const model = (reader as unknown as { model?: { sheets?: { name: string }[] } }).model;
  return (model?.sheets ?? []).map((s) => s.name);
}

/** Lista os nomes das abas do arquivo sem processar nenhuma linha (passo
 * "barato" do carregamento em duas passadas -- ver `loadSheetsStreaming`).
 * Como o `WorkbookReader` só monta o `Row`/`Cell` de uma aba se o
 * consumidor efetivamente ler ela (`.read()` ou iterar), pular todas as
 * abas aqui custa só a descompactação do zip, não o parse SAX linha a
 * linha -- é isso que torna esse passo barato mesmo em arquivos com abas
 * enormes e não usadas. */
export async function listSheetNames(buffer: Buffer): Promise<string[]> {
  return withTempXlsxFile(buffer, listSheetNamesFromPath);
}

/** Número fixo da linha de cabeçalho (quando é sempre a mesma, ex.: linha 1
 * na maioria dos relatórios), ou um "âncora": o nome de uma coluna
 * conhecida a procurar dentro das primeiras `maxScan` linhas -- usado nos
 * relatórios com título mesclado antes do cabeçalho, cujo número de linha
 * já mudou entre exportações (ex.: título ganhou mais uma linha e empurrou
 * o cabeçalho de "DEVOLUÇÃO" da linha 3 pra 4). Buscar pelo nome evita
 * quebrar de novo se isso acontecer outra vez. */
export type HeaderSpec = number | { anchor: string; maxScan?: number } | { teste: (cabecalho: string[]) => boolean; maxScan?: number };

/** Tenta ler a aba com o cabeçalho pedido -- devolve `null` (em vez de
 * lançar) se for busca por âncora e ela não aparecer dentro de `maxScan`
 * linhas, pra permitir ao chamador tentar a âncora em outras abas do mesmo
 * arquivo (ver `loadRowsByAnchor`) sem pagar o custo de parsear a aba
 * inteira à toa. */
async function tryStreamWorksheetToRows(ws: NamedWorksheetReader, header: HeaderSpec): Promise<Row[] | null> {
  const headers: (string | null)[] = [];
  const rows: Row[] = [];
  const fixedRow = typeof header === "number" ? header : null;
  const anchor = typeof header === "object" && "anchor" in header ? header.anchor : null;
  const teste = typeof header === "object" && "teste" in header ? header.teste : null;
  const maxScan = typeof header === "object" ? header.maxScan ?? 10 : Infinity;
  let headerRowNumber: number | null = null;

  for await (const row of ws) {
    const rowNumber = row.number;

    if (headerRowNumber === null) {
      let isHeaderRow = fixedRow !== null && rowNumber === fixedRow;
      if (!isHeaderRow && anchor !== null) {
        row.eachCell({ includeEmpty: true }, (cell) => {
          if (String(cellToValue(cell.value) ?? "").trim() === anchor) isHeaderRow = true;
        });
      }
      if (!isHeaderRow && teste !== null) {
        const cab: string[] = [];
        row.eachCell({ includeEmpty: true }, (cell) => { cab.push(String(cellToValue(cell.value) ?? "").trim()); });
        isHeaderRow = teste(cab);
      }
      if (!isHeaderRow) {
        if ((anchor !== null || teste !== null) && rowNumber >= maxScan) return null;
        continue;
      }
      headerRowNumber = rowNumber;
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        const raw = cellToValue(cell.value);
        const titulo = raw == null ? "" : String(raw).trim();
        // modo `teste` (loadSheetsByHeader): coluna de título apagado não some
        // -- vira "(coluna N)" para o chamador poder reconhecê-la pelo conteúdo
        headers[colNumber] = titulo || (teste !== null ? `(coluna ${colNumber})` : null);
      });
      continue;
    }

    const obj: Row = {};
    let hasAny = false;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const key = headers[colNumber];
      if (!key) return;
      const val = cellToValue(cell.value);
      if (val !== null && val !== undefined && val !== "") hasAny = true;
      obj[key] = val;
    });
    if (hasAny) rows.push(obj);
  }
  if (headerRowNumber === null) return null;
  return rows;
}

async function streamWorksheetToRows(ws: NamedWorksheetReader, header: HeaderSpec): Promise<Row[]> {
  const rows = await tryStreamWorksheetToRows(ws, header);
  if (rows === null) {
    const anchor = typeof header === "object" ? ("anchor" in header ? header.anchor : "esperado") : header;
    throw new Error(`Cabeçalho "${anchor}" não encontrado na aba.`);
  }
  return rows;
}

async function loadSheetsStreamingFromPath(filePath: string, wanted: Map<string, HeaderSpec>): Promise<Map<string, Row[]>> {
  const result = new Map<string, Row[]>();
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(filePath, {
    styles: "cache",
    sharedStrings: "cache",
  });
  for await (const raw of reader) {
    const worksheetReader = raw as NamedWorksheetReader;
    const headerRowNumber = wanted.get(worksheetReader.name);
    if (headerRowNumber === undefined) continue;
    result.set(worksheetReader.name, await streamWorksheetToRows(worksheetReader, headerRowNumber));
  }
  return result;
}

/** Carrega em streaming só as abas pedidas (chave = nome exato da aba, já
 * resolvido via `resolveSheetName`/`resolveSheetNameOrThrow`; valor = linha
 * do cabeçalho). Qualquer outra aba do arquivo é descartada sem parse de
 * linha nenhum -- é essa a otimização pedida: em vez de carregar o
 * workbook inteiro (o que processa TODAS as abas, mesmo as que a gente nunca usa, tipo a aba
 * "Produtos" de 50 mil linhas do arquivo de devolução), buscamos direto só
 * a(s) aba(s) pertinente(s) para cada tipo de upload. */
export async function loadSheetsStreaming(buffer: Buffer, wanted: Map<string, HeaderSpec>): Promise<Map<string, Row[]>> {
  return withTempXlsxFile(buffer, (filePath) => loadSheetsStreamingFromPath(filePath, wanted));
}

/** Coluna "escondida" com o nome da aba de origem, preenchida por
 * `loadRowsByAnchor(..., { comAba: true })` -- nenhum mapper lê essa chave. */
export const ABA_ORIGEM = "__ABA__";

/** Aba de matéria-prima/material de embalagem do Recebimento ("MP-ME GLP",
 * "MP-ME  GLP", "MP - ME"...): não entra em métrica nenhuma do dashboard. */
export function ehAbaMpMe(nome: unknown): boolean {
  return /\bMP\s*-?\s*ME\b|\bME\s*-?\s*MP\b/.test(String(nome ?? "").toUpperCase());
}

async function loadRowsByAnchorFromPath(filePath: string, anchor: string, maxScan: number, comAba = false): Promise<Row[]> {
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(filePath, {
    styles: "cache",
    sharedStrings: "cache",
  });
  const collected: Row[] = [];
  let matchedAny = false;
  for await (const raw of reader) {
    const worksheetReader = raw as NamedWorksheetReader;
    const rows = await tryStreamWorksheetToRows(worksheetReader, { anchor, maxScan });
    if (rows !== null) {
      matchedAny = true;
      if (comAba) for (const r of rows) r[ABA_ORIGEM] = worksheetReader.name;
      collected.push(...rows);
    }
  }
  if (!matchedAny) {
    throw new Error(`Nenhuma aba do arquivo tem uma coluna "${anchor}".`);
  }
  return collected;
}

/** Todas as abas cujo cabeçalho (dentro das primeiras `maxScan` linhas)
 * passa no `teste` -- o nome da aba não importa. Devolve as linhas de cada
 * aba separadas, com o nome dela. Abas que não passam são abandonadas
 * baratas, sem parse do resto. */
export async function loadSheetsByHeader(buffer: Buffer, teste: (cabecalho: string[]) => boolean, maxScan = 15): Promise<{ aba: string; rows: Row[] }[]> {
  return withTempXlsxFile(buffer, async (filePath) => {
    const reader = new ExcelJS.stream.xlsx.WorkbookReader(filePath, { styles: "cache", sharedStrings: "cache" });
    const lidas: { id: unknown; nome: string; rows: Row[] }[] = [];
    for await (const raw of reader) {
      const ws = raw as NamedWorksheetReader & { id?: unknown };
      const rows = await tryStreamWorksheetToRows(ws, { teste, maxScan });
      if (rows !== null) lidas.push({ id: ws.id, nome: ws.name, rows });
    }
    // Arquivo que guarda o índice das abas (xl/workbook.xml) DEPOIS das
    // planilhas no zip (ex.: salvo por outro programa): durante a leitura o
    // ExcelJS ainda não sabe os nomes e chama de "Sheet2"... -- no fim,
    // casa o arquivo xl/worksheets/sheetN.xml com o nome real pelo rels.
    const meta = reader as unknown as { model?: { sheets?: { name: string; rId?: string }[] }; workbookRels?: { Id: string; Target: string }[] };
    const sheets = meta.model?.sheets ?? [], rels = meta.workbookRels ?? [];
    const nomeReal = (l: (typeof lidas)[number]) => {
      if (sheets.some((x) => x.name === l.nome)) return l.nome;
      const rel = rels.find((r) => /worksheets\/sheet(\d+)\.xml$/.exec(r.Target)?.[1] === String(l.id));
      return sheets.find((x) => x.rId === rel?.Id)?.name ?? l.nome;
    };
    const out = lidas.map((l) => ({ aba: nomeReal(l), rows: l.rows }));
    const ordem = (n: string) => { const i = sheets.findIndex((x) => x.name === n); return i < 0 ? 1e9 : i; };
    return out.sort((a, b) => ordem(a.aba) - ordem(b.aba)); // na ordem das abas no Excel
  });
}

/** Varre TODAS as abas do arquivo procurando pela coluna `anchor` no
 * cabeçalho (dentro das primeiras `maxScan` linhas de cada uma) e junta as
 * linhas de toda aba onde ela aparecer -- em vez de depender do nome da(s)
 * aba(s) (que muda de exportação pra exportação: "CONTROLE DE TRANSF. EG X
 * GLP" numa, "Planilha1" combinando tudo em outra), o que importa é a
 * coluna existir. Cobre de graça tanto o arquivo antigo de 2 abas (cada uma
 * tem a coluna, as duas entram) quanto um extrato novo já combinado numa
 * aba só. Abas sem a coluna (ex.: uma aba de dashboard/resumo) são
 * abandonadas baratas, sem parse do resto -- só as primeiras `maxScan`
 * linhas de cada uma são olhadas até desistir. */
export async function loadRowsByAnchor(buffer: Buffer, anchor: string, maxScan = 10, opts?: { comAba?: boolean }): Promise<Row[]> {
  return withTempXlsxFile(buffer, (filePath) => loadRowsByAnchorFromPath(filePath, anchor, maxScan, opts?.comAba ?? false));
}

async function tryReadNamedSheetFromPath(filePath: string, name: string, header: HeaderSpec): Promise<Row[] | null> {
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(filePath, {
    styles: "cache",
    sharedStrings: "cache",
  });
  for await (const raw of reader) {
    const worksheetReader = raw as NamedWorksheetReader;
    if (worksheetReader.name !== name) continue;
    return tryStreamWorksheetToRows(worksheetReader, header);
  }
  return null;
}

async function readFirstSheetByAnchorFromPath(filePath: string, anchor: string, maxScan: number): Promise<Row[] | null> {
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(filePath, {
    styles: "cache",
    sharedStrings: "cache",
  });
  for await (const raw of reader) {
    const worksheetReader = raw as NamedWorksheetReader;
    const rows = await tryStreamWorksheetToRows(worksheetReader, { anchor, maxScan });
    if (rows !== null) return rows;
  }
  return null;
}

/** Resolve UMA aba pertinente pra ler (não junta várias como
 * `loadRowsByAnchor` -- usado quando o arquivo pode ter mais de uma aba com
 * a mesma coluna, ex.: várias áreas de armazenagem com "Codigo do
 * produto" cada, e só uma delas é a certa pro tipo de upload). Tenta
 * primeiro a(s) aba(s) pelo nome de sempre (`nameCandidates`, com a mesma
 * normalização de espaço/maiúsculas de `resolveSheetName`) confirmando que
 * ela realmente tem a coluna `anchor` no cabeçalho -- suporta tanto o nome
 * batendo mas o cabeçalho ter mudado de linha, quanto o nome não bater mais
 * (arquivo renomeado/exportado diferente). Se isso falhar, cai pra "a
 * primeira aba do arquivo que tem essa coluna" em vez de confiar cega numa
 * aba de título/dashboard só porque é a primeira do arquivo. */
export async function loadRowsBySheet(
  buffer: Buffer,
  nameCandidates: string | string[],
  anchor: string,
  maxScan = 10
): Promise<Row[]> {
  return withTempXlsxFile(buffer, async (filePath) => {
    const names = await listSheetNamesFromPath(filePath);
    const named = resolveSheetName(names, nameCandidates);
    if (named) {
      const rows = await tryReadNamedSheetFromPath(filePath, named, { anchor, maxScan });
      if (rows !== null) return rows;
    }
    const rows = await readFirstSheetByAnchorFromPath(filePath, anchor, maxScan);
    if (rows !== null) return rows;
    const wanted = Array.isArray(nameCandidates) ? nameCandidates.join(" / ") : nameCandidates;
    throw new Error(`Aba "${wanted}" não encontrada e nenhuma outra aba tem a coluna "${anchor}". Abas disponíveis no arquivo: ${names.join(", ")}`);
  });
}

/** Variante de `loadRowsBySheet` sem fallback pra "primeira aba com a
 * coluna X" -- devolve `null` se nenhuma aba bater com `nameCandidates`.
 * Necessária quando o mesmo arquivo tem várias abas com a mesma coluna-
 * âncora (ex.: "base glp"/"base arm40"/"base bloqueados", todas com
 * "Codigo do produto") -- o fallback por âncora sempre pegaria a primeira
 * aba do arquivo pras três buscas, ingerindo a mesma aba 3x em vez de cada
 * origem separada. */
export async function loadRowsByExactSheet(
  buffer: Buffer,
  nameCandidates: string | string[],
  anchor: string,
  maxScan = 10
): Promise<Row[] | null> {
  return withTempXlsxFile(buffer, async (filePath) => {
    const names = await listSheetNamesFromPath(filePath);
    const named = resolveSheetName(names, nameCandidates);
    if (!named) return null;
    return tryReadNamedSheetFromPath(filePath, named, { anchor, maxScan });
  });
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
    return new Date(Number(y), Number(mo) - 1, Number(d), Number(h ?? 0), Number(mi ?? 0), Number(se ?? 0));
  }
  const my = PT_MONTH_YEAR.exec(s);
  if (my) {
    const mes = PT_MONTHS[my[1].toLowerCase()];
    if (mes !== undefined) {
      const anoRaw = Number(my[2]);
      const ano = anoRaw < 100 ? 2000 + anoRaw : anoRaw;
      return new Date(ano, mes, 1);
    }
  }
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function toDateOnlySqlString(v: unknown): string | null {
  const d = toDate(v);
  if (!d) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toDateTimeSqlString(v: unknown): string | null {
  const d = toDate(v);
  if (!d) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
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
  const [headerLine, ...dataLines] = parseDelimited(text, ",");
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
