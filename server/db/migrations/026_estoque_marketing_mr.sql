-- Planilha oficial do Estoque de Marketing passou a ter 2 abas de estoque:
-- "Mk - Mkt" (antiga ESTOQ) e "MR" (vestuário/coqueteleiras, geralmente na
-- rua Y), esta com palete, caixa e observação. Guardamos de qual aba veio
-- cada linha. O MR também traz linhas recebidas e ainda sem endereço
-- (endereco NULL, aguardando alocação).
ALTER TABLE estoque_marketing
  ADD COLUMN aba VARCHAR(10) NULL,
  ADD COLUMN palete VARCHAR(30) NULL,
  ADD COLUMN caixa VARCHAR(30) NULL,
  ADD COLUMN observacao VARCHAR(255) NULL;
