-- Lote sem zeros à esquerda ("08472901001" -> "8472901001") em todas as
-- tabelas com lote: umas exportações trazem o zero e outras não, e a ordem
-- FIFO (alfabética por lote) furava misturando os dois formatos. As
-- próximas importações já gravam assim (normalizaLote em
-- server/ingest/xlsxUtil.ts); aqui corrige o que já estava gravado. Lote
-- só de zeros vira "0".
UPDATE estoque SET lote = IF(TRIM(LEADING '0' FROM lote) = '', '0', TRIM(LEADING '0' FROM lote)) WHERE lote LIKE '0%';
UPDATE arm40_unidades SET lote = IF(TRIM(LEADING '0' FROM lote) = '', '0', TRIM(LEADING '0' FROM lote)) WHERE lote LIKE '0%';
UPDATE recebimento_terceiros SET lote = IF(TRIM(LEADING '0' FROM lote) = '', '0', TRIM(LEADING '0' FROM lote)) WHERE lote LIKE '0%';
UPDATE devolucoes SET lote = IF(TRIM(LEADING '0' FROM lote) = '', '0', TRIM(LEADING '0' FROM lote)) WHERE lote LIKE '0%';
