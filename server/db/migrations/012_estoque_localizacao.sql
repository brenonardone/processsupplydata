-- Localização física do produto no armazém, pra dar suporte ao filtro de
-- busca "onde está alocado" (ver ingest/armazenagem.ts e a rota
-- /api/dashboard/buscar-produto) -- essas colunas já vêm no relatório
-- original ("Posição de baixa" / "Depósito"), só não eram gravadas antes.
ALTER TABLE estoque
  ADD COLUMN posicao_baixa VARCHAR(60) NULL AFTER quantidade,
  ADD COLUMN deposito VARCHAR(60) NULL AFTER posicao_baixa;
