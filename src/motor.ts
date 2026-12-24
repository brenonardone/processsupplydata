import { filtrarLocais, type Locais } from "./dados/locais";
import { base, type Linha } from "./dados/tabelas";
import { gerarExemplo } from "./exemplo";
import { ingestEstoqueFromRows } from "./ingest/armazenagem";
import { aplicarCorte } from "./ingest/corte";
import { UPLOAD_KINDS, runIngestion, runIngestionFromRows, type UploadKind } from "./ingest/registry";
import { buildDashboardBundle } from "./kpis/bundle";
import { CONFIG_PADRAO, lerConfig } from "./kpis/config";
import { dadosDaRua, gravarResultados, listarRuasGuiada } from "./kpis/contagemGuiada";
import { criarContagem, lancarContagem, listarPosicoesBaixa, mudarStatus, obterContagem, salvarDados, type ItemInventario } from "./kpis/inventarioContagem";
import { sincronizarFotoArmazenagem } from "./kpis/resumo";

/** Tudo o que o app faz com os dados, sem tela e sem navegador: a base em
 * memória entra, as planilhas somam nela e os painéis saem daqui. */
export interface Carga { kind: UploadKind; status: "ok"; em: string; arquivo: string; linhas: number }
export type Config = ReturnType<typeof lerConfig>;
const VERSAO_COPIA = 1, TIPO_COPIA = "controle-geral";

/** Como os dados fictícios nomeiam a fábrica, o CD e a própria empresa. */
const CONFIG_EXEMPLO = { data_inicio_historico: null, codigo_fabrica: "FABRICA", codigo_cd: "CD", cliente_interno: "EMPRESA MODELO", prefixo_login: "empresa.", nome_usuario: "" };
/** Ajustes da pessoa: o exemplo usa os dele e devolve estes quando sai. */
export function configPessoal(): Linha[] {
  const app = base.linhas("app")[0];
  if (!app?.exemplo) return base.linhas("config");
  return app.config ? [app.config] : [];
}

const ehExemplo = () => !!base.linhas("app")[0]?.exemplo;

/** Dado real nunca se mistura com o fictício. */
export function prepararParaDadosReais() { if (ehExemplo()) base.tabelas = { config: configPessoal() }; }

export async function importar(kind: UploadKind, nome: string, dados: Uint8Array, em: string) {
  prepararParaDadosReais();
  const r = await runIngestion(kind, base, dados, nome);
  const { linhas, detalhe } = typeof r === "number" ? { linhas: r, detalhe: undefined } : r;
  if (!linhas) throw new Error("Nenhuma linha reconhecida nesta planilha. Confira se é o arquivo certo para este cartão.");
  const ignoradas = aplicarCorte(base, lerConfig().data_inicio_historico, kind);
  base.inserir("uploads", "(kind, status, em, arquivo, linhas)", [[kind, "ok", em, nome, linhas]]);
  if (kind === "armazenagem_estoque" || kind === "armazenagem_capacidade") await sincronizarFotoArmazenagem();
  return { linhas, detalhe, ignoradas };
}
/** Envio que falhou também fica no histórico, com o motivo. */
export function registrarFalha(kind: string, nome: string, em: string, erro: string) {
  base.linhas("uploads").push({ kind, status: "error", em, arquivo: nome, linhas: 0, erro });
}

export async function carregarExemplo(em: string) {
  if (base.linhas("uploads").length && !ehExemplo()) throw new Error("Já existem planilhas carregadas. Apague os dados antes de abrir o exemplo.");
  base.tabelas = { app: [{ exemplo: true, config: base.linhas("config")[0] ?? null }], config: [{ ...lerConfig(), ...CONFIG_EXEMPLO }] };
  for (const p of gerarExemplo()) {
    const n = p.kind === "armazenagem_estoque"
      ? await ingestEstoqueFromRows(base, p.rows, p.aba as "PRINCIPAL" | "ARM40" | "BLOQUEADOS")
      : await runIngestionFromRows(p.kind, base, p.rows);
    const anterior = base.linhas("uploads").at(-1);
    if (anterior?.kind === p.kind) anterior.linhas += n; // estoque: uma planilha, três áreas
    else base.inserir("uploads", "(kind, status, em, arquivo, linhas)", [[p.kind, "ok", em, "exemplo fictício", n]]);
  }
  await contagensDeExemplo();
  await sincronizarFotoArmazenagem();
}

/** Uma ficha finalizada, uma aberta e meia rua da contagem guiada. */
async function contagensDeExemplo() {
  const pos = (await listarPosicoesBaixa()).map((p) => p.posicao).slice(0, 12), quem = "Ana Exemplo";
  for (const [n, lista] of [pos.slice(0, 6), pos.slice(6)].entries()) {
    const c = (await obterContagem(await criarContagem(lista, "2026-11-30", quem)))!;
    const itens = c.itens.slice(0, n ? 8 : undefined);
    await lancarContagem(c.id, itens.map((i: ItemInventario, k: number) => ({ id: i.id, contado: i.tipo === "PALETE" ? (i.sistema ?? 0) - (k % 6 === 5 ? 12 : 0) : 20 + k })), quem);
    await salvarDados(c.id, { conferente: quem, hora_inicio: "08:00", hora_termino: n ? null : "09:10" });
    if (!n) await mudarStatus(c.id, "finalizada", quem);
  }
  const rua = (await listarRuasGuiada())[0]?.rua;
  if (rua) await gravarResultados(rua, (await dadosDaRua(rua)).itens.slice(0, 20).map((x, k) => ({ k: x.k, s: k % 8 === 7 ? "div" as const : "ok" as const, f: x.q - (k % 8 === 7 ? 5 : 0), by: quem })), quem);
}
export function salvarConfig(c: Omit<Config, "km_fabrica_cd_confirmado">): number {
  if (!(c.km_fabrica_cd > 0 && c.km_fabrica_cd <= 500)) throw new Error("Informe uma distância entre 0,5 e 500 km.");
  base.tabelas["config"] = [{ ...CONFIG_PADRAO, ...c, km_fabrica_cd_confirmado: true }];
  return aplicarCorte(base, c.data_inicio_historico);
}

