-- Uploads cumulativos: pedidos, itens, recebimento, devolução, avarias e
-- terceiros deixam de apagar tudo a cada envio. Cada envio substitui só os
-- "documentos" que reaparecem (pedido, OS, NF, devolução, dia) e acrescenta
-- os novos; o resto do histórico fica. Colunas/índices abaixo guardam e
-- aceleram essas chaves. Linhas antigas ficam com a chave NULL (tratadas na
-- ingestão: saem na primeira carga nova do período coberto).
ALTER TABLE itens_separacao ADD COLUMN ordem_separacao VARCHAR(40) NULL AFTER id, ADD COLUMN item VARCHAR(10) NULL AFTER ordem_separacao, ADD INDEX idx_itens_os_item (ordem_separacao, item);
ALTER TABLE recebimento_produtos ADD COLUMN nf VARCHAR(60) NULL AFTER id, ADD INDEX idx_receb_prod_nf (nf);
ALTER TABLE carretas ADD INDEX idx_carretas_nf (nf);
ALTER TABLE devolucoes ADD INDEX idx_dev_doc (cd_ano, nf_nfd);
ALTER TABLE recebimento_terceiros ADD INDEX idx_receb_terc_nf (nf);
