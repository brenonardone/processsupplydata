import "./estilo.css";
import { UPLOAD_KINDS, type UploadKind } from "./ingest/registry";
import { ehDadoLocal, esquecerRascunhos, gravarLocais, lerLocais } from "./dados/locais";
import { soLeitura } from "./leitura";
import { criarSincronia } from "./sincronia/sincronia";
import type { Pedido } from "./api";
import type { Resumo } from "./motor";
import type { Acoes } from "./trabalhador";

const worker = new Worker(new URL("./trabalhador.ts", import.meta.url), { type: "module" });
const espera = new Map<number, { ok: (v: any) => void; erro: (e: Error) => void }>();
let seq = 0;
worker.onmessage = (e) => {
  const p = espera.get(e.data.id);
  espera.delete(e.data.id);
  if ("erro" in e.data) p?.erro(new Error(e.data.erro)); else p?.ok(e.data.ok);
};
worker.onerror = () => { for (const p of espera.values()) p.erro(new Error("O app parou de responder. Recarregue a página.")); espera.clear(); };
function pedir<A extends keyof Acoes>(acao: A, arg?: Parameters<Acoes[A]>[0], transferir: Transferable[] = []): Promise<Awaited<ReturnType<Acoes[A]>>> {
  return new Promise((ok, erro) => { espera.set(++seq, { ok, erro }); worker.postMessage({ id: seq, acao, arg }, transferir); });
}

/** Outras abas abertas leem os dados de novo quando esta grava. */
const avisarAbas = () => { try { localStorage.setItem("cg-versao", String(Date.now() + Math.random())); } catch { /* só esta aba */ } };
let desatualizada = false;
const sinc = criarSincronia({
  pedir,
  aoMudar: () => desenharSync(),
  antes: () => atualizarAba(),
  // o painel aberto sai antes: ele tem os dados antigos em memória
  trocarDados: async (f) => { if (view.querySelector("iframe")) view.replaceChildren(); try { await f(); avisarAbas(); } finally { await recarregar(); } },
});
/** Toda gravação passa por aqui, para entrar na sincronização. */
const gravar = <A extends keyof Acoes>(acao: A, arg?: Parameters<Acoes[A]>[0], transferir: Transferable[] = [], valeu?: (r: Awaited<ReturnType<Acoes[A]>>) => boolean) =>
  sinc.aoGravar(async (): Promise<Awaited<ReturnType<Acoes[A]>>> => {
    if (desatualizada) await pedir("reler"); // nunca grava por cima do que outra aba salvou
    const r = await pedir(acao, arg, transferir);
    avisarAbas();
    return r;
  }, valeu);
window.addEventListener("storage", (e) => {
  if (e.key === "cg-versao") { desatualizada = true; if (document.hasFocus()) void atualizarAba(); }
  else if (ehDadoLocal(e.key) && !R?.exemplo) sinc.marcar();
  else if (e.key === "cg-sincronia") desenharSync();
});
async function atualizarAba() { if (!desatualizada) return; desatualizada = false; await pedir("reler"); await recarregar(); }
window.addEventListener("focus", () => void atualizarAba());

/** Atende as páginas dos painéis (public/paginas/ponte.js) e atualiza o resumo depois de cada gravação. */
Object.assign(window, {
  __API__: async (p: Omit<Pedido, "site">) => {
    const pedido = { ...p, site: new URL(".", location.href).href }, anexos = p.arquivo ? [p.arquivo.dados] : [];
    const r = soLeitura(p) ? await pedir("api", pedido, anexos) : await gravar("api", pedido, anexos, (x) => x.status < 400);
    if (p.metodo !== "GET" && r.status < 400) { R = await pedir("resumo"); rodape(); }
    return r;
  },
  __AVISO__: (msg: string) => toast(msg, true),
});

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (v: number, casas = 0) => v.toLocaleString("pt-BR", { maximumFractionDigits: casas });
const pct = (v: number | null) => (v === null ? "—" : `${num(v * 100, 1)}%`);
const dataBr = (iso: string) => iso.split("-").reverse().join("/");
const agora = () => new Date().toLocaleString("sv-SE").slice(0, 16);
const quando = (em: string) => `${dataBr(em.slice(0, 10))} ${em.slice(11, 16)}`;
const plural = (n: number, um: string, varios: string) => `${num(n)} ${n === 1 ? um : varios}`;

