import { Router } from "express";
import { requireAuth } from "../auth.js";
import { pool } from "../db/pool.js";
import { buildDashboardBundle } from "../kpis/bundle.js";
import { buildCube } from "../kpis/cube.js";
import { buildRitmoBundle } from "../kpis/ritmoBundle.js";
import { buscarProduto, buscarEstoque } from "../kpis/buscarProduto.js";
import { buscarMovimentacoes } from "../kpis/buscarMovimentacao.js";
import { buscarClientes, clienteDetalhe } from "../kpis/clientes.js";
import { buscarPedidos, buscarPedidoDetalhe } from "../kpis/buscarPedido.js";
import { listarCorredores, mapaDoCorredor } from "../kpis/mapaArmazenagem.js";
import { listarEnderecosMarketing, produtosDoEnderecoMarketing } from "../kpis/mapaEstoqueMarketing.js";
import { dadosAppMarketing } from "../kpis/estoqueMarketingApp.js";
import { buildDigitalTwinExtra } from "../kpis/digitalTwin.js";
import { asyncHandler } from "../asyncHandler.js";

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

// DATA / CUBE consumidos pela página original dashboard.html (Controle Geral
// GLP) -- ver server/kpis/bundle.ts e server/kpis/cube.ts. Sempre período
// completo: a filtragem por data é feita no cliente sobre o cubo granular.
dashboardRouter.get("/bundle", asyncHandler(async (_req, res) => {
  const data = await buildDashboardBundle();
  res.json(data);
}));

dashboardRouter.get("/cube", asyncHandler(async (_req, res) => {
  const data = await buildCube();
  res.json(data);
}));

// SLIM_DATA_JSON + RUA_JSON consumidos pela página original
// ritmo_operacional_julagost.html -- ver server/kpis/ritmoBundle.ts.
dashboardRouter.get("/ritmo-bundle", asyncHandler(async (_req, res) => {
  const data = await buildRitmoBundle();
  res.json(data);
}));

// Busca de produto por código/descrição dentro do Estoque de Marketing --
// consulta direto no banco (não usa o bundle/cube, que só carregam os top-N
// pra KPI) pra sempre achar o produto certo, não importa o volume de dados.
// Exige pelo menos 2 caracteres pra não devolver a tabela inteira num LIKE '%%'.
dashboardRouter.get("/buscar-produto", asyncHandler(async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (q.length < 2) {
    res.json({ resultados: [] });
    return;
  }
  const resultados = await buscarProduto(q);
  res.json({ resultados });
}));

// Mesma busca acima, só que no estoque geral do galpão (Mapa do Galpão,
// dentro da aba Armazenagem) em vez do Estoque de Marketing.
// Busca da aba Movimentação: código, descrição, endereço ou posição de
// baixa, dentro do filtro da aba (de/ate AAAA-MM-DD, usuario, tipo).
dashboardRouter.get("/buscar-movimentacao", asyncHandler(async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (q.length < 2) {
    res.json({ produtos: [], total: 0, mostradas: 0 });
    return;
  }
  const iso = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const txt = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  res.json(await buscarMovimentacoes(q, {
    de: iso(req.query.de), ate: iso(req.query.ate), usuario: txt(req.query.usuario), tipo: txt(req.query.tipo),
  }));
}));

dashboardRouter.get("/buscar-estoque", asyncHandler(async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (q.length < 2) {
    res.json({ resultados: [] });
    return;
  }
  const resultados = await buscarEstoque(q);
  // Quando o estoque foi carregado pela última vez e quantas linhas vieram:
  // deixa claro na tela se a base está desatualizada em relação à planilha.
  const [ult] = await pool.query<any[]>(
    "SELECT uploaded_at, rows_inserted FROM uploads WHERE kind = 'armazenagem_estoque' AND status = 'ok' ORDER BY id DESC LIMIT 1"
  );
  res.json({
    resultados,
    carga: ult[0] ? { em: ult[0].uploaded_at, linhas: Number(ult[0].rows_inserted ?? 0) } : null,
  });
}));

