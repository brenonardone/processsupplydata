-- Data de corte do histórico: o sistema ignora (não guarda e remove) registros
-- datados ANTES dela. Valor inicial 01/09/2026 (a partir de setembro todas as
-- abas respondem). Vazio = sem corte. Editável por admin em Administração >
-- Configurações; ver server/ingest/corte.ts.
INSERT IGNORE INTO configuracoes (chave, valor) VALUES ('data_inicio_historico', '2026-09-01');
