-- Foto mensal da armazenagem para o Resumo Mensal e Anual. O estoque e a
-- capacidade são substituídos a cada envio (foto do momento), então sem isso
-- não haveria como mostrar a ocupação de um mês que já passou. Uma linha por
-- dia em que houve envio da planilha de armazenagem (data do envio); o resumo
-- de um mês usa a última foto daquele mês.
CREATE TABLE IF NOT EXISTS armazenagem_fotos (
  data DATE NOT NULL PRIMARY KEY,
  posicoes_total INT NOT NULL DEFAULT 0,
  posicoes_inoperantes INT NOT NULL DEFAULT 0,
  posicoes_ocupadas INT NOT NULL DEFAULT 0,
  skus INT NOT NULL DEFAULT 0,
  unidades DECIMAL(18,2) NOT NULL DEFAULT 0,
  paletes INT NOT NULL DEFAULT 0,
  lotes INT NOT NULL DEFAULT 0,
  unidades_vencendo_90d DECIMAL(18,2) NOT NULL DEFAULT 0,
  unidades_bloqueadas DECIMAL(18,2) NOT NULL DEFAULT 0,
  gerada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
