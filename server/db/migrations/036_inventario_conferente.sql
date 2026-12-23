-- Inventário (Controles > Contagem): quem contou a ficha e o horário de
-- início e de término da contagem -- campos do cabeçalho da ficha em Excel,
-- lidos na importação da ficha preenchida ou lançados na tela.
ALTER TABLE inventario_contagens
  ADD COLUMN IF NOT EXISTS conferente VARCHAR(150) NULL AFTER data_contagem,
  ADD COLUMN IF NOT EXISTS hora_inicio TIME NULL AFTER conferente,
  ADD COLUMN IF NOT EXISTS hora_termino TIME NULL AFTER hora_inicio;
