import { Router } from "express";
import multer from "multer";
import ExcelJS from "exceljs";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { requireAdmin, requireAuth } from "../auth.js";
import { aplicarCorte } from "../ingest/corte.js";
import { BROWSABLE_TABLE, clearKind, EXPORT_CONFIG, runIngestion, runManualIngestion, UPLOAD_KINDS, type UploadKind } from "../ingest/registry.js";
import { asyncHandler } from "../asyncHandler.js";
import { sincronizarFotoArmazenagem } from "../kpis/resumo.js";

export const uploadsRouter = Router();
uploadsRouter.use(requireAuth, requireAdmin);

const upload = multer({
  storage: multer.memoryStorage(),
  // nome do arquivo em UTF-8 (navegadores mandam assim): sem isto o multer lê
  // como latin1 e "movimentações.xlsx" ficava "movimentaÃ§Ãµes.xlsx" no histórico
  defParamCharset: "utf8",
  limits: { fileSize: 60 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /\.(xlsx|xlsm|csv|json)$/i.test(file.originalname);
    if (ok) cb(null, true);
    else {
      // extensão inválida é erro do cliente, não do servidor -- sem o
      // `.status`, o handler global de erro (server/index.ts) responde 500
      // por padrão, o que faz o front-end mostrar uma mensagem genérica de
      // "erro interno" em vez do texto explicando os formatos aceitos.
      const err: any = new Error("Envie um arquivo .xlsx, .xlsm, .csv ou .json.");
      err.status = 400;
      cb(err);
    }
  },
});

const VALID_KINDS = new Set(UPLOAD_KINDS.map((k) => k.kind));

uploadsRouter.get("/kinds", (_req, res) => {
  res.json({ kinds: UPLOAD_KINDS });
});

/** Tipos com exportação disponível (ver EXPORT_CONFIG) -- `hasDate` diz se
 * o front-end deve mostrar os campos "de/até" (kinds sem coluna de data,
 * como Armazenagem — Capacidade, são sempre uma foto do estado atual, sem
 * filtro de período). */
uploadsRouter.get("/export-kinds", (_req, res) => {
  const kinds = UPLOAD_KINDS
    .filter((k) => EXPORT_CONFIG[k.kind])
    .map((k) => ({ kind: k.kind, label: k.label, hasDate: Boolean(EXPORT_CONFIG[k.kind]!.dateColumn) }));
  res.json({ kinds });
});

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Exporta os dados já tratados de um tipo em .xlsx, com filtro opcional de
 * período (só se o tipo tiver uma coluna de data configurada). Mesma fonte
 * de verdade que a tela vê -- o que sai aqui é exatamente o que está
 * gravado no banco depois da limpeza/tratamento da ingestão. */
uploadsRouter.get("/:kind/export", asyncHandler(async (req, res) => {
  const kind = req.params.kind as UploadKind;
  const cfg = EXPORT_CONFIG[kind];
  if (!cfg) {
    res.status(400).json({ error: "Este tipo não tem exportação disponível." });
    return;
  }

  const fromParsed = dateStr.safeParse(req.query.from);
  const toParsed = dateStr.safeParse(req.query.to);
  const from = cfg.dateColumn && fromParsed.success ? fromParsed.data : undefined;
  const to = cfg.dateColumn && toParsed.success ? toParsed.data : undefined;

  const where: string[] = [];
  const params: string[] = [];
  if (from) { where.push(`${cfg.dateColumn} >= ?`); params.push(from); }
  if (to) { where.push(`${cfg.dateColumn} <= ?`); params.push(to); }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const colsSql = cfg.columns.map((c) => c.key).join(", ");
  const [rows] = await pool.query<any[]>(
    `SELECT ${colsSql} FROM ${cfg.table} ${whereSql} ORDER BY id`,
    params
  );

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(cfg.table.slice(0, 31));
  ws.columns = cfg.columns.map((c) => ({
    header: c.label,
    key: c.key,
    width: Math.max(12, Math.min(32, c.label.length + 4)),
    style: c.date ? { numFmt: "dd/mm/yyyy" } : undefined,
  }));
  for (const r of rows) ws.addRow(r);
  ws.getRow(1).font = { bold: true };

  const periodo = from || to ? `_${from ?? "inicio"}_a_${to ?? "fim"}` : "";
  const filename = `${kind}${periodo}.xlsx`;
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  await wb.xlsx.write(res);
  res.end();
}));

