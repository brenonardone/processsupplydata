/**
 * Cria o primeiro usuário administrador se ainda não existir nenhum usuário
 * no banco. Seguro rodar mais de uma vez (não faz nada se já houver dados).
 */
import "../env.js";
import bcrypt from "bcryptjs";
import { pool } from "./pool.js";

async function run() {
  const [rows] = await pool.query<any[]>("SELECT COUNT(*) as n FROM users");
  if (rows[0].n > 0) {
    console.log("[seed] já existem usuários, nada a fazer");
    await pool.end();
    return;
  }

  const email = process.env.SEED_ADMIN_EMAIL ?? "admin@integral.com";
  const password = process.env.SEED_ADMIN_PASSWORD ?? "troque-esta-senha";
  const name = process.env.SEED_ADMIN_NAME ?? "Administrador";
  const hash = await bcrypt.hash(password, 10);

  await pool.query(
    "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')",
    [name, email, hash]
  );
  console.log(`[seed] usuário admin criado: ${email}`);
  await pool.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
