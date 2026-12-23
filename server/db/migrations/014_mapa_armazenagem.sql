-- Suporte à maquete visual do galpão (aba Armazenagem): a Capacidade já
-- tinha Corredor/Codigo, mas não guardava Vaga/Nível separados -- sem
-- isso não dá pra desenhar a grade (coluna=vaga, linha=nível) sem
-- depender de parsear o formato do Código, que é frágil. `Alocado` vem
-- no relatório de Estoque atual no mesmo formato do Código da Capacidade
-- (ex.: "A0102"), diferente de "Posição de baixa" (ex.: "A53", já gravada
-- em posicao_baixa) -- é a chave certa pra cruzar produto x posição da
-- grade. Lote e Número Palete dão o nível de detalhe de "quais paletes
-- estão numa posição", pedido explicitamente pelo usuário.
ALTER TABLE capacidade
  ADD COLUMN vaga INT NULL AFTER posicao,
  ADD COLUMN nivel INT NULL AFTER vaga;

ALTER TABLE estoque
  ADD COLUMN alocado VARCHAR(60) NULL AFTER posicao_baixa,
  ADD COLUMN lote VARCHAR(60) NULL AFTER alocado,
  ADD COLUMN numero_palete VARCHAR(30) NULL AFTER lote,
  ADD INDEX idx_estoque_alocado (alocado);
