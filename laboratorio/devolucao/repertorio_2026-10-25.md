# Laboratório 06 · Repertório aplicado (25/10/2026)
Base: saida/devolucao/controle_devolucao_v4.xlsx (2.149 itens, 84.577 un, 01/06 a 23/10). Script: `repertorio_lab.py`. Nada oficial foi alterado.

## 1. Concentração 80/20 (fonte: tendência "devolução como alavanca de lucro")
- 80% das unidades devolvidas vêm de **33 de 247 clientes (13%)** e de **40 de 306 SKUs (13%)**.
- Uso: a reunião semanal com o Comercial (ofensor COMERCIAL = 82% das unidades) foca nesses 33 clientes.
- Pedido futuro ao 04: bloco "80/20" no dashboard, se o Breno quiser.

## 2. Procedência: SKU + lote que volta várias vezes (fonte: Gartner, procedência/rastreabilidade)
- **371 de 1.072** combinações SKU + lote aparecem em 2 ou mais NFDs.
- Mais recorrentes: 76169 lote 82781 (16 NFDs, 204 un); 77328 lote 83158 (15 NFDs, 796 un); 76189 lote 82751 (14 NFDs, 299 un); 77757 lote 83235 (10 NFDs, 1.188 un).
- Hipótese (não testada): lote com validade curta saindo para muitos clientes. Conferir validade desses lotes antes de concluir.

## 3. Tempo de volta ao estoque (fonte: WERC dock-to-stock; back-to-stock)
- Indicador: dias entre DATA DE CHEGADA (coluna S) e DATA CONFERÊNCIA (P), quando o destino é lançado.
- Hoje: **0 de 2.149** itens com DATA DE CHEGADA. Não dá para medir ainda.
- Próximo passo: conferentes preencherem a coluna S por 30 dias; depois a fórmula entra no dashboard.

Não aplicado (já feito na v4): lista fechada e bloqueio DESCARTE → VENDAS. Números de mercado das fontes não foram usados.
