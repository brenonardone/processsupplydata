/* Testa a sincronização no navegador com a API do GitHub simulada.
   Uso: npm run build && npx vite preview --port 4179 &  depois  node testes/sincronia.cjs [endereço]
   Precisa do Playwright instalado. Nenhuma chamada sai para o GitHub de verdade. */
const { chromium } = require("playwright");
const { createHash, randomBytes } = require("crypto");
const URL_APP = process.argv[2] || "http://127.0.0.1:4179/", TOKEN = "github_pat_TESTE" + randomBytes(6).toString("hex"), REPO = "pessoa/dados-app";
let falhas = 0;
const ok = (nome, v) => { if (!v) falhas++; console.log(`${v ? "ok   " : "FALHA"} ${nome}`); };
const b64 = (s) => Buffer.from(s, "utf8").toString("base64"), sha = (s) => createHash("sha1").update(s + Math.random()).digest("hex");

function github() {
  const g = { privado: true, padrao: "main", branches: { main: null }, puts: 0, enviados: [], falha: null, antesDoPut: null, grande: false, atraso: 0 };
  g.gravar = (texto, br = "dados") => { g.branches[br] = { texto, sha: sha(texto) }; };
  g.json = () => JSON.parse(g.branches.dados.texto);
  g.rota = async (route) => {
    const q = route.request(), u = new URL(q.url()), m = q.method(), H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "x-ratelimit-remaining" };
    const r = (status, corpo, h = {}) => route.fulfill({ status, headers: { ...H, ...h }, contentType: "application/json", body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) });
    if (m === "OPTIONS") return r(204, "");
    g.enviados.push(u.href + (q.postData() || ""));
    if (g.falha === "rede") return route.abort("internetdisconnected");
    if (q.headers().authorization !== `Bearer ${TOKEN}`) return r(401, {});
    if (g.falha === "limite") return r(403, {}, { "x-ratelimit-remaining": "0" });
    if (g.falha === "escrita" && m !== "GET") return r(403, {}, { "x-ratelimit-remaining": "50" });
    const c = u.pathname.replace(`/repos/${REPO}`, "");
    if (c === u.pathname) return r(404, {});
    if (c === "") return r(200, { private: g.privado, default_branch: g.padrao });
    if (c.startsWith("/git/ref/heads/")) return c.slice(15) in g.branches ? r(200, { object: { sha: "abc" } }) : r(404, {});
    if (c === "/git/refs") { g.branches[JSON.parse(q.postData()).ref.slice(11)] = null; return r(201, {}); }
    if (c === "/contents/dados.json") {
      if (m === "GET") {
        const a = g.branches[u.searchParams.get("ref")];
        if (!a) return r(404, {});
        if (q.headers().accept.includes("raw")) return r(200, a.texto);
        return r(200, g.grande ? { sha: a.sha, content: "", encoding: "none" } : { sha: a.sha, encoding: "base64", content: b64(a.texto).replace(/(.{60})/g, "$1\n") });
      }
      const p = JSON.parse(q.postData());
      if (g.antesDoPut) { const f = g.antesDoPut; g.antesDoPut = null; f(); }
      if (g.atraso) await new Promise((x) => setTimeout(x, g.atraso));
      const a = g.branches[p.branch];
      if (a ? a.sha !== p.sha : p.sha) return r(p.sha ? 409 : 422, {});
      g.puts++; g.gravar(Buffer.from(p.content, "base64").toString("utf8"), p.branch);
      return r(200, { content: { sha: g.branches[p.branch].sha } });
    }
    return r(500, {});
  };
  return g;
}

