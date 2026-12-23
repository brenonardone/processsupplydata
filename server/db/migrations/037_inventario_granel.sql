-- Inventário (Controles > Contagem): o GRANEL é um local contado como o
-- picking (o picking do B2C), não a soma dos paletes. Cada posição ganha a
-- sua linha GRANEL; nas contagens já criadas ela entra com a mesma ordem do
-- PICKING (a leitura ordena PICKING, GRANEL, PALETE dentro da mesma ordem).
INSERT INTO inventario_itens (contagem_id, ordem, posicao_baixa, codigo_produto, descricao, tipo)
SELECT p.contagem_id, p.ordem, p.posicao_baixa, p.codigo_produto, p.descricao, 'GRANEL'
FROM inventario_itens p
WHERE p.tipo = 'PICKING'
  AND NOT EXISTS (SELECT 1 FROM inventario_itens g
                  WHERE g.contagem_id = p.contagem_id AND g.posicao_baixa = p.posicao_baixa AND g.tipo = 'GRANEL');
