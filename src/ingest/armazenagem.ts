import type { Base } from "../dados/tabelas";
import { listSheetNames, loadRowsByExactSheet, loadRowsBySheet, stdCode, toDateOnlySqlString, toNumber, toStringOrNull, type Row, ehMaterialMeMp, normalizaLote } from "./xlsxUtil";
import { replaceAll, replaceOrigem } from "./dbInsert";

const CAPACIDADE_COLUMNS = "(corredor, posicao, vaga, nivel, ocupado, inoperante)";
const ESTOQUE_COLUMNS = "(codigo_produto, descricao, quantidade, posicao_baixa, deposito, data_requisicao, data_validade, alocado, origem, lote, numero_palete)";

/** As 3 fontes de "posições ocupadas" do galpão: PRINCIPAL é a área principal
 * (relatório original), ARM40 é o armazém drive-in (inclui o corredor R,
 * com profundidade A-D) e BLOQUEADOS é estoque em quarentena/bloqueio --
 * as três usam o mesmo grid físico de corredores da Capacidade, então
 * precisam conviver na mesma tabela `estoque` sem se apagarem entre si. */
export type EstoqueOrigem = "PRINCIPAL" | "ARM40" | "BLOQUEADOS";

/** Fallback pra quando a planilha não traz Vaga/Nivel em colunas próprias
 * (ou o nome da coluna varia entre exportações, ex. "Nível" com acento) --
 * o Código sempre existe (é a chave da posição) e segue o formato
 * Corredor + 2 dígitos de vaga + 2 dígitos de nível (ex.: "B3306" = vaga 33,
 * nível 06), então dá pra extrair dali sem depender do nome exato da coluna. */
function parseVagaNivelFromCodigo(codigo: string | null, corredor: string | null): [number | null, number | null] {
  if (!codigo) return [null, null];
  const resto = corredor && codigo.startsWith(corredor) ? codigo.slice(corredor.length) : codigo.replace(/^[A-Za-z]+/, "");
  if (!/^\d{4}$/.test(resto)) return [null, null];
  return [Number(resto.slice(0, 2)), Number(resto.slice(2, 4))];
}

export function mapCapacidadeRow(r: Row) {
  const ocupado = toNumber(r["Ocupado"]) === 1;
  const inoperante = toStringOrNull(r["Inoperante (marque X)"]) !== null;
  const corredor = toStringOrNull(r["Corredor"]);
  const codigo = toStringOrNull(r["Codigo"]) ?? `${corredor}-${toStringOrNull(r["Vaga"])}-${toStringOrNull(r["Nivel"])}`;
  let vaga = toNumber(r["Vaga"]);
  let nivel = toNumber(r["Nivel"]);
  if (vaga === null || nivel === null) {
    const [vagaFallback, nivelFallback] = parseVagaNivelFromCodigo(codigo, corredor);
    vaga = vaga ?? vagaFallback;
    nivel = nivel ?? nivelFallback;
  }
  return [
    corredor,
    codigo,
    vaga,
    nivel,
    ocupado && !inoperante ? 1 : 0,
    inoperante ? 1 : 0,
  ];
}

export async function ingestCapacidadeFromRows(conn: Base, rows: Row[]): Promise<number> {
  return replaceAll(conn, "capacidade", CAPACIDADE_COLUMNS, rows.map(mapCapacidadeRow));
}

export async function ingestCapacidade(conn: Base, buffer: Uint8Array): Promise<number> {
  const rows = await loadRowsBySheet(buffer, "Capacidade", "Corredor");
  return ingestCapacidadeFromRows(conn, rows);
}

export function mapEstoqueRow(r: Row, origem: EstoqueOrigem = "PRINCIPAL") {
  return [
    stdCode(r["Codigo do produto"]),
    toStringOrNull(r["Descrição"]),
    toNumber(r["Quantidade"]),
    toStringOrNull(r["Posição de baixa"]),
    toStringOrNull(r["Depósito"]),
    toDateOnlySqlString(r["Data Requisição"]),
    toDateOnlySqlString(r[" Data Validade"] ?? r["Data Validade"]),
    toStringOrNull(r["Alocado"]),
    origem,
    normalizaLote(r["Lote"]),
    toStringOrNull(r["Número Palete"]),
  ];
}

export async function ingestEstoqueFromRows(conn: Base, rows: Row[], origem: EstoqueOrigem = "PRINCIPAL"): Promise<number> {
  const validas = rows.filter((r) => toStringOrNull(r["Codigo do produto"]) !== null && !ehMaterialMeMp(r["Codigo do produto"]));
  return replaceOrigem(conn, "estoque", ESTOQUE_COLUMNS, validas.map((r) => mapEstoqueRow(r, origem)), origem);
}

/** Remove acentos e baixa a caixa, pra comparar nome de aba sem depender de
 * acentuação/maiúsculas exatas (ex.: "Posições" vs "posicoes"). */
