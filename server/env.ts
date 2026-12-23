/**
 * Carrega o .env SOBRESCREVENDO variáveis já presentes no ambiente.
 *
 * Em hosts que rodam a aplicação como processo filho de um painel de deploy
 * automático via PM2, o processo HERDA o ambiente do painel -- incluindo
 * variáveis com os MESMOS NOMES que este projeto usa (DB_HOST, DB_PORT,
 * DB_USER, DB_PASSWORD, DB_NAME, PORT), só que apontando para o banco/porta
 * do painel, não deste projeto. O `import "dotenv/config"` padrão NÃO
 * sobrescreve uma variável já existente no processo, então sem este módulo
 * a aplicação silenciosamente conecta no banco errado (sintoma típico: login
 * sempre retorna 401 porque os usuários estão no banco certo, mas a app leu
 * o banco do painel).
 *
 * Com override:true o .env deste projeto sempre vence. Importe este módulo
 * ANTES de qualquer coisa que leia process.env (pool, index, migrate, seed).
 */
import dotenv from "dotenv";

dotenv.config({ override: true });
