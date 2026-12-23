import { base } from "./dados/tabelas";
import { aplicarCorte } from "./ingest/corte";
import { BROWSABLE_TABLE, clearKind, EXPORT_CONFIG, runManualIngestion, UPLOAD_KINDS, type UploadKind } from "./ingest/registry";
import { buscarMovimentacoes } from "./kpis/buscarMovimentacao";
import { buscarPedidoDetalhe, buscarPedidos } from "./kpis/buscarPedido";
import { buscarEstoque, buscarProduto } from "./kpis/buscarProduto";
import { buildDashboardBundle } from "./kpis/bundle";
import { CONFIG_PADRAO, lerConfig, quemUsa } from "./kpis/config";
import { RUA_RE, dadosDaRua, gravarResultados, listarRuasGuiada, zerarRua, type LancamentoGuiado } from "./kpis/contagemGuiada";
import { buildCube } from "./kpis/cube";
import { buildDigitalTwinExtra } from "./kpis/digitalTwin";
import { dadosAppMarketing } from "./kpis/estoqueMarketingApp";
import { buscarClientes, clienteDetalhe } from "./kpis/fichaCliente";
import {
  ErroInventario, POSICAO_RE, criarContagem, excluirContagem, lancarContagem, lerHora, listarContagens, listarPosicoesBaixa, mudarStatus,
  obterContagem, posicoesDaFaixa, salvarDados, type DadosContagem, type LancamentoItem,
} from "./kpis/inventarioContagem";
import { dadosDashboardContagens } from "./kpis/inventarioDashboard";
import { listarCorredores, mapaDoCorredor } from "./kpis/mapaArmazenagem";
import { listarEnderecosMarketing, produtosDoEnderecoMarketing } from "./kpis/mapaEstoqueMarketing";
import { mesValido, periodosResumo, resumoDoAno, resumoDoMes, sincronizarFotoArmazenagem } from "./kpis/resumo";
import { buildRitmoBundle } from "./kpis/ritmoBundle";
import { dadosTesseract } from "./kpis/tesseract";
import { quando } from "./kpis/texto";
import { importar, prepararParaDadosReais } from "./motor";
import { padronizarNome } from "./nomes";

/** As mesmas rotas /api do sistema original, respondidas aqui no navegador a
 * partir da base local. As telas chamam `fetch("/api/...")` e nem percebem. */
export interface Pedido { metodo: string; url: string; corpo?: any; arquivo?: { nome: string; dados: ArrayBuffer }; site: string }
export interface Arquivo { nome: string; tipo: string; dados: string | Uint8Array; baixar?: boolean }
export interface Resposta { status: number; json?: unknown; arquivo?: Arquivo }

export class ErroApi extends Error { constructor(readonly status: number, msg: string) { super(msg); } }
const falha = (status: number, msg: string): never => { throw new ErroApi(status, msg); };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", HTML = "text/html;charset=utf-8";
const COM_CANAL = new Set<UploadKind>(["expedicao_pedidos", "expedicao_itens"]);

interface Ctx { p: string[]; q: URLSearchParams; corpo: any; pedido: Pedido }
type Rota = [metodo: string, caminho: RegExp, f: (c: Ctx) => unknown];
const rotulo = (kind: UploadKind) => UPLOAD_KINDS.find((k) => k.kind === kind)?.label ?? falha(400, "Tipo de planilha inválido.");
const tabelaDe = (kind: UploadKind) => BROWSABLE_TABLE[kind] ?? falha(400, "Este tipo não tem visualização de linhas.");
const canalDe = (q: URLSearchParams) => { const c = q.get("channel"); return c === "B2B" || c === "B2C" ? c : undefined; };
const busca = (q: URLSearchParams) => { const t = (q.get("q") ?? "").trim(); return t.length < 2 ? null : t; };
const idDe = (s: string) => Number(s);
const contagem = async (id: number) => (await obterContagem(id)) ?? falha(404, "Contagem não encontrada.");
const rua = (s: string) => { const r = s.toUpperCase(); return RUA_RE.test(r) ? r : falha(400, "Rua inválida (uma letra, ex.: A)."); };

/** Linhas de uma tabela com o nº de cada uma (a posição na base). */
const numeradas = (kind: UploadKind, canal?: string) =>
  base.linhas(tabelaDe(kind)).map((l, i) => ({ id: i + 1, ...l }) as Record<string, any>).filter((l) => !canal || !COM_CANAL.has(kind) || l.canal === canal);

