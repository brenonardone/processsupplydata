-- Transportadora e município de entrega do pedido (colunas NOME.TRANSP e
-- MUNICIPIO das bases B2B/B2C). Alimentam a aba Transportadoras. Linhas já
-- gravadas ficam NULL até o reenvio da planilha de expedição (o upload
-- substitui a tabela inteira).
ALTER TABLE pedidos
  ADD COLUMN transportadora VARCHAR(150) NULL AFTER uf_entrega,
  ADD COLUMN municipio VARCHAR(120) NULL AFTER transportadora,
  ADD INDEX idx_pedidos_transportadora (transportadora);
