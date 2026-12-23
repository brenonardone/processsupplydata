import "./env.js";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cookieParser from "cookie-parser";
import { authRouter } from "./routes/auth.js";
import { usersRouter } from "./routes/users.js";
import { uploadsRouter } from "./routes/uploads.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { pagesRouter } from "./routes/pages.js";
import { configRouter } from "./routes/config.js";
import { chatRouter } from "./routes/chat.js";
import { resumoRouter } from "./routes/resumo.js";
import { telemetriaRouter } from "./routes/telemetria.js";
import { inventarioRouter } from "./routes/inventario.js";
import { contagemGuiadaRouter } from "./routes/contagemGuiada.js";
import { exportRouter, publicLinkRouter } from "./routes/export.js";
import { erroDeBanco } from "./dbErros.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();

// Necessário atrás de um proxy reverso (nginx/painel de deploy): sem isso o
// Express não enxerga o X-Forwarded-Proto do proxy e nunca considera a
// requisição "segura", o que quebra o cookie de sessão marcado como Secure.
app.set("trust proxy", 1);

// Limite maior que o padrão para acomodar o preenchimento manual (colar
// milhares de linhas do Excel vira um JSON razoavelmente grande).
app.use(express.json({ limit: "20mb" }));
app.use(cookieParser());

app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);
app.use("/api/uploads", uploadsRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/export", exportRouter);
app.use("/api/config", configRouter);
app.use("/api/chat", chatRouter);
app.use("/api/resumo", resumoRouter);
app.use("/api/telemetria", telemetriaRouter);
app.use("/api/inventario", inventarioRouter);
app.use("/api/contagem-guiada", contagemGuiadaRouter);
app.use("/paginas", pagesRouter);
app.use("/c", publicLinkRouter);

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  // erro de conexão com o banco: mensagem em português (ver server/dbErros.ts)
  const banco = erroDeBanco(err);
  if (banco) {
    console.error(`[banco] ${banco.dica}`);
    res.status(banco.status).json({ error: banco.mensagem });
    return;
  }
  res.status(err?.status ?? 500).json({ error: err?.message ?? "Erro interno." });
});

if (process.env.NODE_ENV === "production") {
  const distPath = join(__dirname, "..", "dist");
  app.use(express.static(distPath));
  app.get("*", (_req, res) => res.sendFile(join(distPath, "index.html")));
}

// Usa APP_PORT (dedicado) e ignora PORT herdado do ambiente do painel de
// deploy -- em alguns hosts (ex.: painel PM2 de deploy automático) o
// processo herda um PORT já em uso por outra aplicação do painel, causando
// EADDRINUSE. Configure o proxy/nginx do domínio para apontar para o valor
// de APP_PORT (padrão 3070).
const PORT = Number(process.env.APP_PORT ?? process.env.PORT ?? 3070);
const server = app.listen(PORT, () => {
  console.log(`[server] ouvindo na porta ${PORT}`);
});

// Uploads de planilhas grandes (recebimento.xlsm pode levar mais de 1 minuto
// para ser processado) -- evita que a conexão seja encerrada antes de
// terminar o processamento.
server.requestTimeout = 5 * 60 * 1000;
server.headersTimeout = 5 * 60 * 1000 + 1000;
