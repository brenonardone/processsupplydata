import { base, type Linha } from "./dados/tabelas";
import { gerarExemplo } from "./exemplo";
import { ingestEstoqueFromRows } from "./ingest/armazenagem";
import { aplicarCorte } from "./ingest/corte";
import { UPLOAD_KINDS, runIngestion, runIngestionFromRows, type UploadKind } from "./ingest/registry";
import { buildDashboardBundle } from "./kpis/bundle";
import { CONFIG_PADRAO, lerConfig } from "./kpis/config";
import { buildCube } from "./kpis/cube";
import { listarCorredores, mapaDoCorredor } from "./kpis/mapaArmazenagem";
import { listarEnderecosMarketing, produtosDoEnderecoMarketing } from "./kpis/mapaEstoqueMarketing";
import { buildRitmoBundle } from "./kpis/ritmoBundle";

/** Tudo o que o app faz com os dados, sem tela e sem navegador: a base em
 * memória entra, as planilhas somam nela e os painéis saem daqui. */
export interface Carga { kind: UploadKind; status: "ok"; em: string; arquivo: string; linhas: number }
export type Config = ReturnType<typeof lerConfig>;
const VERSAO_COPIA = 1, TIPO_COPIA = "controle-geral";

/** Como os dados fictícios nomeiam a fábrica, o CD e a própria empresa. */
const CONFIG_EXEMPLO = { data_inicio_historico: null, codigo_fabrica: "FABRICA", codigo_cd: "CD", cliente_interno: "EMPRESA MODELO", prefixo_login: "empresa." };
/** Ajustes da pessoa: o exemplo usa os dele e devolve estes quando sai. */
export function configPessoal(): Linha[] {
  const app = base.linhas("app")[0];
  if (!app?.exemplo) return base.linhas("config");
  return app.config ? [app.config] : [];
}

const ehExemplo = () => !!base.linhas("app")[0]?.exemplo;

export async function importar(kind: UploadKind, nome: string, dados: Uint8Array, em: string) {
  if (ehExemplo()) base.tabelas = { config: configPessoal() }; // dado real nunca se mistura com o fictício
  const r = await runIngestion(kind, base, dados, nome);
  const { linhas, detalhe } = typeof r === "number" ? { linhas: r, detalhe: undefined } : r;
  if (!linhas) throw new Error("Nenhuma linha reconhecida nesta planilha. Confira se é o arquivo certo para este cartão.");
  const ignoradas = aplicarCorte(base, lerConfig().data_inicio_historico, kind);
  base.inserir("uploads", "(kind, status, em, arquivo, linhas)", [[kind, "ok", em, nome, linhas]]);
  return { linhas, detalhe, ignoradas };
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
}

export function salvarConfig(c: Omit<Config, "km_fabrica_cd_confirmado">): number {
  if (!(c.km_fabrica_cd > 0 && c.km_fabrica_cd <= 500)) throw new Error("Informe uma distância entre 0,5 e 500 km.");
  base.tabelas["config"] = [{ ...CONFIG_PADRAO, ...c, km_fabrica_cd_confirmado: true }];
  return aplicarCorte(base, c.data_inicio_historico);
}

export const exportarCopia = () => JSON.stringify({ tipo: TIPO_COPIA, versao: VERSAO_COPIA, tabelas: base.tabelas });
export function restaurarCopia(texto: string) {
  let o: { tipo?: string; versao?: number; tabelas?: Record<string, Linha[]> } | null = null;
  try { o = JSON.parse(texto); } catch { /* tratado abaixo */ }
  if (o?.tipo !== TIPO_COPIA || o.versao !== VERSAO_COPIA || !o.tabelas) throw new Error("Este arquivo não é uma cópia de dados deste app.");
  base.tabelas = o.tabelas;
}

export async function resumo() {
  const cargas = base.linhas("uploads") as Carga[];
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

export async function dadosControleGeral() {
  const MAPA_CORREDORES = await listarCorredores(), MAPA_MKT_ENDERECOS = await listarEnderecosMarketing();
  const MAPA_GRADES: Record<string, unknown> = {}, MAPA_MKT_PRODUTOS: Record<string, unknown> = {};
  for (const c of MAPA_CORREDORES) MAPA_GRADES[c.corredor] = await mapaDoCorredor(c.corredor);
  for (const e of MAPA_MKT_ENDERECOS) MAPA_MKT_PRODUTOS[e.endereco] = await produtosDoEnderecoMarketing(e.endereco);
  return { DATA: await buildDashboardBundle(), CUBE: await buildCube(), MAPA_CORREDORES, MAPA_GRADES, MAPA_MKT_ENDERECOS, MAPA_MKT_PRODUTOS, INV_DASH: null };
}
export async function dadosRitmo() {
  return { RITMO_BUNDLE: await buildRitmoBundle(), CUBE: await buildCube() };
}