async function depoisDeEnviar(kind: UploadKind, nome: string, linhas: number) {
  base.inserir("uploads", "(kind, status, em, arquivo, linhas)", [[kind, "ok", quando(), nome, linhas]]);
  if (kind === "armazenagem_estoque" || kind === "armazenagem_capacidade") await sincronizarFotoArmazenagem();
}

const ROTAS: Rota[] = [
  // ---- painéis e buscas
  ["GET", /^\/dashboard\/bundle$/, () => buildDashboardBundle()],
  ["GET", /^\/dashboard\/cube$/, () => buildCube()],
  ["GET", /^\/dashboard\/ritmo-bundle$/, () => buildRitmoBundle()],
  ["GET", /^\/dashboard\/digital-twin$/, () => buildDigitalTwinExtra()],
  ["GET", /^\/dashboard\/tesseract-3d$/, () => dadosTesseract()],
  ["GET", /^\/dashboard\/estoque-marketing\/app-dados$/, () => dadosAppMarketing()],
  ["GET", /^\/dashboard\/buscar-produto$/, async ({ q }) => { const t = busca(q); return { resultados: t ? await buscarProduto(t) : [] }; }],
  ["GET", /^\/dashboard\/buscar-estoque$/, async ({ q }) => {
    const t = busca(q), u = base.linhas("uploads").filter((x) => x.kind === "armazenagem_estoque" && x.status === "ok").at(-1);
    return { resultados: t ? await buscarEstoque(t) : [], carga: u ? { em: new Date(u.em).toISOString(), linhas: u.linhas } : null };
  }],
  ["GET", /^\/dashboard\/buscar-movimentacao$/, async ({ q }) => {
    const t = busca(q), iso = (n: string) => { const v = q.get(n); return v && ISO.test(v) ? v : null; }, txt = (n: string) => q.get(n)?.trim() || null;
    return t ? buscarMovimentacoes(t, { de: iso("de"), ate: iso("ate"), usuario: txt("usuario"), tipo: txt("tipo") }) : { produtos: [], total: 0, mostradas: 0 };
  }],
  ["GET", /^\/dashboard\/buscar-cliente$/, async ({ q }) => { const t = busca(q); return { resultados: t ? await buscarClientes(t) : [] }; }],
  ["GET", /^\/dashboard\/cliente$/, async ({ q }) => {
    const c = q.get("cliente")?.trim() || falha(400, "Informe o código do cliente.");
    return (await clienteDetalhe(c as string, q.get("loja") || null)) ?? falha(404, "Cliente não encontrado.");
  }],
  ["GET", /^\/dashboard\/buscar-pedido$/, async ({ q }) => { const t = busca(q); return { resultados: t ? await buscarPedidos(t) : [] }; }],
  ["GET", /^\/dashboard\/pedido\/(.+)$/, async ({ p }) => (await buscarPedidoDetalhe(p[0]!)) ?? falha(404, "Pedido não encontrado.")],
  ["GET", /^\/dashboard\/mapa-armazenagem\/corredores$/, async () => ({ corredores: await listarCorredores() })],
  ["GET", /^\/dashboard\/mapa-armazenagem\/corredor\/(.+)$/, async ({ p }) => ({ posicoes: await mapaDoCorredor(p[0]!) })],
  ["GET", /^\/dashboard\/mapa-marketing\/enderecos$/, async () => ({ enderecos: await listarEnderecosMarketing() })],
  ["GET", /^\/dashboard\/mapa-marketing\/produtos$/, async ({ q }) => ({ produtos: await produtosDoEnderecoMarketing(q.get("endereco") || (falha(400, "Informe o endereço.") as never)) })],

  // ---- contagens de inventário
  ["GET", /^\/inventario\/posicoes$/, async () => ({ posicoes: await listarPosicoesBaixa() })],
  ["GET", /^\/inventario\/dashboard$/, () => dadosDashboardContagens()],
  ["GET", /^\/inventario\/contagens$/, async () => ({ contagens: await listarContagens(), podeAdministrar: true })],
  ["POST", /^\/inventario\/contagens$/, async ({ corpo }) => {
    const txt = (v: unknown) => String(v ?? "").trim().toUpperCase(), data = txt(corpo?.data);
    if (data && !ISO.test(data)) falha(400, "Data da contagem inválida.");
    let posicoes: string[];
    if (Array.isArray(corpo?.posicoes)) {
      posicoes = corpo.posicoes.map(txt);
      if (posicoes.length > 500 || posicoes.some((x) => !POSICAO_RE.test(x))) falha(400, "Lista de posições de baixa inválida.");
    } else {
      const de = txt(corpo?.de), ate = txt(corpo?.ate);
      if (!POSICAO_RE.test(de) || !POSICAO_RE.test(ate)) falha(400, "Escolha as posições de baixa da contagem.");
      posicoes = await posicoesDaFaixa(de, ate);
    }
    return obterContagem(await criarContagem(posicoes, data || null, quemUsa()));
  }],
  ["GET", /^\/inventario\/contagens\/(\d+)$/, async ({ p }) => ({ ...(await contagem(idDe(p[0]!))), podeAdministrar: true })],
  ["GET", /^\/inventario\/contagens\/(\d+)\/ficha\.xlsx$/, async ({ p }) => {
    const f = (await (await import("./exportar/fichaContagem")).fichaXlsx(idDe(p[0]!))) ?? falha(404, "Contagem não encontrada.");
    return arquivo(f.arquivo, XLSX, f.buffer);
  }],
  ["GET", /^\/inventario\/contagens\/(\d+)\/relatorio\.html$/, async ({ p }) => {
    const r = (await (await import("./exportar/relatorioContagem")).relatorioContagemHtml(idDe(p[0]!))) ?? falha(404, "Contagem não encontrada.");
    if (r.status !== "finalizada") falha(409, "Finalize a contagem para baixar o relatório em HTML.");
    return arquivo(r.arquivo, HTML, r.html);
  }],
  ["PUT", /^\/inventario\/contagens\/(\d+)\/itens$/, async ({ p, corpo }) => {
    const id = idDe(p[0]!), bruto = corpo?.dados, dados: DadosContagem = {};
    if (bruto && typeof bruto === "object") {
      if ("conferente" in bruto) dados.conferente = String(bruto.conferente ?? "").trim() ? String(padronizarNome(String(bruto.conferente).slice(0, 150))) : null;
      for (const k of ["hora_inicio", "hora_termino"] as const) if (k in bruto) {
        const h = lerHora(bruto[k]);
        if (h === undefined) falha(400, `Horário de ${k === "hora_inicio" ? "início" : "término"} inválido (use HH:MM).`);
        dados[k] = h;
      }
    }
    const itens = (Array.isArray(corpo?.itens) ? corpo.itens : []).map((it: any) => {
      const novo: LancamentoItem = { id: Number(it?.id) };
      if (!Number.isInteger(novo.id)) falha(400, "Item inválido.");
      if ("contado" in it) {
        novo.contado = it.contado === null || it.contado === "" ? null : Number(it.contado);
        if (novo.contado !== null && !(novo.contado >= 0 && novo.contado <= 1e9)) falha(400, "Quantidade contada inválida (use número, 0 ou mais).");
      }
      if ("obs" in it) novo.obs = it.obs === null ? null : String(it.obs).slice(0, 255);
      return novo;
    });
    const alterados = itens.length ? await lancarContagem(id, itens, quemUsa()) : 0;
    if (Object.keys(dados).length) await salvarDados(id, dados);
    return { alterados, contagem: await contagem(id) };
  }],
  ["POST", /^\/inventario\/contagens\/(\d+)\/ficha$/, async ({ p, pedido }) => {
    const id = idDe(p[0]!), arq = pedido.arquivo ?? (falha(400, "Escolha o arquivo da ficha preenchida (.xlsx).") as never);
    try {
      const r = await (await import("./exportar/fichaContagem")).importarFicha(id, arq.dados, quemUsa());
      return { ...r, contagem: await contagem(id) };
    } catch (e) { return e instanceof ErroInventario || e instanceof ErroApi ? Promise.reject(e) : falha(400, "Não consegui ler a planilha: envie a ficha em .xlsx."); }
  }],
  ["POST", /^\/inventario\/contagens\/(\d+)\/status$/, async ({ p, corpo }) => {
    if (corpo?.status !== "aberta" && corpo?.status !== "finalizada") falha(400, "Status inválido.");
    await mudarStatus(idDe(p[0]!), corpo.status, quemUsa());
    return contagem(idDe(p[0]!));
  }],
  ["DELETE", /^\/inventario\/contagens\/(\d+)$/, async ({ p }) => ((await excluirContagem(idDe(p[0]!))) ? { ok: true } : falha(404, "Contagem não encontrada."))],

  // ---- contagem guiada
  ["GET", /^\/contagem-guiada\/ruas$/, async () => ({ ruas: await listarRuasGuiada() })],
  ["GET", /^\/contagem-guiada\/rua\/([^/]+)$/, async ({ p }) => ({ ...(await dadosDaRua(rua(p[0]!))), usuario: lerConfig().nome_usuario, admin: true })],
  ["PUT", /^\/contagem-guiada\/rua\/([^/]+)\/resultados$/, async ({ p, corpo }) => {
    const lista: LancamentoGuiado[] = Array.isArray(corpo?.lista) ? corpo.lista.slice(0, 500) : [];
    return { gravados: await gravarResultados(rua(p[0]!), lista.map((x) => ({ ...x, by: x.by ? String(padronizarNome(String(x.by)) ?? "") : "" })), quemUsa()) };
  }],
  ["DELETE", /^\/contagem-guiada\/rua\/([^/]+)\/resultados$/, async ({ p }) => ({ apagados: await zerarRua(rua(p[0]!)) })],

  // ---- configurações
  ["GET", /^\/config$/, () => lerConfig()],
  ["PUT", /^\/config\/km-fabrica-cd$/, ({ corpo }) => {
    const km = Number(String(corpo?.km ?? "").replace(",", "."));
    if (!(km > 0 && km <= 500)) falha(400, "Informe a distância de ida em km (entre 0,1 e 500).");
    base.tabelas["config"] = [{ ...lerConfig(), km_fabrica_cd: Math.round(km * 10) / 10, km_fabrica_cd_confirmado: true }];
    return lerConfig();
  }],
  ["PUT", /^\/config\/data-inicio$/, ({ corpo }) => {
    const data = String(corpo?.data ?? "").trim();
    if (data && !ISO.test(data)) falha(400, "Informe a data no formato AAAA-MM-DD ou deixe vazio para não cortar.");
    base.tabelas["config"] = [{ ...lerConfig(), data_inicio_historico: data || null }];
    return { config: lerConfig(), total: aplicarCorte(base, data || null), removidas: {} };
  }],
  ["PUT", /^\/config\/empresa$/, ({ corpo }) => {
    const c = lerConfig() as Record<string, unknown>;
    for (const k of ["codigo_fabrica", "codigo_cd", "cliente_interno", "prefixo_login", "nome_usuario"] as const) if (k in (corpo ?? {})) c[k] = String(corpo[k] ?? "").trim().slice(0, 60) || CONFIG_PADRAO[k];
    base.tabelas["config"] = [c];
    return lerConfig();
  }],

  // ---- planilhas
  ["GET", /^\/uploads\/kinds$/, () => ({ kinds: UPLOAD_KINDS })],
  ["GET", /^\/uploads\/export-kinds$/, () => ({ kinds: UPLOAD_KINDS.filter((k) => EXPORT_CONFIG[k.kind]).map((k) => ({ kind: k.kind, label: k.label, hasDate: !!EXPORT_CONFIG[k.kind]!.dateColumn })) })],
  ["GET", /^\/uploads$/, () => ({
    uploads: base.linhas("uploads").map((u, i) => ({ id: i + 1, kind: u.kind, original_filename: u.arquivo, rows_inserted: u.linhas, status: u.status, error_message: u.erro ?? null, uploaded_at: u.em, uploaded_by_name: null })).reverse().slice(0, 100),
  })],
  ["GET", /^\/uploads\/([a-z0-9_]+)\/export$/, async ({ p, q }) => {
    const f = await (await import("./exportar/planilha")).exportarPlanilha(p[0] as UploadKind, q.get("from"), q.get("to"));
    return f ? arquivo(f.nome, XLSX, f.dados) : falha(400, "Este tipo não tem exportação disponível.");
  }],
  ["GET", /^\/uploads\/([a-z0-9_]+)\/rows$/, ({ p, q }) => {
    const l = numeradas(p[0] as UploadKind, canalDe(q));
    return { rows: l.slice(-500).reverse(), total: l.length };
  }],
  ["DELETE", /^\/uploads\/([a-z0-9_]+)\/rows$/, ({ p, corpo }) => {
    const ids = new Set<number>(Array.isArray(corpo?.ids) ? corpo.ids : []), t = tabelaDe(p[0] as UploadKind);
    if (!ids.size) falha(400, "Selecione ao menos uma linha.");
    let i = 0;
    return { ok: true, apagadas: base.apagar(t, () => ids.has(++i)) };
  }],
  ["DELETE", /^\/uploads\/([a-z0-9_]+)$/, async ({ p, q }) => { rotulo(p[0] as UploadKind); await clearKind(p[0] as UploadKind, base, canalDe(q)); return { ok: true }; }],
  ["POST", /^\/uploads\/manual\/([a-z0-9_]+)$/, async ({ p, corpo }) => {
    const kind = p[0] as UploadKind, linhas = corpo?.rows;
    rotulo(kind);
    if (!Array.isArray(linhas) || !linhas.length) falha(400, "Nenhuma linha para enviar.");
    prepararParaDadosReais();
    const n = await runManualIngestion(kind, base, linhas);
    if (!n) falha(422, "Nenhuma linha reconhecida: confira se as colunas obrigatórias foram preenchidas.");
    aplicarCorte(base, lerConfig().data_inicio_historico, kind);
    await depoisDeEnviar(kind, "Preenchimento manual", n);
    return { ok: true, rowsInserted: n };
  }],
  ["POST", /^\/uploads\/([a-z0-9_]+)$/, async ({ p, pedido }) => {
    const kind = p[0] as UploadKind, arq = pedido.arquivo ?? (falha(400, "Nenhum arquivo enviado.") as never);
    rotulo(kind);
    if (!/\.(xlsx|xlsm|csv|json)$/i.test(arq.nome)) falha(400, "Envie um arquivo .xlsx, .xlsm, .csv ou .json.");
    try {
      const r = await importar(kind, arq.nome, new Uint8Array(arq.dados), quando());
      return { ok: true, rowsInserted: r.linhas, ignoradas: r.ignoradas, detalhe: r.detalhe };
    } catch (e) { return falha(422, `Falha ao processar a planilha: ${(e as Error).message}`); }
  }],

  // ---- planilha montada por uma tela (Exportação do Marketing App)
  ["POST", /^\/planilha$/, async ({ corpo }) => {
    if (!Array.isArray(corpo?.abas) || !corpo.abas.length) falha(400, "Marque ao menos uma planilha.");
    return arquivo(String(corpo.nome), XLSX, await (await import("./exportar/planilha")).montarPlanilha(corpo.abas));
  }],

  // ---- resumo mensal e anual
  ["GET", /^\/resumo\/periodos$/, () => periodosResumo()],
  ["GET", /^\/resumo\/mes\/(\d+)\/(\d+)$/, ({ p }) => {
    const m = { ano: Number(p[0]), mes: Number(p[1]) };
    return mesValido(m) ? resumoDoMes(m) : falha(400, "Mês fora do período do resumo.");
  }],
  ["GET", /^\/resumo\/ano\/(\d+)$/, ({ p }) => (periodosResumo().anos.some((a) => a.ano === Number(p[0])) ? resumoDoAno(Number(p[0])) : falha(400, "Ano fora do período do resumo."))],

  // ---- telemetria
  ["GET", /^\/telemetria\/opcoes$/, async () => (await import("./exportar/telemetria")).opcoesTelemetria()],
  ["GET", /^\/telemetria$/, async ({ q }) => {
    const r = await (await import("./exportar/telemetria")).gerarTelemetria(q, falha);
    return arquivo(r.arquivo, HTML, r.html, q.has("baixar"));
  }],

  // ---- páginas em HTML para abrir sem o app
  ["GET", /^\/export\/abas$/, async ({ pedido }) => {
    const { abasExportaveis } = await import("./exportar/paginas");
    const [controle_geral, ritmo, resumo] = await Promise.all((["controle_geral", "ritmo", "resumo"] as const).map((x) => abasExportaveis(x, pedido.site)));
    return { controle_geral, ritmo, resumo };
  }],
  ["GET", /^\/export\/(controle-geral|ritmo-operacional|resumo-mensal)\.html$/, async ({ p, q, pedido }) => {
    const r = await (await import("./exportar/paginas")).exportarPagina(p[0]!, q.get("abas"), pedido.site);
    return arquivo(r.nome, HTML, r.html);
  }],
];

const arquivo = (nome: string, tipo: string, dados: string | Uint8Array, baixar = true) => new RespostaArquivo({ nome, tipo, dados, baixar });
class RespostaArquivo { constructor(readonly a: Arquivo) {} }

/** Só GET deixa a base como está; o resto grava (ver trabalhador.ts). */
export const soLeitura = (p: Pedido) => p.metodo === "GET" || p.url === "/api/planilha";

export async function atender(pedido: Pedido): Promise<Resposta> {
  const u = new URL(pedido.url.replace(/^\/api/, "") || "/", "http://app");
  const caminho = u.pathname.replace(/(.)\/$/, "$1");
  for (const [metodo, re, f] of ROTAS) {
    const m = metodo === pedido.metodo ? re.exec(caminho) : null;
    if (!m) continue;
    try {
      const r = await f({ p: m.slice(1).map(decodeURIComponent), q: u.searchParams, corpo: pedido.corpo, pedido });
      return r instanceof RespostaArquivo ? { status: 200, arquivo: r.a } : { status: 200, json: r };
    } catch (e) {
      if (e instanceof ErroInventario) throw new ErroApi(e.status, e.message);
      throw e;
    }
  }
  throw new ErroApi(404, "Função não disponível nesta versão.");
}
