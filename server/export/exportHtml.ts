import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDashboardBundle } from "../kpis/bundle.js";
import { buildCube } from "../kpis/cube.js";
import { buildRitmoBundle } from "../kpis/ritmoBundle.js";
import { listarCorredores, mapaDoCorredor } from "../kpis/mapaArmazenagem.js";
import { listarEnderecosMarketing, produtosDoEnderecoMarketing } from "../kpis/mapaEstoqueMarketing.js";
import { nomeMes, periodosResumo, resumoDoAno, resumoDoMes } from "../kpis/resumo.js";
import { dadosDashboardContagens } from "../kpis/inventarioDashboard.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const viewsDir = join(__dirname, "..", "views");
// Pacote do Resumo para o HTML offline (vite.export.config.ts): raiz/dist-export,
// tanto rodando de server/ (dev) quanto de dist-server/ (produção).
const exportDir = join(__dirname, "..", "..", "dist-export");

/** Injeta um <script> com os dados já embutidos logo antes do <script>
 * principal da página (que faz fetch() quando `window.__EXPORT__` não
 * está setado -- ver `bootstrap()` em dashboard.html/ritmo.html). O HTML
 * resultante funciona sozinho, sem servidor, sem login: um arquivo só. */
function injectExportData(html: string, data: Record<string, unknown>, abas?: string[]): string {
  const script = `<script>\nwindow.__EXPORT__ = true;\n`
    + (abas ? `window.__EXPORT_TABS__ = ${JSON.stringify(abas)};\n` : "")
    // "<" escapado: um HTML embutido (ex.: a Simulação 3D) traz </script> no meio do texto
    + `window.__EXPORT_DATA__ = ${JSON.stringify(data).replace(/</g, "\\u003c")};\n</script>\n`;
  const marker = "<script>";
  const idx = html.indexOf(marker);
  if (idx === -1) throw new Error("Não achou a tag <script> principal da página pra injetar os dados.");
  return html.slice(0, idx) + script + html.slice(idx);
}

/** Monta o Mapa do Galpão inteiro (todos os corredores já abertos) pra
 * exportação funcionar offline -- ao vivo, cada corredor só é buscado
 * quando o usuário clica nele. */
async function buildMapaGrades(corredores: { corredor: string }[]) {
  const grades: Record<string, unknown> = {};
  for (const c of corredores) {
    grades[c.corredor] = await mapaDoCorredor(c.corredor);
  }
  return grades;
}

async function buildMapaMktProdutos(enderecos: { endereco: string }[]) {
  const produtos: Record<string, unknown> = {};
  for (const e of enderecos) {
    produtos[e.endereco] = await produtosDoEnderecoMarketing(e.endereco);
  }
  return produtos;
}

/** Abas que dependem de consulta ao banco na hora (busca de pedido, fichas
 * de contagem com lançamento) ou de dado que não vai no HTML (Torre 3D) --
 * no arquivo offline só mostrariam "não disponível", então nem aparecem como
 * opção de exportação. O Dashboard geral das contagens vai: as fichas vão
 * embutidas (INV_DASH) e as contas/filtros rodam na própria página. */
const ABAS_SO_AO_VIVO = new Set(["pedido_busca", "digital_twin", "tesseract_3d", "estoque_mkt_app", "contagem_guiada", "cliente_busca", "inventario_contagem"]);

export interface AbaExportavel { id: string; label: string }
export type PaginaExport = "controle_geral" | "ritmo" | "resumo";

/** Abas que dá pra exportar de cada página, lidas do próprio HTML (fonte
 * única: aba nova aparece aqui sem mexer neste arquivo), na ordem da barra
 * de abas. Controle Geral: lista TODAS_ABAS do dashboard.html. Ritmo
 * Operacional: os botões `data-tab` da barra de abas do ritmo.html. */
