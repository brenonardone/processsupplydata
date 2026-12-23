import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: "admin" | "viewer";
}

const COOKIE_NAME = "session";
const JWT_SECRET = process.env.JWT_SECRET ?? "troque-este-valor-em-producao";
const TOKEN_TTL = "12h";

export function signSession(user: AuthUser): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn: TOKEN_TTL });
}

/** Se o site ainda for servido em http:// (sem HTTPS configurado no
 * domínio/proxy), um cookie "Secure" é recebido no login mas o navegador o
 * descarta silenciosamente -- toda requisição seguinte (dashboard, upload)
 * volta 401 "Não autenticado", mesmo com login bem-sucedido. Por padrão
 * seguimos NODE_ENV, mas COOKIE_SECURE permite destravar manualmente
 * enquanto o HTTPS não estiver pronto (defina COOKIE_SECURE=false). */
function cookieSecure(): boolean {
  const override = process.env.COOKIE_SECURE;
  if (override !== undefined) return override === "true";
  return process.env.NODE_ENV === "production";
}

export function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: cookieSecure(),
    maxAge: 12 * 60 * 60 * 1000,
    path: "/",
  };
}

export { COOKIE_NAME };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) {
    res.status(401).json({ error: "Não autenticado." });
    return;
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthUser;
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: "Sessão inválida ou expirada." });
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.user?.role !== "admin") {
    res.status(403).json({ error: "Acesso restrito a administradores." });
    return;
  }
  next();
}
