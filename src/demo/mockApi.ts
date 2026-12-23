/* Demonstração offline (npm run demo): o app roda sem servidor, então este
 * módulo troca o fetch do navegador antes de tudo e responde as chamadas
 * /api com o que foi GRAVADO do servidor na hora de gerar a demo
 * (window.__DEMO_API__, arquivo dados-api.js -- ver scripts/gerar-demo.mjs).
 * - login: qualquer e-mail e senha entram (fica na sessão da aba);
 * - leitura (GET): a resposta gravada; o que não foi gravado vira um aviso;
 * - escrita (upload, usuários, links, chat): bloqueada com um aviso -- nada
 *   é gravado em lugar nenhum;
 * - Telemetria: o botão Abrir leva às apresentações já geradas
 *   (pasta telemetria/), uma por mês/fonte. */
type Dados = Record<string, unknown>;
type JanelaDemo = Window & {
  __DEMO_API__?: Dados;
  __demoTelemetria?: (fonte: string, q: URLSearchParams) => string;
};
const w = window as JanelaDemo;
const DADOS: Dados = w.__DEMO_API__ ?? {};
const USUARIO = { id: 1, name: "Demonstração", email: "demonstracao@glp", role: "admin" };
const CHAVE = "glp-demo-logado";
const BLOQUEADO = "Demonstração: esta ação fica desativada (nada é gravado).";

const logado = () => { try { return sessionStorage.getItem(CHAVE) === "1"; } catch { return true; } };
const marcar = (sim: boolean) => { try { if (sim) sessionStorage.setItem(CHAVE, "1"); else sessionStorage.removeItem(CHAVE); } catch { /* ignora */ } };
const json = (status: number, body: unknown) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

w.__demoTelemetria = (fonte, q) => {
  if (fonte === "ritmo") return "telemetria/ritmo.html";
  if (fonte === "areas" && q.get("areas") === "armazenagem") return "telemetria/armazenagem.html";
  return `telemetria/${fonte === "resumo" ? "resumo" : "areas"}-${q.get("mes") ?? ""}.html`;
};

const original = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const metodo = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  if (/(^|\/)telemetria\/[^?]*\.html&baixar=1/.test(url)) {
    return json(400, { error: "Na demonstração, use o botão Abrir para ver a telemetria (os arquivos ficam na pasta telemetria)." });
  }
  if (!url.startsWith("/api")) return original(input, init);
  const caminho = url.slice(4);
  const rota = caminho.split("?")[0]!;

  if (rota === "/auth/login" && metodo === "POST") { marcar(true); return json(200, { user: USUARIO }); }
  if (rota === "/auth/logout") { marcar(false); return json(204, null); }
  if (rota === "/auth/me") return logado() ? json(200, { user: USUARIO }) : json(401, { error: "Não autenticado." });
  if (metodo !== "GET") return json(403, { error: BLOQUEADO });
  if (/^\/(export\/[a-z-]+\.html|uploads\/[a-z_0-9]+\/export)$/.test(rota)) {
    return json(403, { error: "Na demonstração não há exportação: os painéis já exportados ficam na pasta paginas." });
  }
  if (caminho in DADOS) return json(200, DADOS[caminho]);
  if (rota in DADOS) return json(200, DADOS[rota]);
  if (rota.startsWith("/chat/conversa/")) return json(200, { mensagens: [], minhasLidasAte: 0 });
  if (/^\/uploads\/[a-z_0-9]+\/rows$/.test(rota)) return json(200, { rows: [], total: 0 });
  return json(404, { error: "Demonstração: este dado não foi incluído." });
};