export async function abasExportaveis(pagina: PaginaExport = "controle_geral"): Promise<AbaExportavel[]> {
  if (pagina === "resumo") {
    // Resumo Mensal e Anual: cada mês do histórico e a visão de cada ano.
    return periodosResumo().anos.flatMap((a) => [
      ...a.meses.map((m) => {
        const nome = nomeMes(m);
        return { id: `${m.ano}-${String(m.mes).padStart(2, "0")}`, label: `${nome[0]!.toUpperCase()}${nome.slice(1)}${m.parcial ? " (em andamento)" : ""}` };
      }),
      { id: `ano-${a.ano}`, label: `Visão do ano ${a.ano}` },
    ]);
  }
  if (pagina === "ritmo") {
    const html = await readFile(join(viewsDir, "ritmo.html"), "utf-8");
    const abas = [...html.matchAll(/class="tab-btn[^"]*" data-tab="([^"]+)" type="button">([^<]+)</g)]
      .map((m) => ({ id: m[1], label: m[2].trim() }));
    if (!abas.length) throw new Error("Barra de abas não encontrada no ritmo.html.");
    return abas;
  }
  const html = await readFile(join(viewsDir, "dashboard.html"), "utf-8");
  const ini = html.indexOf("const TODAS_ABAS = [");
  const fim = html.indexOf("];", ini);
  if (ini === -1 || fim === -1) throw new Error("Lista de abas (TODAS_ABAS) não encontrada no dashboard.html.");
  const abas: AbaExportavel[] = [];
  for (const m of html.slice(ini, fim).matchAll(/\{id:'([^']+)', label:'([^']+)'/g)) {
    if (!ABAS_SO_AO_VIVO.has(m[1])) abas.push({ id: m[1], label: m[2] });
  }
  return abas;
}

/** Recorte pedido ∩ abas existentes; vazio/ausente = todas. */
function recortarAbas(disponiveis: AbaExportavel[], abasPedidas?: string[]): AbaExportavel[] {
  const pedidas = new Set(abasPedidas ?? []);
  const abas = pedidas.size ? disponiveis.filter((a) => pedidas.has(a.id)) : disponiveis;
  if (!abas.length) throw new Error("Nenhuma aba válida escolhida para exportar.");
  return abas;
}

/** `abasPedidas` vazio/ausente = todas as exportáveis. Só monta os dados
 * pesados que alguma aba escolhida usa: o Mapa do Galpão completo
 * (Armazenagem), a ocupação por corredor (também da Planta do Galpão) e o
 * Mapa das Prateleiras (Estoque Marketing). */
export async function buildControleGeralExportHtml(abasPedidas?: string[]): Promise<{ html: string; abas: AbaExportavel[] }> {
  const abas = recortarAbas(await abasExportaveis("controle_geral"), abasPedidas);
  const ids = new Set(abas.map((a) => a.id));

  const [DATA, CUBE, MAPA_CORREDORES, MAPA_MKT_ENDERECOS, INV_DASH] = await Promise.all([
    buildDashboardBundle(),
    buildCube(),
    ids.has("armazenagem") || ids.has("planta_galpao") ? listarCorredores() : Promise.resolve([]),
    ids.has("estoque_marketing") ? listarEnderecosMarketing() : Promise.resolve([]),
    ids.has("inventario_dashboard") ? dadosDashboardContagens() : Promise.resolve(null),
  ]);
  // Simulação 3D da Planta do Galpão: o HTML inteiro vai embutido (aparece num iframe srcdoc)
  const GALPAO_3D = ids.has("planta_galpao") ? await readFile(join(viewsDir, "galpao3d.html"), "utf-8") : null;
  const [MAPA_GRADES, MAPA_MKT_PRODUTOS] = await Promise.all([
    buildMapaGrades(ids.has("armazenagem") ? MAPA_CORREDORES : []),
    buildMapaMktProdutos(MAPA_MKT_ENDERECOS),
  ]);

  const html = await readFile(join(viewsDir, "dashboard.html"), "utf-8");
  return {
    html: injectExportData(html, { DATA, CUBE, MAPA_CORREDORES, MAPA_GRADES, MAPA_MKT_ENDERECOS, MAPA_MKT_PRODUTOS, INV_DASH, GALPAO_3D }, [...ids]),
    abas,
  };
}

/** Mesmo recorte do Controle Geral: a página mostra só as abas escolhidas
 * (window.__EXPORT_TABS__, aplicado no initUI do ritmo.html). */
export async function buildRitmoExportHtml(abasPedidas?: string[]): Promise<{ html: string; abas: AbaExportavel[] }> {
  const abas = recortarAbas(await abasExportaveis("ritmo"), abasPedidas);
  const [RITMO_BUNDLE, CUBE] = await Promise.all([buildRitmoBundle(), buildCube()]);
  const html = await readFile(join(viewsDir, "ritmo.html"), "utf-8");
  return { html: injectExportData(html, { RITMO_BUNDLE, CUBE }, abas.map((a) => a.id)), abas };
}

/** Escapa o que fecharia a tag <script> no meio do conteúdo embutido. */
const seguroEmScript = (texto: string) => texto.replace(/<\/(script)/gi, "<\\/$1");

/** Resumo Mensal e Anual: a página React empacotada à parte (dist-export,
 * gerado por `npm run build`) + os dados dos meses/anos escolhidos embutidos
 * em window.__RESUMO_EXPORT__. Um arquivo só, abre sem servidor nem login. */
export async function buildResumoExportHtml(abasPedidas?: string[]): Promise<{ html: string; abas: AbaExportavel[] }> {
  const abas = recortarAbas(await abasExportaveis("resumo"), abasPedidas);
  let js: string, css: string;
  try {
    [js, css] = await Promise.all([readFile(join(exportDir, "resumo.js"), "utf-8"), readFile(join(exportDir, "resumo.css"), "utf-8")]);
  } catch {
    throw new Error("Pacote do Resumo para exportação não encontrado (dist-export). Rode `npm run build` no servidor.");
  }
  const ids = new Set(abas.map((a) => a.id));
  const periodos = periodosResumo();
  const meses: Record<string, unknown> = {};
  const anos: Record<string, unknown> = {};
  const anosOut = [];
  for (const a of periodos.anos) {
    const mesesSel = a.meses.filter((m) => ids.has(`${m.ano}-${String(m.mes).padStart(2, "0")}`));
    const comAno = ids.has(`ano-${a.ano}`);
    if (!mesesSel.length && !comAno) continue;
    for (const m of mesesSel) meses[`${m.ano}-${m.mes}`] = await resumoDoMes(m);
    if (comAno) anos[String(a.ano)] = await resumoDoAno(a.ano);
    anosOut.push({ ano: a.ano, meses: mesesSel, semVisaoAno: !comAno });
  }
  const agora = new Date();
  const geradoEm = `${String(agora.getDate()).padStart(2, "0")}/${String(agora.getMonth() + 1).padStart(2, "0")}/${agora.getFullYear()} `
    + `${String(agora.getHours()).padStart(2, "0")}:${String(agora.getMinutes()).padStart(2, "0")}`;
  const dados = { periodos: { ...periodos, anos: anosOut, geradoEm }, meses, anos };
  const json = JSON.stringify(dados).replace(/</g, "\\u003c");
  const html = `<!doctype html>
<html lang="pt-BR" data-theme="im">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Resumo — Controle Geral GLP</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script>window.__RESUMO_EXPORT__ = ${json};</script>
<script>${seguroEmScript(js)}</script>
</body>
</html>
`;
  return { html, abas };
}
