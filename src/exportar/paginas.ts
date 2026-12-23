/** HTML das páginas com os dados do momento embutidos: um arquivo só, que
 * abre em qualquer navegador sem o app. */
import { buildDashboardBundle } from "../kpis/bundle";
import { buildCube } from "../kpis/cube";
import { dadosDashboardContagens } from "../kpis/inventarioDashboard";
import { listarCorredores, mapaDoCorredor } from "../kpis/mapaArmazenagem";
import { listarEnderecosMarketing, produtosDoEnderecoMarketing } from "../kpis/mapaEstoqueMarketing";
import { nomeMes, periodosResumo, resumoDoAno, resumoDoMes } from "../kpis/resumo";
import { buildRitmoBundle } from "../kpis/ritmoBundle";
import { quando, quandoBR } from "../kpis/texto";

export interface Aba { id: string; label: string }
export type Pagina = "controle_geral" | "ritmo" | "resumo";

/** Abas que consultam ou gravam dados na hora: não existem no arquivo solto. */
const SO_AO_VIVO = new Set(["pedido_busca", "digital_twin", "tesseract_3d", "estoque_mkt_app", "contagem_guiada", "cliente_busca", "inventario_contagem"]);

async function baixar(site: string, caminho: string): Promise<string> {
  const r = await fetch(new URL(caminho, site));
  if (!r.ok || (caminho.endsWith(".js") && /html/.test(r.headers.get("content-type") ?? ""))) throw new Error("Não encontrei os arquivos da página. Recarregue o app e tente de novo.");
  return r.text();
}

