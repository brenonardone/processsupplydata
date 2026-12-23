-- Relatório de Condições Ambientais do Galpão: leituras periódicas de
-- temperatura/umidade em dois pontos do CD (Estoque PA e Estoque MP/ME).
-- Log por data (mesma vibe da Movimentação/Inventário Cíclico): cada envio
-- soma ao histórico, sem apagar leituras de outros períodos.
CREATE TABLE IF NOT EXISTS condicoes_ambientais (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  zona VARCHAR(10) NOT NULL,
  data DATE NOT NULL,
  horario VARCHAR(5) NULL,
  temperatura DECIMAL(5,2) NULL,
  umidade DECIMAL(6,4) NULL,
  rua VARCHAR(10) NULL,
  local VARCHAR(20) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_condicoes_ambientais_data (data),
  INDEX idx_condicoes_ambientais_zona (zona)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
