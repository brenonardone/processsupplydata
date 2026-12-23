-- Canal de venda de cada pedido (coluna "ORIGEM PV" do relatório de
-- pedidos, ex.: "20-SHOPEE", "18-MERCADO LIVRE ANYMARKET", "..-Manual").
-- Já era lida na ingestão, mas só pra classificar B2B/B2C (coluna `canal`);
-- agora é gravada pra alimentar a tabela "Pedidos por canal de venda" da
-- aba Expedição (BASE B2B/B2C -> origem -> nº de pedidos).
ALTER TABLE pedidos ADD COLUMN origem_pv VARCHAR(80) NULL AFTER canal;
