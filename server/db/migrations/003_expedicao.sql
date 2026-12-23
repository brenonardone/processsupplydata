-- Pedidos (1 linha por pedido) -- unifica BASE B2B + BASE B2C / relatorio
-- combinado atual (expedicao_pv_atual.xlsx), ver clean_pedidos no pipeline
-- Python original (src/clean.py).
CREATE TABLE IF NOT EXISTS pedidos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  pedido VARCHAR(60) NOT NULL,
  cliente VARCHAR(60) NULL,
  cliente_nome VARCHAR(255) NULL,
  canal ENUM('B2B', 'B2C') NOT NULL,
  status_pedido VARCHAR(60) NULL,
  status_entrega VARCHAR(60) NULL,
  status_transp VARCHAR(60) NULL,
  qtd_pedido DECIMAL(18,4) NULL,
  qtd_entregue DECIMAL(18,4) NULL,
  volume DECIMAL(18,4) NULL,
  ped_emissao DATE NULL,
  dt_lib_pedido DATE NULL,
  nf_emissao DATE NULL,
  dt_romaneio DATE NULL,
  data_entrega_transp DATE NULL,
  data_status_transp DATE NULL,
  agenda_entrega VARCHAR(30) NULL,
  risco VARCHAR(60) NULL,
  uf_entrega VARCHAR(5) NULL,
  ciclo_emissao_romaneio_dias DECIMAL(10,3) NULL,
  ciclo_emissao_entrega_dias DECIMAL(10,3) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pedidos_canal (canal),
  INDEX idx_pedidos_emissao (ped_emissao),
  INDEX idx_pedidos_pedido (pedido)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Itens de separacao (grao item/OS) -- unifica PROD B2B + PROD B2C /
-- extrato combinado novo (conferentes_atual.xlsx).
CREATE TABLE IF NOT EXISTS itens_separacao (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  pedido VARCHAR(60) NULL,
  produto VARCHAR(60) NULL,
  desc_prod VARCHAR(255) NULL,
  canal ENUM('B2B', 'B2C', 'Canal não identificado') NOT NULL DEFAULT 'Canal não identificado',
  qtd_liberada DECIMAL(18,4) NULL,
  qtd_apontada DECIMAL(18,4) NULL,
  conferente VARCHAR(150) NULL,
  status INT NULL,
  data_geracao DATETIME NULL,
  dt_apontamet DATETIME NULL,
  data_liberac DATETIME NULL,
  tempo_separacao_horas DECIMAL(12,3) NULL,
  aging_horas DECIMAL(12,3) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_itens_pedido (pedido),
  INDEX idx_itens_canal (canal),
  INDEX idx_itens_conferente (conferente)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