let toastT = 0;
function toast(msg: string, erro = false) {
  const t = $("#toast");
  t.textContent = msg; t.className = erro ? "erro" : ""; t.hidden = false;
  clearTimeout(toastT);
  toastT = window.setTimeout(() => { t.hidden = true; }, erro ? 9000 : 4500);
}

const GRUPOS: { titulo: string; tipos: UploadKind[] }[] = [
  { titulo: "Expedição", tipos: ["expedicao_pedidos", "expedicao_itens"] },
  { titulo: "Recebimento", tipos: ["recebimento", "recebimento_resumo", "recebimento_terceiros"] },
  { titulo: "Armazenagem", tipos: ["armazenagem_capacidade", "armazenagem_estoque", "fichas_palete", "arm40_unidades", "estoque_marketing", "movimentacao"] },
  { titulo: "Marketing App", tipos: ["mkt_enderecos", "mkt_estoque_atual", "mkt_movimentos", "mkt_medidas"] },
  { titulo: "Devolução e avarias", tipos: ["devolucao", "avarias"] },
  { titulo: "Controles", tipos: ["inventario_ciclico", "condicoes_ambientais"] },
];
const TELAS = ["inicio", "controle", "ritmo", "resumo", "telemetria", "admin", "uploads", "ajustes"] as const;
type Tela = (typeof TELAS)[number];
/** Painéis: páginas próprias, abertas num quadro que conversa com o app pela ponte. */
const PAINEIS: Partial<Record<Tela, { titulo: string; url: (aba: string) => string }>> = {
  controle: { titulo: "Controle Geral", url: (aba) => `paginas/dashboard.html${aba ? `#${encodeURIComponent(aba)}` : ""}` },
  ritmo: { titulo: "Ritmo Operacional", url: () => "paginas/ritmo.html" },
  resumo: { titulo: "Resumo", url: () => "telas.html#/resumo" },
  telemetria: { titulo: "Telemetria", url: () => "telas.html#/telemetria" },
  admin: { titulo: "Administração", url: () => "telas.html#/admin" },
};

let R: Resumo;
const view = $("#view");

function cabecalho(titulo: string, texto: string) {
  return `<header class="head"><h1>${titulo}</h1><p>${texto}</p></header>`;
}
const destino = () => (sinc.estado() ? "Elas são lidas neste navegador e vão para o seu repositório no GitHub." : "Elas são lidas neste navegador e não saem deste aparelho.");
const selo = () => (R.exemplo ? `<div class="aviso">Você está vendo <b>dados fictícios de exemplo</b>. Eles somem quando a primeira planilha real for enviada.</div>` : "");
const vazio = () => `<section class="card vazio"><h2>Nenhuma planilha carregada</h2>
  <p>Envie as planilhas da operação para montar os painéis. ${destino()}</p>
  <div class="acoes"><a class="btn pri" href="#uploads">Enviar planilhas</a><button data-acao="exemplo">Ver com dados de exemplo</button></div></section>`;

function telaInicio() {
  const n = R.numeros;
  if (!n) { view.innerHTML = `<div class="wrap">${cabecalho("Controle Geral", "Indicadores do armazém a partir das planilhas da operação.")}${vazio()}</div>`; return; }
  const kpi = (aba: string, tipo: UploadKind[], rotulo: string, valor: string, sub: string) => {
    const tem = tipo.some((t) => R.ultima[t]);
    return `<a class="kpi" href="#controle/${aba}"><span>${rotulo}</span><b>${tem ? valor : "—"}</b><em>${tem ? sub : "planilha não enviada"}</em></a>`;
  };
  view.innerHTML = `<div class="wrap">
    ${cabecalho("Controle Geral", n.periodo[0] ? `Pedidos emitidos de ${dataBr(n.periodo[0])} a ${dataBr(n.periodo[1])}. Toque num indicador para abrir a área.` : "Toque num indicador para abrir a área.")}
    ${selo()}
    <section class="kpis" aria-label="Indicadores">
      ${kpi("expedicao", ["expedicao_pedidos"], "Pedidos", num(n.pedidos), `${num(n.faturados)} faturados`)}
      ${kpi("recebimento", ["recebimento"], "Carretas da fábrica", num(n.carretas), `${num(n.unidadesRecebidas)} unidades`)}
      ${kpi("armazenagem", ["armazenagem_capacidade"], "Ocupação", pct(n.ocupacao), `${num(n.livres)} posições livres`)}
      ${kpi("movimentacao", ["movimentacao"], "Movimentações", num(n.movimentacoes), plural(n.operadores, "operador", "operadores"))}
      ${kpi("devolucao", ["devolucao"], "Devoluções", num(n.devolucoes), `${num(n.unidadesDevolvidas)} unidades`)}
      ${kpi("avarias", ["avarias"], "Unidades avariadas", num(n.avarias), "avarias e vencidos")}
      ${kpi("inventario_ciclico", ["inventario_ciclico"], "Acuracidade", pct(n.acuracidade), plural(n.ruas, "rua auditada", "ruas auditadas"))}
    </section>
    <section class="card"><h2>Planilhas em uso</h2><div class="rola"><table><thead><tr><th>Base</th><th>Última carga</th><th>Arquivo</th><th class="n">Linhas</th></tr></thead><tbody>
      ${UPLOAD_KINDS.map((k) => { const u = R.ultima[k.kind]; return `<tr class="${u ? "" : "sem"}"><td>${esc(k.label)}</td><td>${u ? quando(u.em) : "não enviada"}</td><td>${esc(u?.arquivo ?? "")}</td><td class="n">${u ? num(u.linhas) : ""}</td></tr>`; }).join("")}
    </tbody></table></div></section></div>`;
}

function telaUploads() {
  view.innerHTML = `<div class="wrap">${cabecalho("Uploads", `Aceita .xlsx, .xlsm, .csv e .json. ${destino()}`)}${selo()}
    ${GRUPOS.map((g) => `<section><h2 class="sec">${g.titulo}</h2><div class="cols">${g.tipos.map((t) => {
      const k = UPLOAD_KINDS.find((x) => x.kind === t)!, u = R.ultima[t];
      return `<label class="card up" data-kind="${t}"><input type="file" accept=".xlsx,.xlsm,.csv,.json"><h3>${esc(k.label.replace(/^.*? — /, ""))}</h3><p>${esc(k.hint)}</p>
        <div class="pe"><span class="tag ${k.replace ? "" : "soma"}">${k.replace ? "substitui a anterior" : "soma ao histórico"}</span><span class="est">${u ? `${quando(u.em)} · ${num(u.linhas)} linhas` : "ainda não enviada"}</span></div></label>`;
    }).join("")}</div></section>`).join("")}</div>`;
}

function telaAjustes() {
  const campo = (nome: "codigo_fabrica" | "codigo_cd" | "cliente_interno" | "prefixo_login" | "nome_usuario", rotulo: string, ajuda: string, obrigatorio = false) =>
    `<label>${rotulo}<input name="${nome}" maxlength="60" autocomplete="off" ${obrigatorio ? "required" : ""} value="${esc(R.config[nome])}"></label>${ajuda ? `<small>${ajuda}</small>` : ""}`;
  view.innerHTML = `<div class="wrap">${cabecalho("Dados e ajustes", sinc.estado() ? "Os dados ficam neste navegador e no seu repositório do GitHub." : "Os dados ficam só neste navegador. Para usar em outro aparelho, ligue a sincronização ou baixe a cópia aqui e restaure lá.")}${selo()}
    <div class="cols">
      <section class="card larga" id="sync"></section>
      <section class="card"><h2>Cópia dos dados</h2><p>Um arquivo com tudo o que foi carregado. Contém dados da operação: guarde em local seguro.</p>
        <div class="acoes"><button data-acao="copia" ${R.temDados ? "" : "disabled"}>Baixar cópia</button><label class="btn">Restaurar cópia<input type="file" id="restaurar" accept=".json" hidden></label></div></section>
      <form class="card" id="form-config"><h2>Ajustes dos painéis</h2>${R.exemplo ? "<p>Disponível depois que você enviar uma planilha ou apagar o exemplo.</p>" : ""}
        <label>Ignorar registros antes de<input type="date" name="inicio" value="${esc(R.config.data_inicio_historico ?? "")}"></label><small>Em branco, usa todo o histórico. Ao salvar, os registros anteriores à data são removidos.</small>
        <label>Distância da fábrica ao CD, só ida (km)<input type="number" name="km" min="0.5" max="500" step="0.5" required value="${R.config.km_fabrica_cd}"></label>
        ${campo("codigo_fabrica", "Código da fábrica na coluna ORIGEM", "Usado nas carretas, nos km e nas transferências.", true)}
        ${campo("codigo_cd", "Código do seu armazém na coluna DESTINO", "", true)}
        ${campo("cliente_interno", "Início do nome da própria empresa em CLI NOME", "Separa as vendas internas no Financeiro. Em branco, não separa.")}
        ${campo("prefixo_login", "Texto antes do nome no login do operador", "Por exemplo, \"empresa.\" em empresa.anasilva.")}
        ${campo("nome_usuario", "Seu nome", "Assina as contagens feitas neste aparelho.")}
        <div class="acoes"><button class="pri" ${R.exemplo ? "disabled" : ""}>Salvar ajustes</button></div></form>
      <section class="card"><h2>Apagar tudo</h2><p>${sinc.estado() ? "Remove tudo deste navegador, do GitHub e dos outros aparelhos ligados a ele. Para limpar só este aparelho, desconecte a sincronização antes." : "Remove tudo o que foi carregado neste navegador, inclusive as cópias de segurança. Não dá para desfazer."}</p>
        <div class="acoes"><button class="dan" data-acao="apagar" ${R.temDados ? "" : "disabled"}>Apagar dados</button></div></section>
    </div></div>`;
  desenharSync();
  void desenharCopias();
}

/* ---- Sincronização ---- */
const REPO_DO_SITE = (() => { const u = /^([^.]+)\.github\.io$/.exec(location.hostname)?.[1]; return u ? `${u}/${location.pathname.split("/")[1] || `${u}.github.io`}` : ""; })();
/** Conexão em andamento: fica só na memória até dar certo. */
let tentativa = { repo: REPO_DO_SITE, branch: "dados", token: "", passo: "dados" as "dados" | "publico" | "escolher", github: "", aparelho: "", aceitaPublico: false, erro: "", ocupado: false };
const AVISO_PUBLICO = "<b>Este repositório é público.</b> Qualquer pessoa pode abrir o github.com e ver tudo o que for sincronizado: pedidos, clientes, valores e nomes.";

function textoSync(): string {
  const s = sinc.situacao(), e = sinc.estado();
  if (s.tipo === "erro") return s.msg!;
  if (s.tipo === "sincronizando") return "sincronizando…";
  if (s.tipo === "pendente") return "aguardando envio";
  const d = e?.ultima ? new Date(e.ultima) : null, hoje = d?.toDateString() === new Date().toDateString();
  return `em dia, última sincronização ${d ? `${hoje ? "" : `em ${d.toLocaleDateString("pt-BR")} `}às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "ainda não feita"}`;
}
function desenharSync() {
  const s = sinc.situacao(), f = $("#faixa"), el = document.querySelector<HTMLElement>("#sync");
  f.hidden = s.tipo !== "erro" || !!el;
  if (!f.hidden) f.innerHTML = `Sincronização parada: ${esc(s.msg)} <u>Ver em Ajustes</u>`;
  if (R) rodape();
  if (!el) return;
  const e = sinc.estado(), t = tentativa, ocup = t.ocupado ? "disabled" : "";
  const chave = JSON.stringify([s, e?.ultima, e?.privado, e?.repo, t.passo, t.erro, t.ocupado]);
  if (el.dataset.chave === chave) return; // nada mudou: não mexe no que está sendo digitado
  el.dataset.chave = chave;
  const erro = t.erro ? `<p class="estado erro" role="alert">${esc(t.erro)}</p>` : "";
  if (e) {
    el.innerHTML = `<h2>Sincronização</h2><p class="estado ${s.tipo}" role="status">${esc(textoSync())}</p>
      <p>Os dados ficam em <b>dados.json</b>, na branch <b>${esc(e.branch)}</b> de <b>${esc(e.repo)}</b>.</p>${e.privado ? "" : `<div class="aviso">${AVISO_PUBLICO}</div>`}
      <div class="acoes"><button class="pri" data-acao="sinc-agora" ${s.tipo === "sincronizando" ? "disabled" : ""}>Sincronizar agora</button><button data-acao="sinc-sair">Desconectar</button></div>`;
  } else if (t.passo === "publico") {
    el.innerHTML = `<h2>Sincronização</h2><div class="aviso">${AVISO_PUBLICO}</div><p>Nada foi enviado ainda. O mais seguro é criar um repositório privado só para os dados (pode ser no plano gratuito) e usar o nome dele aqui.</p>${erro}
      <div class="acoes"><button class="pri" data-acao="sinc-voltar" ${ocup}>Usar outro repositório</button><button class="dan" data-acao="sinc-publico" ${ocup}>Conectar mesmo assim</button></div>`;
  } else if (t.passo === "escolher") {
    el.innerHTML = `<h2>Qual versão manter?</h2><p>Este aparelho e o GitHub têm dados diferentes. A versão que sair fica guardada nas cópias de segurança deste aparelho.</p>
      <p><b>No GitHub:</b> ${esc(t.github)}</p><p><b>Neste aparelho:</b> ${esc(t.aparelho)}</p>${erro}
      <div class="acoes"><button data-acao="sinc-github" ${ocup}>Usar os do GitHub</button><button data-acao="sinc-aparelho" ${ocup}>Enviar os deste aparelho</button><button data-acao="sinc-voltar" ${ocup}>Cancelar</button></div>`;
  } else {
    el.innerHTML = `<h2>Sincronização</h2><p>Guarda os dados num repositório seu do GitHub, para não perder nada ao limpar o navegador ou trocar de aparelho.</p>
      <form id="form-sync"><label>Repositório<input name="repo" required placeholder="usuario/repositorio" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(t.repo)}"></label><small>Prefira um repositório privado só para os dados, criado com um arquivo README.</small>
        <label>Branch<input name="branch" required autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(t.branch)}"></label><small>Se não existir, o app cria. Não pode ser a branch principal.</small>
        <label>Token de acesso<input name="token" type="password" required autocomplete="off" value="${esc(t.token)}"></label><small>Fica só neste aparelho. Não entra nas cópias nem no GitHub.</small>
        ${erro}<div class="acoes"><button class="pri" ${ocup}>${t.ocupado ? "Conectando…" : "Conectar"}</button></div></form>
      <details><summary>Como criar o token</summary><ol><li>No github.com, abra Settings › Developer settings › Fine-grained tokens e toque em Generate new token.</li>
        <li>Em Repository access, escolha Only select repositories e marque só este repositório.</li><li>Em Permissions, coloque Contents como Read and write.</li><li>Gere, copie o token e cole aqui.</li></ol></details>`;
  }
}
async function conectar(resp: { manter?: "github" | "aparelho" } = {}) {
  const t = tentativa;
  Object.assign(t, { ocupado: true, erro: "" });
  desenharSync();
  try {
    const r = await sinc.conectar({ repo: t.repo, branch: t.branch, token: t.token }, { aceitaPublico: t.aceitaPublico, ...resp });
    if (r.passo === "pronto") { Object.assign(t, { passo: "dados", token: "", aceitaPublico: false }); toast("Sincronização ligada"); }
    else Object.assign(t, r);
  } catch (e) { t.erro = (e as Error).message; }
  t.ocupado = false;
  if (sinc.estado()) await recarregar(); else desenharSync();
}
async function desenharCopias() {
  const lista = await pedir("copias").catch(() => []), el = document.querySelector("#sync");
  document.querySelector("#copias")?.remove();
  if (!el || !lista.length) return;
  el.insertAdjacentHTML("afterend", `<section class="card larga" id="copias"><h2>Cópias de segurança deste aparelho</h2><p>As últimas 8 versões substituídas. Restaurar guarda antes a versão atual.</p><ul class="copias">
    ${lista.map((c) => `<li><span><b>${new Date(c.em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</b> · ${esc(c.origem)} · ${esc(c.descricao)}</span><button data-acao="copia-volta" data-id="${c.id}">Restaurar</button></li>`).join("")}</ul></section>`);
}
/** Restaura um arquivo ou uma cópia guardada; a versão atual vai antes para a lista. */
async function restaurar(texto: string) {
  const { local } = await pedir("ler", { texto }), antes = lerLocais();
  await pedir("guardar", { local: antes, origem: "Este aparelho" });
  if (view.querySelector("iframe")) view.replaceChildren();
  if (local) gravarLocais(local);
  try { await gravar("restaurar", { texto }); } catch (e) { gravarLocais(antes); await recarregar(); throw e; }
  esquecerRascunhos();
  sinc.marcar();
  await recarregar();
}

function telaPainel(tela: Tela, aba: string) {
  const p = PAINEIS[tela]!;
  if (!R.temDados && tela !== "admin") { view.innerHTML = `<div class="wrap">${cabecalho(p.titulo, "")}${vazio()}</div>`; return; }
  const f = document.createElement("iframe");
  f.title = p.titulo;
  f.allow = "fullscreen; clipboard-write";
  f.src = p.url(aba);
  view.replaceChildren(f);
}
function rodape() { $("#pe").textContent = R.exemplo ? "Dados fictícios de exemplo" : sinc.estado() ? `GitHub: ${textoSync()}` : R.temDados ? "Dados salvos neste navegador" : "Sem dados carregados"; }

function desenhar() {
  const [t, aba = ""] = decodeURIComponent(location.hash.slice(1)).split("/");
  const tela: Tela = TELAS.includes(t as Tela) ? (t as Tela) : "inicio";
  document.querySelectorAll<HTMLAnchorElement>("#nav a").forEach((a) => {
    const on = a.hash === `#${tela}`;
    a.classList.toggle("on", on);
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  const painel = !!PAINEIS[tela];
  view.classList.toggle("cheio", painel && (R.temDados || tela === "admin"));
  if (painel) telaPainel(tela, aba); else ({ inicio: telaInicio, uploads: telaUploads, ajustes: telaAjustes } as Record<string, () => void>)[tela]!();
  desenharSync();
}
async function recarregar() { R = await pedir("resumo"); desenhar(); }

