-- STATUS.TRANSP na planilha real carrega texto livre da transportadora
-- (ex.: "Objeto nao entregue - Endereco insuficiente - 15/07/2026 -
-- FAZENDA RIO GRANDE/PR"), não um código curto -- VARCHAR(60) estourava em
-- uploads reais ("Data too long for column 'status_transp'").
ALTER TABLE pedidos MODIFY COLUMN status_transp VARCHAR(255) NULL;
