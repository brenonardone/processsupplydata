/**
 * Erro de CONEXÃO com o banco (usuário do banco bloqueado, senha do .env
 * recusada, servidor fora do ar...) vira uma mensagem em português na tela,
 * em vez do texto cru do MariaDB/MySQL -- antes o login mostrava "Access
 * denied, this account is locked" e parecia que a conta da PESSOA estava
 * bloqueada, quando era o usuário do banco (DB_USER do .env) que o
 * servidor MariaDB tinha travado. O erro original continua no log.
 * Devolve null quando não é erro de conexão (aí segue a mensagem normal).
 */
const SEM_RESPOSTA = new Set(["ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND", "EHOSTUNREACH", "ECONNRESET", "PROTOCOL_CONNECTION_LOST"]);

export function erroDeBanco(err: any): { status: number; mensagem: string; dica: string } | null {
  const errno = Number(err?.errno), code = String(err?.code ?? "");
  const base = "O sistema está sem acesso ao banco de dados";
  if (code === "ENOSPC" || errno === 1114 || errno === 1021 || errno === 28) {
    return {
      status: 507,
      mensagem: "O servidor está sem espaço em disco para processar o arquivo (não é problema da planilha). Avise o responsável pela hospedagem para liberar espaço e tente de novo.",
      dica: `${code || errno}: disco/cota cheio no servidor (tmp do xlsx ou MySQL) -- liberar espaço na hospedagem`,
    };
  }
  if (errno === 4151) {
    return {
      status: 503,
      mensagem: `${base}: o usuário do banco usado pelo sistema está bloqueado no servidor do banco (não é a sua conta). Avise o responsável pela hospedagem/banco.`,
      dica: "MariaDB 4151 (ACCOUNT LOCK) no usuário DB_USER do .env -- desbloquear com: ALTER USER '<DB_USER>'@'<host>' ACCOUNT UNLOCK; (ou \"desbloquear\" no painel/phpMyAdmin)",
    };
  }
  if (errno === 4150) {
    return {
      status: 503,
      mensagem: `${base}: o servidor do banco bloqueou o usuário do sistema por excesso de senhas erradas (não é a sua conta). Avise o responsável pela hospedagem/banco.`,
      dica: "MariaDB 4150 (max_password_errors) -- conferir DB_PASSWORD no .env e rodar FLUSH PRIVILEGES no servidor do banco",
    };
  }
  if (errno === 1045 || code === "ER_ACCESS_DENIED_ERROR" || errno === 1044 || errno === 1049) {
    return {
      status: 503,
      mensagem: `${base}: o servidor do banco recusou o usuário/senha configurados no sistema (não é a sua conta). Avise o responsável.`,
      dica: `MySQL ${errno || code}: conferir DB_USER / DB_PASSWORD / DB_NAME no .env do servidor`,
    };
  }
  if (SEM_RESPOSTA.has(code)) {
    return {
      status: 503,
      mensagem: `${base}: o servidor do banco não respondeu. Tente de novo em alguns minutos; se continuar, avise o responsável.`,
      dica: `${code}: conferir se o MariaDB/MySQL está no ar e DB_HOST / DB_PORT no .env`,
    };
  }
  return null;
}