let navegador;
async function aparelho(g) {
  const cx = await navegador.newContext(), p = await cx.newPage();
  p.erros = [];
  p.on("pageerror", (e) => p.erros.push(e.message));
  p.on("dialog", (d) => d.accept());
  await cx.route("https://api.github.com/**", g.rota);
  await cx.route(/fonts\.g/, (r) => r.abort());
  await p.goto(URL_APP + "#ajustes");
  await p.waitForSelector("#sync h2");
  return p;
}
const irPara = async (p, t) => { await p.evaluate((x) => { location.hash = x; }, t); await p.waitForTimeout(150); };
const planilha = (n, nome) => ({ name: nome, mimeType: "text/csv", buffer: Buffer.from("ZONA;DATA;HORÁRIO;TEMPERATURA;UMIDADE;LOCAL\n" + Array.from({ length: n }, (_, i) => `PA;2026-11-0${1 + (i % 9)};08:00;2${i % 5};50;Câmara fria ação`).join("\n")) });
async function enviar(p, n = 3, nome = "medição.csv") {
  await irPara(p, "uploads");
  await p.setInputFiles('.up[data-kind="condicoes_ambientais"] input', planilha(n, nome));
  await p.waitForFunction((x) => document.querySelector("#toast").textContent.includes(x), nome, { timeout: 8000 });
}
async function preencher(p, { token = TOKEN, branch = "dados", repo = REPO } = {}) {
  await irPara(p, "ajustes");
  await p.fill("[name=repo]", repo); await p.fill("[name=branch]", branch); await p.fill("[name=token]", token);
  await p.click("#form-sync button");
}
const conectado = (p) => p.waitForSelector("[data-acao=sinc-agora]:not([disabled])", { timeout: 8000 });
const texto = (p, re) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector("#sync").innerText), re, { timeout: 9000 }).then(() => true, () => false);
const espera = async (f, ms = 9000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
const cargas = (p) => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open("controle-geral"); r.onsuccess = () => { const q = r.result.transaction("tabelas").objectStore("tabelas").get("uploads"); q.onsuccess = () => { r.result.close(); ok((q.result || []).map((u) => u.arquivo).join()); }; }; }));
const versao = (g) => g.json().tabelas.uploads.map((u) => u.arquivo).join();
/** Outra pessoa grava no GitHub uma versão com mais um envio. */
function outro(g, nome, em = new Date().toISOString()) { const j = g.json(); j.tabelas.uploads.push({ ...j.tabelas.uploads[0], arquivo: nome }); j.atualizadoEm = em; g.gravar(JSON.stringify(j)); }
const voltar = (p) => p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
async function semToken(nome, p, g) {
  const tudo = await p.evaluate(async () => {
    const o = { ...localStorage }; delete o["cg-sincronia-token"];
    for (const { name } of await indexedDB.databases()) await new Promise((ok) => { const r = indexedDB.open(name); r.onsuccess = () => { const db = r.result, lojas = [...db.objectStoreNames]; let n = lojas.length; for (const l of lojas) db.transaction(l).objectStore(l).getAll().onsuccess = async (e) => { for (const x of e.target.result) o[l + Math.random()] = x.dados instanceof Uint8Array ? await new Response(new Blob([x.dados]).stream().pipeThrough(new DecompressionStream("gzip"))).text() : JSON.stringify(x); if (!--n) { db.close(); ok(); } }; }; });
    return JSON.stringify(o);
  });
  const [baixado] = await Promise.all([p.waitForEvent("download"), p.click("[data-acao=copia]")]);
  const copia = require("fs").readFileSync(await baixado.path(), "utf8");
  ok(`${nome}: token fora dos dados salvos, do backup e do que foi enviado`, copia.includes("tabelas") && ![tudo, copia, g.enviados.join()].some((t) => t.includes(TOKEN)));
}

