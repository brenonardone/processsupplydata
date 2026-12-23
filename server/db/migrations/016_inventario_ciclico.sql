-- Inventário Cíclico por Rua: auditoria periódica de contagem por corredor
-- (RUA), com divergência e acuracidade calculadas na própria planilha de
-- origem. É um log por data (mesma vibe da Movimentação): cada envio soma
-- ao histórico, sem apagar auditorias de outros períodos.
CREATE TABLE IF NOT EXISTS inventario_ciclico (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  data DATE NULL,
  rua VARCHAR(5) NULL,
  total INT NULL,
  limpar INT NULL,
  dar_entrada INT NULL,
  divergencia INT NULL,
  acuracidade DECIMAL(7,4) NULL,
  conferente VARCHAR(100) NULL,
  status VARCHAR(30) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_inventario_ciclico_data (data),
  INDEX idx_inventario_ciclico_rua (rua)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
