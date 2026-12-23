import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { requireAdmin, requireAuth } from "../auth.js";
import { asyncHandler } from "../asyncHandler.js";

export const usersRouter = Router();
usersRouter.use(requireAuth, requireAdmin);

usersRouter.get("/", asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT id, name, email, role, active, created_at FROM users ORDER BY created_at DESC"
  );
  res.json({ users: rows });
}));

const createSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["admin", "viewer"]).default("viewer"),
});

usersRouter.post("/", asyncHandler(async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos." });
    return;
  }
  const { name, email, password, role } = parsed.data;

  const [existing] = await pool.query<any[]>("SELECT id FROM users WHERE email = ?", [email]);
  if (existing.length > 0) {
    res.status(409).json({ error: "Já existe um usuário com este e-mail." });
    return;
  }

  const hash = await bcrypt.hash(password, 10);
  const [result] = await pool.query<any>(
    "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)",
    [name, email, hash, role]
  );
  res.status(201).json({ id: result.insertId });
}));

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  role: z.enum(["admin", "viewer"]).optional(),
  active: z.boolean().optional(),
  password: z.string().min(6).optional(),
});

usersRouter.put("/:id", asyncHandler(async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos." });
    return;
  }
  const id = Number(req.params.id);
  const fields: string[] = [];
  const values: any[] = [];

  const { name, role, active, password } = parsed.data;
  if (name !== undefined) { fields.push("name = ?"); values.push(name); }
  if (role !== undefined) { fields.push("role = ?"); values.push(role); }
  if (active !== undefined) { fields.push("active = ?"); values.push(active ? 1 : 0); }
  if (password !== undefined) { fields.push("password_hash = ?"); values.push(await bcrypt.hash(password, 10)); }

  if (fields.length === 0) {
    res.status(400).json({ error: "Nada para atualizar." });
    return;
  }

  values.push(id);
  await pool.query(`UPDATE users SET ${fields.join(", ")} WHERE id = ?`, values);
  res.json({ ok: true });
}));

usersRouter.delete("/:id", asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user?.id) {
    res.status(400).json({ error: "Você não pode excluir seu próprio usuário." });
    return;
  }
  await pool.query("DELETE FROM users WHERE id = ?", [id]);
  res.json({ ok: true });
}));