const CASOS = {
  async "vazio, envio automático, limpar e recuperar"() {
    const g = github(), p = await aparelho(g);
    await enviar(p); await preencher(p); await conectado(p);
    ok("GitHub vazio: cria a branch e envia", g.puts === 1 && versao(g) === "medição.csv" && g.branches.main === null);
    ok("formato do backup, com atualizadoEm e acentos", g.json().tipo === "controle-geral" && !isNaN(Date.parse(g.json().atualizadoEm)) && g.branches.dados.texto.includes("Câmara fria ação"));
    ok("status em dia", await texto(p, "em dia, última sincronização às \\d\\d:\\d\\d"));
    await enviar(p, 4, "segunda.csv"); await enviar(p, 5, "terceira.csv"); await irPara(p, "ajustes");
    ok("status aguardando envio", await texto(p, "aguardando envio"));
    ok("envio automático, várias alterações num commit só", await espera(() => versao(g).includes("terceira")) && g.puts === 2);
    await p.evaluate(() => localStorage.setItem("cg-marketing-app", '{"v":1}')); // gravado pela própria janela: conta na próxima alteração
    await p.evaluate(() => { const f = document.createElement("iframe"); f.src = "about:blank"; document.body.append(f); f.contentWindow.localStorage.setItem("cg-projeto", '{"n":7,"cap":9}'); });
    ok("lançamentos das páginas também sobem", await espera(() => g.json().local["cg-projeto"] === '{"n":7,"cap":9}' && g.json().local["cg-marketing-app"]));
    await semToken("em uso", p, g);
    await p.evaluate(async () => { localStorage.clear(); for (const d of await indexedDB.databases()) await new Promise((r) => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = r; }); });
    await p.reload(); await p.waitForSelector("#form-sync");
    ok("navegador limpo", (await cargas(p)) === "");
    await preencher(p); await conectado(p);
    ok("recupera tudo sem perguntar", (await cargas(p)) === "medição.csv,segunda.csv,terceira.csv" && await p.evaluate(() => localStorage.getItem("cg-projeto") === '{"n":7,"cap":9}'));
    return p;
  },
  async "outro aparelho, escolha e cópias"() {
    const g = github(), a = await aparelho(g), b = await aparelho(g);
    await enviar(a, 3, "de-a.csv"); await preencher(a); await conectado(a);
    await enviar(b, 3, "de-b.csv"); await preencher(b);
    ok("dois lados com dados: pergunta na página", await texto(b, "Qual versão manter") && g.puts === 1);
    await b.click("[data-acao=sinc-github]"); await conectado(b);
    ok("usar os do GitHub", (await cargas(b)) === "de-a.csv" && g.puts === 1);
    ok("a versão do aparelho ficou na lista", await espera(() => b.locator("#copias li").count().then((n) => n === 1)));
    await b.click("[data-acao=copia-volta]");
    ok("restaurar a cópia e enviar", await espera(() => versao(g) === "de-b.csv"));
    await voltar(a);
    ok("mudança de outro aparelho aplicada ao voltar", await espera(async () => (await cargas(a)) === "de-b.csv"));
    await a.click("[data-acao=sinc-sair]"); await enviar(a, 3, "novo-a.csv"); await preencher(a);
    await a.click("[data-acao=sinc-aparelho]"); await conectado(a);
    ok("enviar os deste aparelho", versao(g) === "de-b.csv,novo-a.csv");
    g.grande = true; outro(g, "grande.csv"); await a.click("[data-acao=sinc-agora]");
    ok("arquivo acima de 1 MB lido em modo raw", await espera(async () => (await cargas(a)).includes("grande.csv")));
    await semToken("com cópias", a, g);
    return b;
  },
  async "rede, conflitos e envio em andamento"() {
    const g = github(), p = await aparelho(g);
    await enviar(p, 3, "um.csv"); await preencher(p); await conectado(p);
    g.falha = "rede"; await enviar(p, 3, "sem-rede.csv");
    await p.waitForSelector("#faixa:not([hidden])", { timeout: 9000 });
    ok("sem rede: faixa na tela e alteração mantida", (await p.innerText("#faixa")).includes("Sem conexão") && (await cargas(p)).includes("sem-rede"));
    await p.reload(); g.falha = null; await p.waitForTimeout(300); await p.evaluate(() => window.dispatchEvent(new Event("online")));
    ok("reenvio quando a internet volta", await espera(() => versao(g).includes("sem-rede")));
    // conflito: o remoto é mais antigo que a alteração daqui
    await p.waitForTimeout(1500); // deixa terminar a busca da reconexão
    outro(g, "remoto-antigo.csv", "2026-01-01T00:00:00.000Z"); await enviar(p, 3, "local-novo.csv");
    ok("conflito: a daqui é mais nova e vence", await espera(() => versao(g).includes("local-novo")) && !versao(g).includes("remoto-antigo"));
    await enviar(p, 3, "local-velho.csv"); outro(g, "remoto-novo.csv", new Date(Date.now() + 60000).toISOString());
    ok("conflito: a do GitHub é mais nova e vence", await espera(async () => (await cargas(p)).includes("remoto-novo")) && !(await cargas(p)).includes("local-velho"));
    await irPara(p, "ajustes"); await espera(() => p.locator("#copias li").count().then((n) => n === 2));
    ok("as duas perdedoras ficaram guardadas", (await p.locator("#copias li").count()) === 2);
    // muda no GitHub entre a leitura e o PUT
    await enviar(p, 3, "corrida.csv"); g.antesDoPut = () => outro(g, "no-meio.csv", "2026-01-01T00:00:00.000Z");
    ok("409: busca de novo e repete", await espera(() => versao(g).includes("corrida")) && !g.antesDoPut);
    g.atraso = 1500; const n = g.puts; await enviar(p, 3, "primeiro.csv"); await espera(() => p.evaluate(() => document.querySelector("#pe").textContent.includes("sincronizando")));
    await p.waitForTimeout(500); await enviar(p, 3, "durante.csv");
    ok("alteração durante o envio vai no seguinte", await espera(() => versao(g).includes("durante"), 12000) && g.puts === n + 2);
    g.atraso = 0; await p.waitForTimeout(300);
    const antes = await cargas(p); g.gravar('{"tipo":"outra-coisa"}'); await irPara(p, "ajustes"); await p.click("[data-acao=sinc-agora]");
    ok("arquivo inválido: avisa e não toca em nada", await texto(p, "não é uma cópia") && (await cargas(p)) === antes && g.branches.dados.texto.includes("outra-coisa"));
    return p;
  },
  async "duas abas e volume grande"() {
    const g = github(), p = await aparelho(g);
    await enviar(p, 60000, "grande.csv"); await preencher(p); await conectado(p);
    ok(`base de ${(g.branches.dados.texto.length / 1e6).toFixed(1)} MB enviada`, g.json().tabelas.condicoes_ambientais.length === 60000);
    const q = await p.context().newPage(); await q.goto(URL_APP); await q.waitForSelector(".kpis, .vazio");
    await enviar(p, 3, "aba-1.csv"); await q.bringToFront(); await enviar(q, 3, "aba-2.csv");
    ok("duas abas: nenhuma apaga a gravação da outra", await espera(() => versao(g) === "grande.csv,aba-1.csv,aba-2.csv") && (await cargas(p)) === versao(g));
    await p.waitForTimeout(5000); const n = g.puts; await p.waitForTimeout(2000); ok("abas não ficam reenviando", g.puts === n && n <= 3);
    return p;
  },
  async "recusas, público e exemplo"() {
    const g = github(), p = await aparelho(g);
    await enviar(p);
    await preencher(p, { token: "errado" }); ok("401", await texto(p, "Token inválido ou expirado"));
    ok("token errado não fica salvo", await p.evaluate(() => localStorage.getItem("cg-sincronia-token") === null));
    await preencher(p, { branch: "main" }); ok("branch padrão recusada", await texto(p, "branch principal") && g.puts === 0);
    await preencher(p, { repo: "pessoa/nao-existe" }); ok("404", await texto(p, "Repositório não encontrado"));
    g.falha = "escrita"; await preencher(p); ok("403 sem escrita", await texto(p, "permissão de escrita"));
    g.falha = "limite"; await preencher(p); ok("403 por limite", await texto(p, "Limite de uso"));
    g.falha = null; g.privado = false; await preencher(p);
    ok("público: avisa antes de enviar", await texto(p, "repositório é público") && g.puts === 0);
    await p.click("[data-acao=sinc-publico]"); await conectado(p);
    ok("público: aviso continua depois de conectar", g.puts === 1 && await texto(p, "Qualquer pessoa pode abrir"));
    await p.click("[data-acao=apagar]"); ok("apagar conectado chega ao GitHub e deixa cópia", await espera(() => !g.json().tabelas.uploads?.length) && (await p.locator("#copias li").count()) === 1);
    await irPara(p, "inicio"); await p.click("[data-acao=exemplo]"); await p.waitForSelector(".kpis"); await p.waitForTimeout(4600);
    ok("dados de exemplo não sobem", !g.branches.dados.texto.includes("exemplo") && g.puts === 2);
    return p;
  },
};
(async () => {
  navegador = await chromium.launch();
  await Promise.all(Object.entries(CASOS).map(async ([nome, f]) => { try { const p = await f(); ok(`${nome}: sem erros de página ${p.erros}`, !p.erros.length); } catch (e) { ok(`${nome}: ${e.message.slice(0, 400)}`, false); } }));
  await navegador.close();
  console.log(falhas ? `${falhas} falha(s)` : "Sincronização conferida"); process.exit(falhas ? 1 : 0);
})();
