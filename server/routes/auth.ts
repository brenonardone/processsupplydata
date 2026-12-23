import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { COOKIE_NAME, cookieOptions, requireAuth, signSession } from "../auth.js";
import { asyncHandler } from "../asyncHandler.js";

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post("/login", asyncHandler(async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "E-mail e senha são obrigatórios." });
    return;
  }
  const { email, password } = parsed.data;

  const [rows] = await pool.query<any[]>(
    "SELECT id, name, email, password_hash, role, active FROM users WHERE email = ?",
    [email]
  );
  const row = rows[0];
  if (!row || !row.active) {
    res.status(401).json({ error: "Credenciais inválidas." });
    return;
  }

  const ok = await bcrypt.compare(password, row.password_hash);
  if (!ok) {
    res.status(401).json({ error: "Credenciais inválidas." });
    return;
  }

  const user = { id: row.id, name: row.name, email: row.email, role: row.role };
  const token = signSession(user);
  res.cookie(COOKIE_NAME, token, cookieOptions());
  res.json({ user });
}));

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: "/" });
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});