/** Apaga os dados já gravados de um tipo (usado pelo botão "Limpar dados"
 * do preenchimento manual, para desfazer um envio errado). `?channel=B2B`
 * ou `?channel=B2C` restringe a limpeza a um canal só, quando aplicável. */
uploadsRouter.delete("/:kind", asyncHandler(async (req, res) => {
  const kind = req.params.kind as UploadKind;
  if (!VALID_KINDS.has(kind)) {
    res.status(400).json({ error: "Tipo de upload inválido." });
    return;
  }
  const channel = req.query.channel === "B2B" || req.query.channel === "B2C" ? req.query.channel : undefined;
  const conn = await pool.getConnection();
  try {
    await clearKind(kind, conn, channel);
    res.json({ ok: true });
  } finally {
    conn.release();
  }
}));

const HAS_CANAL = new Set<UploadKind>(["expedicao_pedidos", "expedicao_itens"]);

/** Lista as linhas já gravadas de um tipo, pra escolher o que apagar
 * seletivamente em vez de limpar a tabela inteira. Limitado às últimas 500
 * (mais recentes primeiro) -- suficiente pra corrigir um envio manual, não
 * serve como visão completa de tabelas grandes. */
uploadsRouter.get("/:kind/rows", asyncHandler(async (req, res) => {
  const kind = req.params.kind as UploadKind;
  const table = BROWSABLE_TABLE[kind];
  if (!table) {
    res.status(400).json({ error: "Este tipo não tem visualização de linhas." });
    return;
  }
  const channel = req.query.channel === "B2B" || req.query.channel === "B2C" ? req.query.channel : undefined;
  const where = HAS_CANAL.has(kind) && channel ? "WHERE canal = ?" : "";
  const params = HAS_CANAL.has(kind) && channel ? [channel] : [];
  const [[{ total }]] = await pool.query<any[]>(`SELECT COUNT(*) AS total FROM ${table} ${where}`, params);
  const [rows] = await pool.query(`SELECT * FROM ${table} ${where} ORDER BY id DESC LIMIT 500`, params);
  res.json({ rows, total: Number(total) });
}));

