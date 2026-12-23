CREATE TABLE IF NOT EXISTS capacidade (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  corredor VARCHAR(60) NULL,
  posicao VARCHAR(60) NULL,
  ocupado TINYINT(1) NOT NULL DEFAULT 0,
  inoperante TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_capacidade_corredor (corredor)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS estoque (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  codigo_produto VARCHAR(60) NULL,
  descricao VARCHAR(255) NULL,
  quantidade DECIMAL(18,4) NULL,
  data_requisicao DATE NULL,
  data_validade DATE NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_estoque_codigo (codigo_produto)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