type Tabelas = Record<string, Linha[]>;
interface Copia { tabelas: Tabelas; local?: Locais; atualizadoEm: string | null }

/** `local`: o que as páginas guardam fora da base (ver dados/locais.ts). */
export const exportarCopia = (local: Locais = {}, atualizadoEm?: string) =>
  JSON.stringify({ tipo: TIPO_COPIA, versao: VERSAO_COPIA, ...(atualizadoEm ? { atualizadoEm } : {}), tabelas: base.tabelas, local });

/** Confere e lê uma cópia, venha de arquivo, do GitHub ou da lista do aparelho. */
export function lerCopia(texto: string): Copia {
  let o: { tipo?: string; versao?: number; tabelas?: Tabelas; local?: unknown; atualizadoEm?: unknown } | null = null;
  try { o = JSON.parse(texto); } catch { /* tratado abaixo */ }
  const t = o?.tabelas, objeto = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);
  if (o?.tipo !== TIPO_COPIA || o.versao !== VERSAO_COPIA || !objeto(t) || !Object.values(t!).every((l) => Array.isArray(l) && l.every(objeto))) {
    throw new Error("Este arquivo não é uma cópia de dados deste app.");
  }
  const em = typeof o.atualizadoEm === "string" ? new Date(o.atualizadoEm) : null;
  return { tabelas: t!, local: filtrarLocais(o.local), atualizadoEm: em && !isNaN(+em) ? em.toISOString() : null };
}
/** Só entra se os painéis abrirem com ela; quem chama desfaz se der erro. */
export async function restaurarCopia(texto: string, manterNome = false) {
  const nome = lerConfig().nome_usuario;
  base.tabelas = lerCopia(texto).tabelas;
  if (manterNome && nome) base.tabelas["config"] = [{ ...lerConfig(), nome_usuario: nome }];
  await resumo();
}

/** O que há numa versão dos dados: serve para comparar e para a pessoa escolher. */
export function situacaoDos({ tabelas, local = {} }: Pick<Copia, "tabelas" | "local">) {
  const cargas = (tabelas["uploads"] ?? []).filter((u) => u.status === "ok");
  const cheias = Object.keys(tabelas).filter((k) => k !== "app" && tabelas[k]!.length).sort();
  const exemplo = !!tabelas["app"]?.[0]?.exemplo;
  const contagens = tabelas["inventario_contagens"]?.length ?? 0;
  return {
    exemplo,
    vazio: exemplo || (!cheias.some((k) => k !== "numeracao" && (k !== "uploads" || cargas.length)) && !Object.keys(local).length),
    hash: impressao(JSON.stringify([cheias.map((k) => [k, tabelas[k]]), Object.keys(local).sort().map((k) => [k, local[k]])])),
    descricao: [`${cargas.length} ${cargas.length === 1 ? "planilha enviada" : "planilhas enviadas"}`, cargas.length ? `última em ${cargas.at(-1)!.em.slice(0, 16).replace(/(\d+)-(\d+)-(\d+)/, "$3/$2/$1")}` : "",
      contagens ? `${contagens} ${contagens === 1 ? "contagem" : "contagens"}` : "", local["cg-marketing-app"] ? "lançamentos do Marketing App" : ""].filter(Boolean).join(" · "),
  };
}
/** Impressão de 53 bits do conteúdo (cyrb53). */
function impressao(s: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${s.length}-${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}

export async function resumo() {
  const cargas = base.linhas("uploads").filter((u) => u.status === "ok") as Carga[];
  const ultima = Object.fromEntries(UPLOAD_KINDS.map((k) => [k.kind, cargas.filter((c) => c.kind === k.kind).at(-1) ?? null]));
  const d = cargas.length ? await buildDashboardBundle() : null;
  return {
    temDados: cargas.length > 0, exemplo: ehExemplo(), config: lerConfig(), ultima,
    numeros: d && {
      periodo: d.meta.periodo_expedicao, pedidos: d.expedicao.pedidos_recebidos, faturados: d.expedicao.pedidos_faturados,
      carretas: d.recebimento.total_carretas, unidadesRecebidas: d.recebimento.qtd_total_enviada,
      ocupacao: d.armazenagem.taxa_ocupacao, livres: d.armazenagem.posicoes_livres,
      movimentacoes: d.movimentacao.total_movimentacoes, operadores: d.movimentacao.operadores_ativos,
      devolucoes: d.devolucao.total_registros, unidadesDevolvidas: d.devolucao.qtd_total_recebida,
      avarias: d.avarias.qtd_total, acuracidade: d.inventario_ciclico.acuracidade_media, ruas: d.inventario_ciclico.ruas_auditadas,
    },
  };
}
export type Resumo = Awaited<ReturnType<typeof resumo>>;

