-- Dados do cliente nos pedidos (colunas LOJA, PED.VALOR, REP.NOME e Descri
-- Segmento do relatório de pedidos), usados pelas abas Clientes (ficha do
-- cliente e serviço por cliente). Pedidos já gravados ficam NULL nessas
-- colunas até o relatório ser reenviado (o upload é cumulativo por pedido).
ALTER TABLE pedidos
  ADD COLUMN loja VARCHAR(10) NULL AFTER cliente,
  ADD COLUMN valor_pedido DECIMAL(18,2) NULL,
  ADD COLUMN representante VARCHAR(120) NULL,
  ADD COLUMN segmento VARCHAR(80) NULL,
  ADD INDEX idx_pedidos_cliente (cliente, loja);
