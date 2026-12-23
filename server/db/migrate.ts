/**
 * Roda todas as migrations em server/db/migrations/*.sql, em ordem, que
 * ainda não constam na tabela _migrations. Idempotente: pode rodar a cada
 * deploy sem risco de reaplicar o que já foi aplicado.
 */
import "../env.js";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./pool.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(__dirname, "migrations");

async function ensureMigrationsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL UNIQUE,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

async function appliedMigrations(): Promise<Set<string>> {
  const [rows] = await pool.query<any[]>("SELECT name FROM _migrations");
  return new Set(rows.map((r) => r.name));
}

async function run() {
  await ensureMigrationsTable();
  const applied = await appliedMigrations();

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  let ranAny = false;
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf-8");
    const statements = sql
      .split(/;\s*(?:\n|$)/)
      .map((s) => s.trim())
      .filter(Boolean);

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      for (const stmt of statements) {
        await conn.query(stmt);
      }
      await conn.query("INSERT INTO _migrations (name) VALUES (?)", [file]);
      await conn.commit();
      console.log(`[migrate] aplicada: ${file}`);
      ranAny = true;
    } catch (err) {
      await conn.rollback();
      console.error(`[migrate] falhou em ${file}:`, err);
      throw err;
    } finally {
      conn.release();
    }
  }

  if (!ranAny) console.log("[migrate] nada novo para aplicar");
  await pool.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
