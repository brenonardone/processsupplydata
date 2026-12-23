import type { Base } from "../dados/tabelas";
import { Planilha } from "./xlsx";
import { resolveSheetName, toDateOnlySqlString, toNumber, toStringOrNull, type Row } from "./xlsxUtil";
import { appendRows } from "./dbInsert";

const COLUMNS = "(zona, data, horario, temperatura, umidade, rua, local)";

/** As duas abas do relatório representam os dois pontos de medição fixos do
 * CD -- nomes e faixa de docas vêm do próprio título de cada aba, mas como
 * só existem esses dois pontos e o nome da aba já é estável, fixamos o
 * mapeamento aqui em vez de tentar extrair a faixa de docas do texto (isso
 * evitaria um parse frágil de "GLP - DOCAS 79 Á 88" pra um dado que não
 * muda). Se um dia existir um terceiro ponto de medição, um `throw` claro
 * aqui é melhor do que silenciosamente ignorar a aba nova. */
const ZONA_POR_ABA: Record<string, string> = {
  "A-ESTOQUE PA": "PA",
  "B-ESTOQUE MP E ME": "MP_ME",
};

/** Horário vem misto: célula de hora do Excel (Date, com a data-âncora
 * 1899-12-30) OU texto solto "07:07" (mesma planilha, linhas diferentes --
 * já visto isso em outras fontes deste projeto, ex. Recebimento Terceiros).
 * Mesmo padrão de `horaToHHMM` usado lá: célula Date usa hora/minuto local,
 * texto é casado por regex. */
function horaToHHMM(v: unknown): string | null {
  if (v instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}`;
  }
  const s = toStringOrNull(v);
  if (!s) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
}

/** Temperatura também vem mista entre as duas abas -- e até dentro da mesma
 * aba: número puro (aba B), ou texto com unidade e separador decimal
 * inconsistente (aba A: "13°C", "13,5°C", "18,2° C", e ocasionalmente já
 * com ponto "15.8°C"). Remove o símbolo de grau/unidade e qualquer espaço,
 * normaliza vírgula pra ponto, só então converte -- cobre as três variações
 * encontradas na planilha real sem depender de nenhuma vir "limpa". */
function toTemperatura(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = toStringOrNull(v);
  if (!s) return null;
  const cleaned = s.replace(/[°ºCc]/g, "").trim().replace(",", ".");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function mapCondicoesAmbientaisRow(r: Row) {
  const data = toDateOnlySqlString(r["DATA"]);
  const temperatura = toTemperatura(r["TEMPERATURA"]);
  if (!data || temperatura === null) return null; // linha-molde sem leitura (data preenchida, sem medição) -- não é dado, é espaço reservado no relatório
  return [
    toStringOrNull(r["ZONA"]),
    data,
    horaToHHMM(r["HORÁRIO"]),
    temperatura,
    toNumber(r["UMIDADE"]),
    toStringOrNull(r["RUA"])?.toUpperCase() ?? null,
    toStringOrNull(r["LOCAL"]),
  ];
}

/** Mesmo padrão cumulativo do Inventário Cíclico/Movimentação: cada envio
 * soma ao histórico, mas apaga primeiro as leituras já gravadas da(s)
 * mesma(s) zona(s) dentro do período coberto por ESTE envio, pra não
 * duplicar se o usuário reenviar um arquivo com período sobreposto. O
 * apaga-e-substitui é por zona (não pelo período do arquivo inteiro) porque
 * um envio pode trazer leituras novas só de uma das duas zonas. */
export async function ingestCondicoesAmbientaisFromRows(conn: Base, rows: Row[]): Promise<number> {
  const mapped = rows.map(mapCondicoesAmbientaisRow).filter((r): r is (string | number | null)[] => r !== null && r[0] !== null);
  const porZona = new Map<string, (string | number | null)[][]>();
  for (const r of mapped) {
    const zona = String(r[0]);
    const arr = porZona.get(zona) ?? [];
    arr.push(r);
    porZona.set(zona, arr);
  }
  for (const [zona, zonaRows] of porZona) {
    const datas = zonaRows.map((r) => r[1]).filter((d): d is string => typeof d === "string");
    if (datas.length === 0) continue;
    const minData = datas.reduce((a, b) => (a < b ? a : b));
    const maxData = datas.reduce((a, b) => (a > b ? a : b));
    conn.apagar("condicoes_ambientais", (l) => l.zona === zona && l.data >= minData && l.data <= maxData);
  }
  return appendRows(conn, "condicoes_ambientais", COLUMNS, mapped);
}

/** Cabeçalho da planilha é mesclado em duas linhas ("Ponto de Medição" com
 * sub-colunas Rua/Local na linha seguinte) -- não dá pra ler com uma única
 * linha de cabeçalho nomeado como o resto do projeto faz, então lemos por
 * posição de coluna (A..F), ancorando o início dos dados em "Data" na
 * coluna A em vez de assumir um número de linha fixo (mesmo motivo do
 * padrão `HeaderSpec` por âncora usado em outras fontes: título/subtítulo
 * podem ganhar ou perder uma linha entre exportações). */
function readZonaSheet(p: Planilha, aba: string, zona: string): Row[] {
  let cabecalho: number | null = null;
  const rows: Row[] = [];
  for (const { numero, celulas } of p.linhas(aba)) {
    if (cabecalho === null) {
      if (numero > 10) break;
      if (typeof celulas[1] === "string" && celulas[1].trim().toLowerCase() === "data") cabecalho = numero;
      continue;
    }
    if (numero < cabecalho + 2) continue; // linha de sub-cabeçalho (Rua/Local)
    rows.push({ ZONA: zona, DATA: celulas[1], HORÁRIO: celulas[2], TEMPERATURA: celulas[3], UMIDADE: celulas[4], RUA: celulas[5], LOCAL: celulas[6] });
  }
  if (cabecalho === null) throw new Error(`Cabeçalho "Data" não encontrado na aba de ${zona}.`);
  return rows;
}

export async function ingestCondicoesAmbientais(conn: Base, buffer: Uint8Array): Promise<number> {
  const p = new Planilha(buffer);
  const names = p.abas.map((a) => a.nome);
  const allRows: Row[] = [];
  for (const [nomeAba, zona] of Object.entries(ZONA_POR_ABA)) {
    const aba = resolveSheetName(names, nomeAba);
    if (aba) allRows.push(...readZonaSheet(p, aba, zona)); // o arquivo pode trazer só uma das zonas
  }
  if (allRows.length === 0) {
    throw new Error(`Nenhuma aba reconhecida (esperado "A-ESTOQUE PA" e/ou "B-ESTOQUE MP E ME"). Abas no arquivo: ${names.join(", ")}`);
  }
  return ingestCondicoesAmbientaisFromRows(conn, allRows);
}