/** Apaga linhas específicas pelo id, escolhidas na lista acima. */
uploadsRouter.delete("/:kind/rows", asyncHandler(async (req, res) => {
  const kind = req.params.kind as UploadKind;
  const table = BROWSABLE_TABLE[kind];
  if (!table) {
    res.status(400).json({ error: "Este tipo não tem visualização de linhas." });
    return;
  }
  const parsed = z.object({ ids: z.array(z.number().int().positive()).min(1) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Selecione ao menos uma linha." });
    return;
  }
  await pool.query(`DELETE FROM ${table} WHERE id IN (?)`, [parsed.data.ids]);
  res.json({ ok: true });
}));

uploadsRouter.get("/", asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT u.id, u.kind, u.original_filename, u.rows_inserted, u.status, u.error_message,
            u.uploaded_at, users.name as uploaded_by_name
     FROM uploads u LEFT JOIN users ON users.id = u.uploaded_by
     ORDER BY u.uploaded_at DESC LIMIT 100`
  );
  res.json({ uploads: rows });
}));

uploadsRouter.post("/:kind", upload.single("file"), asyncHandler(async (req, res) => {
  const kind = req.params.kind as UploadKind;
  if (!VALID_KINDS.has(kind)) {
    res.status(400).json({ error: "Tipo de upload inválido." });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: "Nenhum arquivo enviado." });
    return;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const resultado = await runIngestion(kind, conn, req.file.buffer, req.file.originalname);
    const rowsInserted = typeof resultado === "number" ? resultado : resultado.linhas;
    const detalhe = typeof resultado === "number" ? undefined : resultado.detalhe;
    // Envio que não leu nenhuma linha quase sempre é erro de leitura (aba com
    // outro nome, arquivo de outro tipo, formato que o leitor não reconhece):
    // antes terminava "com sucesso" e a carga anterior ficava no banco sem
    // ninguém perceber. Recusa com mensagem clara; a transação desfaz tudo.
    if (rowsInserted === 0) {
      const rotulo = UPLOAD_KINDS.find((k) => k.kind === kind)?.label ?? kind;
      throw new Error(`nenhuma linha foi lida de "${req.file.originalname}" para "${rotulo}". Confira se o arquivo e as abas são deste tipo. Os dados anteriores foram mantidos.`);
    }
    // Data de corte do histórico (Configurações): o que veio datado antes
    // dela é descartado -- o envio de um período antigo não traz de volta o
    // que foi deixado de fora.
    const ignoradas = Object.values(await aplicarCorte(conn, kind)).reduce((a, b) => a + b, 0);
    await conn.query(
      "INSERT INTO uploads (kind, original_filename, uploaded_by, rows_inserted, status) VALUES (?, ?, ?, ?, 'ok')",
      [kind, req.file.originalname, req.user!.id, rowsInserted]
    );
    await conn.commit();
    // Foto da armazenagem para o Resumo Mensal (estoque é substituído a cada envio).
    if (kind === "armazenagem_estoque" || kind === "armazenagem_capacidade") {
      await sincronizarFotoArmazenagem().catch((e) => console.error("[resumo] foto da armazenagem:", e));
    }
    res.json({ ok: true, rowsInserted, ignoradas, detalhe });
  } catch (err: any) {
    await conn.rollback();
    await pool.query(
      "INSERT INTO uploads (kind, original_filename, uploaded_by, rows_inserted, status, error_message) VALUES (?, ?, ?, 0, 'error', ?)",
      [kind, req.file.originalname, req.user!.id, String(err?.message ?? err).slice(0, 2000)]
    );
    res.status(422).json({ error: `Falha ao processar a planilha: ${err?.message ?? err}` });
  } finally {
    conn.release();
  }
}));

const manualSchema = z.object({
  rows: z.array(z.record(z.unknown())).min(1, "Nenhuma linha para enviar."),
});

uploadsRouter.post("/manual/:kind", asyncHandler(async (req, res) => {
  const kind = req.params.kind as UploadKind;
  if (!VALID_KINDS.has(kind)) {
    res.status(400).json({ error: "Tipo de upload inválido." });
    return;
  }
  const parsed = manualSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos." });
    return;
  }

  const label = "Preenchimento manual";
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const rowsInserted = await runManualIngestion(kind, conn, parsed.data.rows);
    await aplicarCorte(conn, kind);
    await conn.query(
      "INSERT INTO uploads (kind, original_filename, uploaded_by, rows_inserted, status) VALUES (?, ?, ?, ?, 'ok')",
      [kind, label, req.user!.id, rowsInserted]
    );
    await conn.commit();
    res.json({ ok: true, rowsInserted });
  } catch (err: any) {
    await conn.rollback();
    await pool.query(
      "INSERT INTO uploads (kind, original_filename, uploaded_by, rows_inserted, status, error_message) VALUES (?, ?, ?, 0, 'error', ?)",
      [kind, label, req.user!.id, String(err?.message ?? err).slice(0, 2000)]
    );
    res.status(422).json({ error: `Falha ao processar os dados: ${err?.message ?? err}` });
  } finally {
    conn.release();
  }
}));