function normalizarNome(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Padrão de nome por origem -- procura por PALAVRA-CHAVE dentro do nome da
 * aba (não precisa bater o nome inteiro), porque o nome real das abas do
 * arquivo que o usuário sobe varia entre exportações (ex.: "ARM 40",
 * "Posições Ocupadas ARM40", "Base Bloqueados 09-2026" etc.) -- um nome
 * candidato fixo (como usávamos antes) só bate por sorte. */
const ORIGEM_PATTERNS: Record<Exclude<EstoqueOrigem, "PRINCIPAL">, RegExp> = {
  ARM40: /arm\s*-?\s*40/,
  BLOQUEADOS: /bloque/,
};
const PRINCIPAL_PATTERN = /\bprincipal\b|posicoes? ocupadas|posicao ocupada/;

/** Decide qual aba do arquivo é cada origem: primeiro reserva as abas que
 * batem com ARM40/Bloqueados (mais específicas), depois procura PRINCIPAL nas
 * abas que sobraram -- assim "Posições Ocupadas ARM40" nunca vira PRINCIPAL só
 * por conter "posições ocupadas". Se nada bater com nenhum padrão, devolve
 * vazio (o chamador cai pro comportamento antigo: arquivo inteiro = PRINCIPAL). */
async function resolverAbasPorOrigem(buffer: Uint8Array): Promise<Partial<Record<EstoqueOrigem, string>>> {
  const nomes = await listSheetNames(buffer);
  const usados = new Set<string>();
  const resultado: Partial<Record<EstoqueOrigem, string>> = {};

  for (const origem of ["ARM40", "BLOQUEADOS"] as const) {
    const match = nomes.find((n) => !usados.has(n) && ORIGEM_PATTERNS[origem].test(normalizarNome(n)));
    if (match) {
      resultado[origem] = match;
      usados.add(match);
    }
  }
  const principalMatch = nomes.find((n) => !usados.has(n) && PRINCIPAL_PATTERN.test(normalizarNome(n)));
  if (principalMatch) resultado.PRINCIPAL = principalMatch;
  // aba com outro nome qualquer (ex.: a sigla do armazém): vale a primeira que tiver a coluna de estoque
  else for (const n of nomes) {
    if (!usados.has(n) && (await loadRowsByExactSheet(buffer, [n], "Codigo do produto"))) { resultado.PRINCIPAL = n; break; }
  }

  return resultado;
}

/** Um único envio de "Armazenagem — Estoque atual" cobre as 3 áreas do
 * galpão: procura a aba de cada origem (PRINCIPAL/ARM40/BLOQUEADOS) dentro do
 * mesmo arquivo pelo nome (ver `resolverAbasPorOrigem`) e ingere cada uma
 * na sua fatia da tabela `estoque` (sem apagar as outras -- ver
 * `ingestEstoqueFromRows`/migration 015). Uma origem cuja aba não aparece
 * nesse envio fica como estava (não assume que "sem aba" significa
 * "zerou": pode ser só um arquivo antigo, de uma área só). Se nenhuma das
 * 3 abas for identificada (arquivo antigo, só com "Relatório de Posições
 * Ocupadas" sem nome de área), cai pro comportamento anterior: tudo como
 * PRINCIPAL, pegando a primeira aba com a coluna certa. */
export async function ingestEstoque(conn: Base, buffer: Uint8Array): Promise<number> {
  const abas = await resolverAbasPorOrigem(buffer);
  const origens = Object.keys(abas) as EstoqueOrigem[];

  if (origens.length === 0) {
    const rows = await loadRowsBySheet(buffer, "Relatório de Posições Ocupadas", "Codigo do produto");
    const n = await ingestEstoqueFromRows(conn, rows, "PRINCIPAL");
    if (n === 0) throw new Error('Nenhuma linha de estoque foi lida do arquivo (confira a coluna "Codigo do produto"). O estoque anterior foi mantido.');
    return n;
  }

  let total = 0;
  for (const origem of origens) {
    let rows = await loadRowsByExactSheet(buffer, [abas[origem]!], "Codigo do produto");
    // O leitor em streaming só conhece o nome da aba quando o arquivo foi
    // gravado na ordem do Excel; planilha gerada/exportada por outra
    // ferramenta pode chegar com a aba chamada "Sheet1" e a leitura exata
    // devolve null -- antes isso virava "0 linhas, sucesso" e a carga
    // antiga ficava no banco sem ninguém perceber. Com UMA área só no
    // arquivo, cai no mesmo caminho do arquivo sem nome de área (primeira
    // aba com a coluna certa).
    if (rows === null && origens.length === 1) {
      rows = await loadRowsBySheet(buffer, abas[origem]!, "Codigo do produto");
    }
    if (rows === null) continue;
    total += await ingestEstoqueFromRows(conn, rows, origem);
  }
  if (total === 0) {
    throw new Error(
      'Nenhuma linha de estoque foi lida do arquivo (confira se a aba tem a coluna "Codigo do produto" e linhas abaixo dela). O estoque anterior foi mantido.'
    );
  }
  return total;
}
