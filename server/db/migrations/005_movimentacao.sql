CREATE TABLE IF NOT EXISTS movimentos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  data_criacao DATETIME NULL,
  data_valor DATE NULL,
  produto VARCHAR(255) NULL,
  codigo_produto VARCHAR(60) NULL,
  quantidade DECIMAL(18,4) NULL,
  locacao VARCHAR(120) NULL,
  usuario VARCHAR(150) NULL,
  tipo_movimentacao VARCHAR(30) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_mov_data_valor (data_valor),
  INDEX idx_mov_usuario (usuario),
  INDEX idx_mov_codigo (codigo_produto),
  INDEX idx_mov_tipo (tipo_movimentacao)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
