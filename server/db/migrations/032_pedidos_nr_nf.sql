-- Número da nota fiscal do pedido (coluna NR. NF do relatório de pedidos, ex.:
-- "1  -000265156" = série 1, nota 265156; guardamos só o número, sem zeros à
-- esquerda). É a chave que liga a planilha de devolução (NF/NFD) ao pedido de
-- origem. Pedidos já gravados ficam NULL até o relatório ser reenviado (o
-- upload é cumulativo por pedido).
ALTER TABLE pedidos
  ADD COLUMN nr_nf VARCHAR(20) NULL,
  ADD INDEX idx_pedidos_nr_nf (nr_nf);