// Busca de pedido por número, código do cliente ou nome do cliente, pra
// alimentar o autocomplete da aba Pedidos. Exige pelo menos 2 caracteres
// pra não devolver a tabela inteira num LIKE '%%'.
// Ficha do cliente (B2B): autocomplete por nome/código e detalhe 360.
dashboardRouter.get("/buscar-cliente", asyncHandler(async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (q.length < 2) {
    res.json({ resultados: [] });
    return;
  }
  res.json({ resultados: await buscarClientes(q) });
}));

dashboardRouter.get("/cliente", asyncHandler(async (req, res) => {
  const cliente = typeof req.query.cliente === "string" ? req.query.cliente.trim() : "";
  const loja = typeof req.query.loja === "string" && req.query.loja !== "" ? req.query.loja : null;
  if (!cliente) {
    res.status(400).json({ error: "Informe o código do cliente." });
    return;
  }
  const detalhe = await clienteDetalhe(cliente, loja);
  if (!detalhe) {
    res.status(404).json({ error: "Cliente não encontrado." });
    return;
  }
  res.json(detalhe);
}));

dashboardRouter.get("/buscar-pedido", asyncHandler(async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (q.length < 2) {
    res.json({ resultados: [] });
    return;
  }
  const resultados = await buscarPedidos(q);
  res.json({ resultados });
}));

// Processo completo de 1 pedido (cabeçalho de expedição/transporte + itens
// de separação) -- carregado só quando o usuário escolhe um pedido
// específico na busca acima.
dashboardRouter.get("/pedido/:pedido", asyncHandler(async (req, res) => {
  const detalhe = await buscarPedidoDetalhe(req.params.pedido);
  if (!detalhe) {
    res.status(404).json({ error: "Pedido não encontrado." });
    return;
  }
  res.json(detalhe);
}));

// Maquete do galpão (aba Armazenagem): lista de corredores com contagem de
// posições por status, e a grade vaga x nível de um corredor específico com
// os paletes armazenados em cada posição -- ver server/kpis/mapaArmazenagem.ts.
dashboardRouter.get("/mapa-armazenagem/corredores", asyncHandler(async (_req, res) => {
  const corredores = await listarCorredores();
  res.json({ corredores });
}));

dashboardRouter.get("/mapa-armazenagem/corredor/:corredor", asyncHandler(async (req, res) => {
  const posicoes = await mapaDoCorredor(req.params.corredor);
  res.json({ posicoes });
}));

// Mapa das prateleiras (aba Estoque Marketing): não existe planilha de
// layout aqui (diferente da Capacidade da Armazenagem), então só lista os
// endereços que aparecem no estoque atual -- sem "livre"/"inoperante", só
// o que está ocupado. `endereco` vem por query (não path param) porque o
// valor pode ter caracteres como "/" que quebrariam o roteamento.
// Saldo atual do Estoque de Marketing para o app "Marketing GLP" (aba Marketing App).
dashboardRouter.get("/estoque-marketing/app-dados", asyncHandler(async (_req, res) => {
  res.json(await dadosAppMarketing());
}));

dashboardRouter.get("/mapa-marketing/enderecos", asyncHandler(async (_req, res) => {
  const enderecos = await listarEnderecosMarketing();
  res.json({ enderecos });
}));

dashboardRouter.get("/mapa-marketing/produtos", asyncHandler(async (req, res) => {
  const endereco = typeof req.query.endereco === "string" ? req.query.endereco : "";
  if (!endereco) {
    res.status(400).json({ error: "Informe o endereço." });
    return;
  }
  const produtos = await produtosDoEnderecoMarketing(endereco);
  res.json({ produtos });
}));

/** Payload extra do Digital Twin 3D -- DATA e CUBE já vêm de /bundle e
 * /cube (a aba reusa os globais já carregados pelo bootstrap()). */
dashboardRouter.get("/digital-twin", asyncHandler(async (_req, res) => {
  const extra = await buildDigitalTwinExtra();
  res.json(extra);
}));
