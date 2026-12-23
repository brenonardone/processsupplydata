-- Resumo por carreta/NF vindo da aba "CONTROLE DE TRANSF - ENVIO" de
-- recebimento.xlsm (1 linha por NF, com valor total em R$ e qtd de
-- paletes) -- complementa a tabela `carretas`, que vem do log item-a-item
-- (aba "CONTROLE DE TRANSF. EG X GLP") e não tem valor em R$.
CREATE TABLE IF NOT EXISTS recebimento_resumo (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  nf VARCHAR(60) NOT NULL,
  data DATE NULL,
  origem VARCHAR(60) NULL,
  destino VARCHAR(60) NULL,
  veiculo VARCHAR(60) NULL,
  solicitante_carro_extra VARCHAR(60) NULL,
  turno VARCHAR(30) NULL,
  placa VARCHAR(30) NULL,
  motorista VARCHAR(150) NULL,
  valor_nf DECIMAL(18,2) NULL,
  qtd_paletes INT NULL,
  lacre VARCHAR(60) NULL,
  responsavel VARCHAR(150) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_recebimento_resumo_data (data),
  INDEX idx_recebimento_resumo_nf (nf)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
