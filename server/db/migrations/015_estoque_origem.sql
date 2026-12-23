-- Suporte a paletes armazenados fora da área principal (GLP): ARM40 e
-- BLOQUEADOS são relatórios de posições ocupadas separados, mas usam o
-- mesmo grid físico de corredores/vagas/níveis da Capacidade (inclusive o
-- corredor R, que é drive-in do ARM40) -- sem essa origem marcada, reenviar
-- um dos três apagaria os outros dois (a ingestão de estoque sempre
-- substituía a tabela inteira).
ALTER TABLE estoque
  ADD COLUMN origem VARCHAR(20) NOT NULL DEFAULT 'GLP' AFTER alocado,
  ADD INDEX idx_estoque_origem (origem);
