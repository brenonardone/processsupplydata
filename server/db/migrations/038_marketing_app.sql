-- Relatórios do sistema do Estoque de Marketing que alimentam o app "Marketing App":
-- endereços (saldo por endereço), estoque atual (saldo por produto) e entradas/saídas.
CREATE TABLE IF NOT EXISTS mkt_enderecos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  endereco VARCHAR(40) NULL,
  wms VARCHAR(40) NULL,
  codigo VARCHAR(60) NULL,
  descricao VARCHAR(255) NULL,
  quantidade DECIMAL(18,4) NULL,
  INDEX idx_mkt_end_codigo (codigo),
  INDEX idx_mkt_end_endereco (endereco)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS mkt_estoque_atual (
  id INT AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(60) NULL,
  descricao VARCHAR(255) NULL,
  categoria VARCHAR(100) NULL,
  saldo DECIMAL(18,4) NULL,
  status VARCHAR(40) NULL,
  INDEX idx_mkt_est_codigo (codigo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS mkt_movimentos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  data DATE NULL,
  tipo VARCHAR(20) NULL,
  codigo VARCHAR(60) NULL,
  descricao VARCHAR(255) NULL,
  quantidade DECIMAL(18,4) NULL,
  documento VARCHAR(60) NULL,
  endereco VARCHAR(40) NULL,
  INDEX idx_mkt_mov_data (data),
  INDEX idx_mkt_mov_codigo (codigo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
