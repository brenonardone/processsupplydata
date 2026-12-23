-- Captura o nome de quem conferiu, hoje descartado na ingestao: coluna
-- "CONFERENTE" na aba DEVOLUÇÃO e "RESPONSÁVEL RECEB." no log de Recebimento
-- (distinta de "RESPONSÁVEL", que é quem despacha do lado EG). Base para a
-- aba de Indicadores de Conferentes, que cruza essas duas com o conferente
-- já existente em recebimento_terceiros.
ALTER TABLE devolucoes
  ADD COLUMN conferente VARCHAR(150) NULL AFTER ofensor;

ALTER TABLE carretas
  ADD COLUMN conferente_receb VARCHAR(150) NULL AFTER responsavel;
