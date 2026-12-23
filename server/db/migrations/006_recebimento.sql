CREATE TABLE IF NOT EXISTS carretas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  nf VARCHAR(60) NOT NULL,
  data DATE NULL,
  turno VARCHAR(30) NULL,
  placa VARCHAR(30) NULL,
  motorista VARCHAR(150) NULL,
  transportadora VARCHAR(150) NULL,
  hora_saida VARCHAR(5) NULL,
  itens_linhas INT NULL,
  qtd_total DECIMAL(18,4) NULL,
  paletes INT NULL,
  lacre VARCHAR(60) NULL,
  responsavel VARCHAR(150) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_carretas_data (data),
  INDEX idx_carretas_transportadora (transportadora)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS recebimento_produtos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  codigo VARCHAR(60) NULL,
  descricao VARCHAR(255) NULL,
  qtd_enviada DECIMAL(18,4) NULL,
  linhas_lotes INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_receb_prod_codigo (codigo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
