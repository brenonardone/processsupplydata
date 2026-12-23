-- Links compartilháveis do HTML exportado: uma "foto" do dashboard (HTML já
-- com os dados embutidos) guardada no banco e servida em /c/<token> sem
-- login, com validade. Resolve o envio a quem não consegue abrir um .html
-- anexado (iPhone/WhatsApp). O token é aleatório e não adivinhável; o
-- conteúdo é um snapshot do momento da geração.
CREATE TABLE IF NOT EXISTS links_compartilhados (
  id INT AUTO_INCREMENT PRIMARY KEY,
  token VARCHAR(64) NOT NULL,
  pagina VARCHAR(30) NOT NULL,
  rotulo VARCHAR(200) NOT NULL,
  html LONGTEXT NOT NULL,
  criado_por VARCHAR(255) NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expira_em DATETIME NOT NULL,
  acessos INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_links_token (token),
  KEY idx_links_expira (expira_em)
);
