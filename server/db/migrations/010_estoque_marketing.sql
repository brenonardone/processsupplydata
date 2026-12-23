CREATE TABLE IF NOT EXISTS estoque_marketing (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  data_entrada DATE NULL,
  codigo VARCHAR(60) NULL,
  descricao VARCHAR(255) NULL,
  categoria VARCHAR(100) NULL,
  marca VARCHAR(100) NULL,
  quantidade DECIMAL(18,4) NULL,
  endereco VARCHAR(60) NULL,
  nf VARCHAR(60) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_estoque_mkt_codigo (codigo),
  INDEX idx_estoque_mkt_categoria (categoria)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
