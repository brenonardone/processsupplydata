-- Material de embalagem (ME) e matéria-prima (MP) ficam fora do dashboard
-- inteiro (ver ehMaterialMeMp em server/ingest/xlsxUtil.ts, que já
-- descarta essas linhas nas próximas importações). Esta migration limpa o
-- que já estava gravado, com o mesmo critério: código começando com ME/MP
-- seguido de número, ignorando espaços e maiúsculas.
--
-- Recebimento: as carretas (1 linha por NF, com o total já somado) não têm
-- o código, então saem as NFs cujos itens são TODOS ME/MP (as da aba
-- "MP-ME GLP"); NF mista mantém o total antigo até o Recebimento ser
-- reenviado. Precisa rodar antes de limpar recebimento_itens.
DELETE FROM carretas WHERE nf IN (
  SELECT nf FROM (
    SELECT nf FROM recebimento_itens
    GROUP BY nf
    HAVING SUM(REPLACE(UPPER(codigo), ' ', '') NOT REGEXP '^(ME|MP)[0-9.-]') = 0
  ) AS so_me_mp
);
DELETE FROM recebimento_itens WHERE REPLACE(UPPER(codigo), ' ', '') REGEXP '^(ME|MP)[0-9.-]';
DELETE FROM recebimento_produtos WHERE REPLACE(UPPER(codigo), ' ', '') REGEXP '^(ME|MP)[0-9.-]';
DELETE FROM recebimento_terceiros WHERE REPLACE(UPPER(codigo), ' ', '') REGEXP '^(ME|MP)[0-9.-]';
DELETE FROM itens_separacao WHERE REPLACE(UPPER(produto), ' ', '') REGEXP '^(ME|MP)[0-9.-]';
DELETE FROM estoque WHERE REPLACE(UPPER(codigo_produto), ' ', '') REGEXP '^(ME|MP)[0-9.-]';
DELETE FROM movimentos WHERE REPLACE(UPPER(codigo_produto), ' ', '') REGEXP '^(ME|MP)[0-9.-]';
DELETE FROM devolucoes WHERE REPLACE(UPPER(codigo), ' ', '') REGEXP '^(ME|MP)[0-9.-]';
DELETE FROM avarias WHERE REPLACE(UPPER(codigo), ' ', '') REGEXP '^(ME|MP)[0-9.-]';
DELETE FROM estoque_marketing WHERE REPLACE(UPPER(codigo), ' ', '') REGEXP '^(ME|MP)[0-9.-]';
