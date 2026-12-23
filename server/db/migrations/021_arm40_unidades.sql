-- Unidades avulsas guardadas em caixas numeradas no ARM40 (planilha
-- arm40_unid.xlsx, aba BASE: CÓDIGO, DESCRIÇÃO, LOTE, VALIDADE,
-- QUANTIDADE, DATA, CAIXA, OBS). Foto atual: cada envio substitui o
-- anterior. Alimenta a aba "Arm40 unidades" do Controle Geral.
CREATE TABLE IF NOT EXISTS arm40_unidades (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  caixa VARCHAR(30) NULL,
  codigo VARCHAR(60) NULL,
  descricao VARCHAR(255) NULL,
  lote VARCHAR(60) NULL,
  validade DATE NULL,
  quantidade DECIMAL(18,4) NULL,
  data_entrada DATE NULL,
  obs VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_arm40_unid_codigo (codigo),
  INDEX idx_arm40_unid_caixa (caixa)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
