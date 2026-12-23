/**
 * Monta a DEMONSTRAÇÃO OFFLINE do sistema inteiro (login, Controle Geral,
 * Ritmo Operacional, Resumo, Telemetria e Administração) numa pasta que abre
 * com dois cliques no index.html -- sem servidor, sem login de verdade e sem
 * gravar nada. Usa um servidor do sistema já rodando (com dados) para:
 *  1. gravar as respostas da API que as telas leem (dados-api.js);
 *  2. baixar o Controle Geral e o Ritmo exportados (paginas/);
 *  3. gerar as apresentações da Telemetria (telemetria/);
 *  4. juntar com o app compilado por vite.demo.config.ts (assets/).
 *
 * Uso:  npm run demo   (faz o build da demo e roda este script)
 * Variáveis: DEMO_URL (padrão http://localhost:3070), DEMO_EMAIL e
 * DEMO_SENHA (um admin do servidor), DEMO_SAIDA (padrão ./demo-saida),
 * DEMO_SEM_ABAS (ids de abas/áreas a deixar de fora, separados por vírgula,
 * ex.: "financeiro" ou as abas sem dados; padrão: nenhuma).
 * Leva dados de verdade do servidor (inclusive valores em R$ no Financeiro e
 * no Resumo): mande só para quem pode ver esses dados.
 */
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const BASE = (process.env.DEMO_URL ?? "http://localhost:3070").replace(/\/$/, "");
const EMAIL = process.env.DEMO_EMAIL, SENHA = process.env.DEMO_SENHA;
const SAIDA = resolve(process.env.DEMO_SAIDA ?? "demo-saida");
const SEM = new Set((process.env.DEMO_SEM_ABAS ?? "").split(",").map((s) => s.trim()).filter(Boolean));
const ASSETS = resolve("dist-demo/assets");

if (!EMAIL || !SENHA) { console.error("Defina DEMO_EMAIL e DEMO_SENHA (um usuário admin do servidor)."); process.exit(1); }
if (!existsSync(join(ASSETS, "demo.js"))) { console.error("Rode antes: npx vite build -c vite.demo.config.ts (ou npm run demo)."); process.exit(1); }

const login = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: EMAIL, password: SENHA }) });
if (!login.ok) { console.error(`Login falhou (${login.status}).`); process.exit(1); }
const cookie = (login.headers.getSetCookie?.() ?? [login.headers.get("set-cookie") ?? ""]).map((c) => c.split(";")[0]).join("; ");

async function baixar(caminho) {
  const r = await fetch(`${BASE}${caminho}`, { headers: { cookie } });
  if (!r.ok) throw new Error(`${caminho}: HTTP ${r.status} ${await r.text().catch(() => "")}`);
  return r;
}
const json = async (c) => (await baixar(`/api${c}`)).json();
const texto = async (c) => (await baixar(c)).text();

rmSync(SAIDA, { recursive: true, force: true });
for (const d of ["assets", "paginas", "telemetria"]) mkdirSync(join(SAIDA, d), { recursive: true });

// 1. respostas da API lidas pelas telas do app
const api = {};
const gravar = async (c) => { api[c] = await json(c); return api[c]; };
const periodos = await gravar("/resumo/periodos");
for (const a of periodos.anos ?? []) {
  await gravar(`/resumo/ano/${a.ano}`);
  for (const m of a.meses ?? []) await gravar(`/resumo/mes/${m.ano}/${m.mes}`);
}
const opcoes = await gravar("/telemetria/opcoes");
for (const c of ["/uploads", "/uploads/kinds", "/uploads/export-kinds", "/users", "/config", "/export/links", "/chat/contatos", "/chat/resumo"]) await gravar(c);
const abas = await gravar("/export/abas");
api["/export/links"] = { links: [] }; // links compartilhados de verdade não vão para a demo
writeFileSync(join(SAIDA, "dados-api.js"), `window.__DEMO_API__ = ${JSON.stringify(api)};\n`);

// 2. painéis exportados (os mesmos HTML de Administração › Exportar)
const ids = (lista) => (lista ?? []).map((a) => a.id).filter((id) => !SEM.has(id)).join(",");
writeFileSync(join(SAIDA, "paginas/controle-geral.html"), await texto(`/api/export/controle-geral.html?abas=${ids(abas.controle_geral)}`));
writeFileSync(join(SAIDA, "paginas/ritmo-operacional.html"), await texto(`/api/export/ritmo-operacional.html?abas=${ids(abas.ritmo)}`));

// 3. apresentações da Telemetria: uma por mês (Resumo e Controle Geral), a foto da Armazenagem e o Ritmo do mês corrente
const areas = (opcoes.areas ?? []).map((a) => a.id).filter((id) => !SEM.has(id)).join(",");
const ritmo = (opcoes.ritmo ?? []).map((a) => a.id).filter((id) => !SEM.has(id)).join(",");
const tele = async (arq, q) => writeFileSync(join(SAIDA, "telemetria", arq), await texto(`/api/telemetria?${new URLSearchParams(q)}`));
for (const m of opcoes.meses ?? []) {
  await tele(`resumo-${m.id}.html`, { fonte: "resumo", mes: m.id });
  await tele(`areas-${m.id}.html`, { fonte: "areas", areas, mes: m.id });
}
await tele("armazenagem.html", { fonte: "areas", areas: "armazenagem" });
await tele("ritmo.html", { fonte: "ritmo", areas: ritmo, de: `${opcoes.hoje.slice(0, 8)}01`, ate: opcoes.hoje });

// nomes das abas/áreas deixadas de fora, para o LEIA-ME
const nomes = new Map([...(abas.controle_geral ?? []), ...(abas.ritmo ?? []), ...(opcoes.areas ?? []), ...(opcoes.ritmo ?? [])]
  .map((a) => [a.id, a.label ?? a.nome ?? a.id]).reverse());
const foraNomes = [...new Set([...SEM].map((id) => nomes.get(id) ?? id))].join(", ");

// 4. o app
cpSync(ASSETS, join(SAIDA, "assets"), { recursive: true });
writeFileSync(join(SAIDA, "index.html"), `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Controle Geral GLP — demonstração</title>
    <link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Orbitron:wght@600;700;800;900&family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="assets/style.css" />
  </head>
  <body>
    <div id="root"></div>
    <script src="dados-api.js"></script>
    <script src="assets/demo.js"></script>
  </body>
</html>
`);
writeFileSync(join(SAIDA, "LEIA-ME.txt"), [
  "DEMONSTRAÇÃO — Controle Geral GLP",
  "",
  "1. Abra o arquivo index.html (Chrome ou Edge). Não precisa instalar nada nem de internet.",
  "2. Na tela de login, entre com qualquer e-mail e senha.",
  "3. Navegue pelo menu: Controle Geral, Ritmo Operacional, Resumo, Telemetria e Administração.",
  "",
  "É uma cópia de demonstração com dados do ambiente de teste: envios de planilha, cadastro de",
  "usuários, chat e exportações ficam desativados e nada é gravado.",
  `Gerada em ${new Date().toLocaleString("pt-BR")}.`,
  ...(SEM.size ? [`Fora da demonstração: ${foraNomes}.`] : []),
  "",
].join("\r\n"));
console.log(`Demonstração pronta em ${SAIDA}`);
