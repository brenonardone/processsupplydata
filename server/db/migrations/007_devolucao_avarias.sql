CREATE TABLE IF NOT EXISTS devolucoes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  cd_ano VARCHAR(60) NULL,
  nf_nfd VARCHAR(60) NULL,
  codigo VARCHAR(60) NULL,
  descricao VARCHAR(255) NULL,
  lote VARCHAR(60) NULL,
  cliente VARCHAR(150) NULL,
  data_conferencia DATE NULL,
  quantidade_nf DECIMAL(18,4) NULL,
  quantidade_recebida DECIMAL(18,4) NULL,
  condicao VARCHAR(60) NULL,
  destino_produto VARCHAR(120) NULL,
  motivo VARCHAR(255) NULL,
  ofensor VARCHAR(150) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_dev_data (data_conferencia),
  INDEX idx_dev_motivo (motivo(100)),
  INDEX idx_dev_ofensor (ofensor)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS avarias (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  codigo VARCHAR(60) NULL,
  descricao VARCHAR(255) NULL,
  data DATE NULL,
  validade DATE NULL,
  quantidade DECIMAL(18,4) NULL,
  obs VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_avarias_data (data),
  INDEX idx_avarias_codigo (codigo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
