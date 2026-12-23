-- Caixas (volumes) recebidas na aba Recebimento: caixas = unidades
-- recebidas ÷ unidades por caixa do produto. O fator (Qtd.Embalag.) vem das
-- bases de separação (PROD B2B / PROD B2C), que já eram ingeridas mas sem
-- essa coluna. E o log item-a-item do Recebimento era agregado por NF na
-- ingestão (tabela `carretas`), perdendo o produto de cada linha -- sem
-- isso não dá pra converter unidade em caixa. `recebimento_itens` guarda
-- NF × código × unidades recebidas, e cruza com `carretas` pela NF pra
-- herdar dia/turno/transportadora exatamente iguais aos dos outros cards.
ALTER TABLE itens_separacao
  ADD COLUMN qtd_embalag DECIMAL(18,4) NULL AFTER aging_horas;

CREATE TABLE IF NOT EXISTS recebimento_itens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  upload_id INT NULL,
  nf VARCHAR(60) NOT NULL,
  codigo VARCHAR(60) NOT NULL,
  qtd_receb DECIMAL(18,4) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_receb_itens_nf (nf),
  INDEX idx_receb_itens_codigo (codigo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
