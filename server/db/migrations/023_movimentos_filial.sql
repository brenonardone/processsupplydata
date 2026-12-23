-- Filial (área) de cada movimentação: GLP, ARM40 ou BLOQUEADOS. Antes, a
-- regra "reenviar um período substitui só aquele período" apagava as
-- movimentações de TODAS as áreas na faixa de datas do arquivo -- subir o
-- extrato do ARM40 depois do GLP apagava o GLP do mesmo período (o banco
-- caía de ~19 mil para ~1,5 mil linhas). Agora a substituição só atinge as
-- filiais presentes no arquivo enviado. Linhas antigas ficam sem filial
-- (NULL) e continuam sendo substituídas por qualquer reenvio do período,
-- como antes.
ALTER TABLE movimentos ADD COLUMN filial VARCHAR(30) NULL AFTER tipo_movimentacao;
