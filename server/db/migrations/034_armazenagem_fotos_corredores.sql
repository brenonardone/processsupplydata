-- Foto mensal da armazenagem (033): posições de picking e ocupação por
-- corredor, guardadas a cada envio para manter o histórico do mês (a
-- capacidade é substituída a cada upload). NULL = foto gravada antes desta
-- migration.
ALTER TABLE armazenagem_fotos
  ADD COLUMN IF NOT EXISTS posicoes_picking INT NULL AFTER posicoes_ocupadas,
  ADD COLUMN IF NOT EXISTS corredores TEXT NULL AFTER posicoes_picking;
