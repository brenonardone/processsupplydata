/**
 * Copia assets não-.ts de server/ para dist-server/ no build (migrations e
 * as páginas HTML originais). O `tsc` só emite .ts -> .js; esses arquivos
 * precisam ser copiados à mão para que o código compilado os encontre via
 * __dirname. Cross-platform, sem dependências.
 */
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function copyDir(name, relPath) {
  const src = join(root, "server", relPath);
  const dest = join(root, "dist-server", relPath);
  if (!existsSync(src)) {
    console.error(`[copy-migrations] origem não encontrada: ${src}`);
    process.exit(1);
  }
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
  console.log(`[copy-migrations] ${name} copiado(s) para ${dest}`);
}

copyDir("migrations", join("db", "migrations"));
copyDir("views (dashboard HTML)", "views");