async function enviar(cartao: HTMLElement, arq: File) {
  const est = cartao.querySelector(".est")!;
  if (cartao.classList.contains("lendo")) return;
  cartao.classList.remove("falhou");
  cartao.classList.add("lendo");
  est.textContent = `Lendo ${arq.name}…`;
  try {
    const dados = await arq.arrayBuffer();
    const res = await gravar("api", { metodo: "POST", url: `/api/uploads/${cartao.dataset.kind}`, site: "", arquivo: { nome: arq.name, dados } }, [dados], (x) => x.status < 400);
    const r = res.json as { rowsInserted: number; ignoradas: number; detalhe?: string; error?: string };
    if (r.error) throw new Error(r.error);
    await recarregar();
    toast([`${plural(r.rowsInserted, "linha carregada", "linhas carregadas")} de ${arq.name}`, r.detalhe, r.ignoradas ? `${num(r.ignoradas)} ignoradas por serem anteriores à data de início` : ""].filter(Boolean).join(" · "));
  } catch (e) {
    cartao.classList.add("falhou");
    est.textContent = (e as Error).message;
    toast((e as Error).message, true);
  } finally {
    cartao.classList.remove("lendo");
  }
}

view.addEventListener("change", async (e) => {
  const i = e.target as HTMLInputElement, arq = i.type === "file" ? i.files?.[0] : undefined;
  if (!arq) return;
  if (i.id === "restaurar") {
    if (R.temDados && !confirm("Restaurar a cópia substitui os dados que estão neste navegador. A versão atual fica guardada nas cópias de segurança. Continuar?")) { i.value = ""; return; }
    try { await restaurar(await arq.text()); toast("Cópia restaurada"); } catch (err) { toast((err as Error).message, true); }
  } else await enviar(i.closest<HTMLElement>(".up")!, arq);
  i.value = "";
});
view.addEventListener("submit", async (e) => {
  e.preventDefault();
  if ((e.target as HTMLElement).id === "form-sync") {
    const s = new FormData(e.target as HTMLFormElement), t = tentativa;
    t.repo = String(s.get("repo")).trim().replace(/^https?:\/\/(www\.)?github\.com\//i, "").replace(/(\.git)?\/*$/, "");
    t.branch = String(s.get("branch")).trim(); t.token = String(s.get("token")).trim(); t.aceitaPublico = false;
    t.erro = !/^[\w.-]+\/[\w.-]+$/.test(t.repo) || /(^|\/)\.+$/.test(t.repo) ? "Escreva o repositório como usuario/repositorio." : !/^[\w][\w./-]*$/.test(t.branch) || t.branch.includes("..") ? "Nome de branch inválido." : !/^[\x21-\x7e]+$/.test(t.token) ? "Cole o token sem espaços nem acentos." : "";
    if (t.erro) desenharSync(); else await conectar();
    return;
  }
  const f = new FormData(e.target as HTMLFormElement), inicio = String(f.get("inicio") ?? ""), txt = (n: string) => String(f.get(n) ?? "").trim();
  try {
    const saiu = await gravar("config", { km_fabrica_cd: Number(f.get("km")), data_inicio_historico: inicio || null, codigo_fabrica: txt("codigo_fabrica"), codigo_cd: txt("codigo_cd"), cliente_interno: txt("cliente_interno"), prefixo_login: txt("prefixo_login"), nome_usuario: txt("nome_usuario") });
    await recarregar();
    toast(saiu ? `Ajustes salvos · ${plural(saiu, "registro removido", "registros removidos")}` : "Ajustes salvos");
  } catch (err) { toast((err as Error).message, true); }
});
view.addEventListener("click", async (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-acao]");
  if (!b) return;
  if (b.dataset.acao === "apagar" && !confirm(sinc.estado() ? "Apagar os dados deste navegador, do GitHub e dos outros aparelhos ligados a ele? Uma cópia fica guardada neste aparelho." : "Apagar tudo o que foi carregado neste navegador? Não dá para desfazer.")) return;
  b.disabled = true;
  try {
    if (b.dataset.acao === "exemplo") { if (sinc.estado()?.pendente) await sinc.sincronizar(); await pedir("exemplo", { em: agora() }); await recarregar(); }
    else if (b.dataset.acao === "apagar") {
      if (sinc.estado()) await pedir("guardar", { local: lerLocais(), origem: "Antes de apagar" }); else await pedir("apagarCopias");
      await gravar("apagar"); gravarLocais({}); esquecerRascunhos(); sinc.marcar(); await recarregar(); toast("Dados apagados");
    }
    else if (b.dataset.acao === "sinc-agora") await sinc.conferirRepo();
    else if (b.dataset.acao === "sinc-sair") { const falta = sinc.estado()?.pendente; sinc.desconectar(); await recarregar(); toast(falta ? "Desconectado. A última alteração ficou só neste aparelho." : "Desconectado. Os dados continuam neste aparelho e no GitHub."); }
    else if (b.dataset.acao === "sinc-voltar") { Object.assign(tentativa, { passo: "dados", erro: "", aceitaPublico: false }); desenharSync(); }
    else if (b.dataset.acao === "sinc-publico") { tentativa.aceitaPublico = true; await conectar(); }
    else if (b.dataset.acao === "sinc-github") await conectar({ manter: "github" });
    else if (b.dataset.acao === "sinc-aparelho") await conectar({ manter: "aparelho" });
    else if (b.dataset.acao === "copia-volta") { await restaurar(await pedir("copiaGuardada", { id: Number(b.dataset.id) })); toast("Cópia restaurada"); }
    else if (b.dataset.acao === "copia") {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([await pedir("copia", { local: lerLocais() })], { type: "application/json" }));
      a.download = `controle-geral_${agora().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
  } catch (err) { toast((err as Error).message, true); }
  b.disabled = false;
});
for (const ev of ["dragover", "dragleave", "drop"] as const) view.addEventListener(ev, (e) => {
  const c = (e.target as HTMLElement).closest<HTMLElement>(".up");
  if (!c) return;
  e.preventDefault();
  c.classList.toggle("alvo", ev === "dragover");
  const arq = ev === "drop" ? (e as DragEvent).dataTransfer?.files[0] : undefined;
  if (arq) void enviar(c, arq);
});
// soltar um arquivo fora dos cartões não pode tirar a pessoa do app
for (const ev of ["dragover", "drop"]) window.addEventListener(ev, (e) => e.preventDefault());
window.addEventListener("hashchange", () => { if (R) desenhar(); });
const tema = $<HTMLSelectElement>("#tema");
try { tema.value = localStorage.getItem("cg-theme") ?? "im"; } catch { /* sem armazenamento: fica o padrão */ }
tema.addEventListener("change", () => { try { localStorage.setItem("cg-theme", tema.value); } catch { toast("Este navegador não deixa guardar o tema.", true); } });
recarregar().then(() => sinc.iniciar()).catch((e) => { view.innerHTML = `<div class="wrap"><section class="card vazio"><h2>Não consegui abrir os dados deste navegador</h2><p>${esc(e.message)}</p></section></div>`; });
