/**
 * Chat interno 1:1 entre usuários do sistema. Sem WebSocket: o cliente faz
 * polling (ver src/components/ChatWidget.tsx). Privacidade: toda consulta é
 * restrita às mensagens em que o usuário logado é remetente ou destinatário.
 */
import { Router } from "express";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { requireAuth } from "../auth.js";
import { asyncHandler } from "../asyncHandler.js";

export const chatRouter = Router();
chatRouter.use(requireAuth);

const MAX_TEXTO = 2000;
const LIMITE_HISTORICO = 200;
const ENVIOS_POR_MINUTO = 30;

// Freio simples contra flood (em memória: basta pra uma instância só).
const envios = new Map<number, number[]>();
function dentroDoLimite(userId: number): boolean {
  const agora = Date.now();
  const recentes = (envios.get(userId) ?? []).filter((t) => agora - t < 60_000);
  if (recentes.length >= ENVIOS_POR_MINUTO) { envios.set(userId, recentes); return false; }
  recentes.push(agora);
  envios.set(userId, recentes);
  return true;
}

function idDoParametro(valor: string): number | null {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Contatos (todos os usuários ativos, menos eu) com não lidas e a última mensagem. */
chatRouter.get("/contatos", asyncHandler(async (req, res) => {
  const eu = req.user!.id;
  const [usuarios] = await pool.query<any[]>(
    "SELECT id, name, role FROM users WHERE active = 1 AND id <> ? ORDER BY name", [eu],
  );
  const [naoLidas] = await pool.query<any[]>(
    "SELECT de_id, COUNT(*) AS n FROM chat_mensagens WHERE para_id = ? AND lida_em IS NULL GROUP BY de_id", [eu],
  );
  const [ultimas] = await pool.query<any[]>(
    `SELECT m.id, m.de_id, m.para_id, m.texto, m.criada_em
     FROM chat_mensagens m
     JOIN (SELECT IF(de_id = ?, para_id, de_id) AS outro, MAX(id) AS ultimo
           FROM chat_mensagens WHERE de_id = ? OR para_id = ? GROUP BY outro) t ON t.ultimo = m.id`,
    [eu, eu, eu],
  );
  const nl = new Map(naoLidas.map((r) => [Number(r.de_id), Number(r.n)]));
  const ul = new Map(ultimas.map((r) => [Number(r.de_id) === eu ? Number(r.para_id) : Number(r.de_id), r]));
  const contatos = usuarios.map((u) => {
    const m = ul.get(u.id);
    return {
      id: u.id, name: u.name, role: u.role,
      naoLidas: nl.get(u.id) ?? 0,
      ultima: m ? { id: Number(m.id), texto: String(m.texto), minha: Number(m.de_id) === eu, criadaEm: m.criada_em } : null,
    };
  });
  // Conversas recentes primeiro; depois quem não tem conversa, por nome.
  contatos.sort((a, b) => (b.ultima?.id ?? 0) - (a.ultima?.id ?? 0) || a.name.localeCompare(b.name, "pt-BR"));
  res.json({ contatos });
}));

/** Só o total de não lidas (barato -- é o que o polling faz com o chat fechado). */
chatRouter.get("/resumo", asyncHandler(async (req, res) => {
  const [rows] = await pool.query<any[]>(
    `SELECT COUNT(*) AS n FROM chat_mensagens m JOIN users u ON u.id = m.de_id AND u.active = 1
     WHERE m.para_id = ? AND m.lida_em IS NULL`, [req.user!.id],
  );
  res.json({ naoLidas: Number(rows[0]?.n ?? 0) });
}));

/** Conversa com um usuário. `depois` = último id que o cliente já tem (polling incremental).
 * Abrir a conversa marca como lidas as mensagens recebidas dele. */
chatRouter.get("/conversa/:id", asyncHandler(async (req, res) => {
  const eu = req.user!.id;
  const outro = idDoParametro(req.params.id);
  if (!outro || outro === eu) { res.status(400).json({ error: "Contato inválido." }); return; }
  const depois = Math.max(0, Number(req.query.depois) || 0);
  const [alvo] = await pool.query<any[]>("SELECT id FROM users WHERE id = ?", [outro]);
  if (!alvo.length) { res.status(404).json({ error: "Usuário não encontrado." }); return; }

  const [rows] = await pool.query<any[]>(
    `SELECT id, de_id, texto, criada_em FROM chat_mensagens
     WHERE ((de_id = ? AND para_id = ?) OR (de_id = ? AND para_id = ?)) AND id > ?
     ORDER BY id DESC LIMIT ${LIMITE_HISTORICO}`,
    [eu, outro, outro, eu, depois],
  );
  await pool.query(
    "UPDATE chat_mensagens SET lida_em = NOW() WHERE de_id = ? AND para_id = ? AND lida_em IS NULL", [outro, eu],
  );
  const [lidas] = await pool.query<any[]>(
    "SELECT MAX(id) AS ate FROM chat_mensagens WHERE de_id = ? AND para_id = ? AND lida_em IS NOT NULL", [eu, outro],
  );
  res.json({
    mensagens: rows.reverse().map((m) => ({ id: Number(m.id), minha: Number(m.de_id) === eu, texto: String(m.texto), criadaEm: m.criada_em })),
    minhasLidasAte: Number(lidas[0]?.ate ?? 0),
  });
}));

const envioSchema = z.object({ texto: z.string().trim().min(1, "Digite uma mensagem.").max(MAX_TEXTO, `Máximo de ${MAX_TEXTO} caracteres.`) });

chatRouter.post("/conversa/:id", asyncHandler(async (req, res) => {
  const eu = req.user!.id;
  const outro = idDoParametro(req.params.id);
  if (!outro || outro === eu) { res.status(400).json({ error: "Contato inválido." }); return; }
  const parsed = envioSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Mensagem inválida." }); return; }
  const [usuarios] = await pool.query<any[]>("SELECT id, active FROM users WHERE id IN (?, ?)", [eu, outro]);
  const ativo = (id: number) => usuarios.some((u) => u.id === id && Number(u.active) === 1);
  if (!ativo(eu)) { res.status(403).json({ error: "Usuário desativado." }); return; }
  if (!ativo(outro)) { res.status(404).json({ error: "Destinatário não encontrado ou desativado." }); return; }
  if (!dentroDoLimite(eu)) { res.status(429).json({ error: "Muitas mensagens em pouco tempo. Aguarde um instante." }); return; }

  const [r] = await pool.query<any>("INSERT INTO chat_mensagens (de_id, para_id, texto) VALUES (?, ?, ?)", [eu, outro, parsed.data.texto]);
  const [novo] = await pool.query<any[]>("SELECT id, texto, criada_em FROM chat_mensagens WHERE id = ?", [r.insertId]);
  res.status(201).json({ mensagem: { id: Number(novo[0].id), minha: true, texto: String(novo[0].texto), criadaEm: novo[0].criada_em } });
}));