export async function abasExportaveis(pagina: Pagina, site: string): Promise<Aba[]> {
  if (pagina === "resumo") return periodosResumo().anos.flatMap((a) => [
    ...a.meses.map((m) => { const n = nomeMes(m); return { id: `${m.ano}-${String(m.mes).padStart(2, "0")}`, label: `${n[0]!.toUpperCase()}${n.slice(1)}${m.parcial ? " (em andamento)" : ""}` }; }),
    { id: `ano-${a.ano}`, label: `Visão do ano ${a.ano}` },
  ]);
  if (pagina === "ritmo") return [...(await baixar(site, "paginas/ritmo.html")).matchAll(/class="tab-btn[^"]*" data-tab="([^"]+)" type="button">([^<]+)</g)].map((m) => ({ id: m[1]!, label: m[2]!.trim() }));
  const html = await baixar(site, "paginas/dashboard.html"), ini = html.indexOf("const TODAS_ABAS = [");
  return [...html.slice(ini, html.indexOf("];", ini)).matchAll(/\{id:'([^']+)', label:'([^']+)'/g)].map((m) => ({ id: m[1]!, label: m[2]! })).filter((a) => !SO_AO_VIVO.has(a.id));
}

/** "<" escapado: nenhum texto dos dados fecha a tag. */
const json = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
function embutir(html: string, dados: unknown, abas: string[]) {
  html = html.replace(/<script src="ponte\.js"><\/script>\s*/, ""); // sem app por perto, a ponte levaria à página inicial
  const i = html.indexOf("<script>");
  return `${html.slice(0, i)}<script>window.__EXPORT__ = true; window.__EXPORT_TABS__ = ${json(abas)}; window.__EXPORT_DATA__ = ${json(dados)};</script>\n${html.slice(i)}`;
}

const NOMES: Record<string, { pagina: Pagina; arquivo: string }> = {
  "controle-geral": { pagina: "controle_geral", arquivo: "controle-geral" }, "ritmo-operacional": { pagina: "ritmo", arquivo: "ritmo-operacional" }, "resumo-mensal": { pagina: "resumo", arquivo: "resumo" },
};

export async function exportarPagina(rota: string, pedidas: string | null, site: string) {
  const { pagina, arquivo } = NOMES[rota]!, todas = await abasExportaveis(pagina, site), quer = new Set((pedidas ?? "").split(",").filter(Boolean));
  const abas = quer.size ? todas.filter((a) => quer.has(a.id)) : todas, ids = new Set(abas.map((a) => a.id));
  if (!abas.length) throw new Error("Escolha pelo menos uma aba para exportar.");
  const html = pagina === "controle_geral" ? await controle(ids, site) : pagina === "resumo" ? await resumo(ids, site)
    : embutir(await baixar(site, "paginas/ritmo.html"), { RITMO_BUNDLE: await buildRitmoBundle(), CUBE: await buildCube() }, [...ids]);
  const sufixo = abas.length === todas.length ? "" : abas.length === 1 ? `_${abas[0]!.id}` : `_${abas.length}-${pagina === "resumo" ? "periodos" : "abas"}`;
  return { html, nome: `${arquivo}_${quando().slice(0, 10)}${sufixo}.html` };
}

async function controle(ids: Set<string>, site: string) {
  const MAPA_CORREDORES = ids.has("armazenagem") || ids.has("planta_galpao") ? await listarCorredores() : [];
  const MAPA_MKT_ENDERECOS = ids.has("estoque_marketing") ? await listarEnderecosMarketing() : [];
  const MAPA_GRADES: Record<string, unknown> = {}, MAPA_MKT_PRODUTOS: Record<string, unknown> = {};
  if (ids.has("armazenagem")) for (const c of MAPA_CORREDORES) MAPA_GRADES[c.corredor] = await mapaDoCorredor(c.corredor);
  for (const e of MAPA_MKT_ENDERECOS) MAPA_MKT_PRODUTOS[e.endereco] = await produtosDoEnderecoMarketing(e.endereco);
  const dados = {
    DATA: await buildDashboardBundle(), CUBE: await buildCube(), MAPA_CORREDORES, MAPA_GRADES, MAPA_MKT_ENDERECOS, MAPA_MKT_PRODUTOS,
    INV_DASH: ids.has("inventario_dashboard") ? await dadosDashboardContagens() : null,
  };
  if (ids.has("planta_galpao")) Object.assign(dados, { GALPAO_3D: await galpao3d(MAPA_CORREDORES, site) });
  return embutir(await baixar(site, "paginas/dashboard.html"), dados, [...ids]);
}

/** Simulação 3D num arquivo só: motor 3D e corredores dentro da página. */
async function galpao3d(corredores: unknown, site: string) {
  const html = await baixar(site, "paginas/galpao-3d.html"), three = await baixar(site, "paginas/three-r128.js");
  return html.replace(/<script src="ponte\.js"><\/script>\s*/, "")
    .replace('<script src="three-r128.js"></script>', () => `<script>${three}</script>\n<script>window.__CORREDORES__ = ${json(corredores)};</script>`);
}

/** A página do Resumo (empacotada à parte em exportar/, no build) com os meses escolhidos. */
async function resumo(ids: Set<string>, site: string) {
  const js = await baixar(site, "exportar/resumo.js"), css = await baixar(site, "exportar/resumo.css"), periodos = periodosResumo();
  const meses: Record<string, unknown> = {}, anos: Record<string, unknown> = {}, lista = [];
  for (const a of periodos.anos) {
    const sel = a.meses.filter((m) => ids.has(`${m.ano}-${String(m.mes).padStart(2, "0")}`)), comAno = ids.has(`ano-${a.ano}`);
    if (!sel.length && !comAno) continue;
    for (const m of sel) meses[`${m.ano}-${m.mes}`] = await resumoDoMes(m);
    if (comAno) anos[a.ano] = await resumoDoAno(a.ano);
    lista.push({ ano: a.ano, meses: sel, semVisaoAno: !comAno });
  }
  return `<!doctype html>
<html lang="pt-BR" data-theme="im"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Resumo — Controle Geral</title>
<link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet"><style>${css}</style></head>
<body><div id="root"></div>
<script>window.__RESUMO_EXPORT__ = ${json({ periodos: { ...periodos, anos: lista, geradoEm: quandoBR(new Date()) }, meses, anos })};</script>
<script>${js.replace(/<\/(script)/gi, "<\\/$1")}</script></body></html>`;
}
