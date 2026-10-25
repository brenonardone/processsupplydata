# Laboratório · Melhoria contínua (thread 10)
25/10/2026. Protótipos, não oficiais. Os números vêm dos mapas das threads 06 a 09.

## 1. Matriz de prioridade (ideia 1 do repertório)
Nota de 1 a 5 (julgamento da 10, com base nos fatos ao lado). Prioridade = impacto × frequência × facilidade.

| Processo | Fato de impacto | Impacto | Frequência | Facilidade | Total |
|---|---|---|---|---|---|
| **Devolução** | NF × físico −14%; 2 DESCARTE → VENDAS (risco de qualidade); motivos fragmentados | 4 | 4 (≈ 430 itens/mês) | 5 (modelo pronto aqui) | **80** |
| Recebimento | 5,96 mi un EG→GLP; 13 de 17 NFT com divergência física mostram DIF. = 0 | 5 | 5 | 3 (muda o hábito de lançar a NF) | 75 |
| Inventário | Acurácia 98,1%; 74 de 74 divergências = 0 sem Obs.; falta 37.412 un | 3 | 3 | 4 | 36 |
| Armazenagem | 70 paletes fora de posição; Lado B fora do WMS | 3 | 3 | 2 (depende de cadastro no WMS) | 18 |

Recomendação: seguir com a **devolução** (A3 já aberto, risco D obrigatório, solução pronta). Recebimento é o 2º A3.

## 2. Meta do A3 (ideia 2: meta da linha de base do próprio CD)
| Indicador | Linha de base (jun–out/2026) | Meta em 60 dias |
|---|---|---|
| DESCARTE com destino VENDAS | 2 itens | 0 |
| Linhas com motivo, ofensor e destino válidos | não medido (há "-" e grafias duplicadas) | 100% |
| Itens divergentes com motivo da divergência | 0 de 316 (campo não existe) | 100% |
| Divergência NF × físico (un) | −14% | sem meta até saber a causa; só acompanhar |

Não usei números de casos de fornecedores nem de benchmarks externos.

## 3. Modelo poka-yoke (ideia 4: biblioteca de poka-yoke de planilha)
`modelo_pokayoke_devolucao.xlsx`: mesmas colunas da aba DEVOLUÇÃO + coluna Q "MOTIVO DA DIVERGÊNCIA". Travas até a linha 1000:
- Lista fechada em MOTIVO (17 motivos reais da base, grafias unificadas), OFENSOR, CONDIÇÃO e MOTIVO DA DIVERGÊNCIA (aba LISTAS, editável).
- DESTINO só aceita VENDAS, ATERRO ou ARM40, e **bloqueia DESCARTE → VENDAS**.
- Quantidades: só número inteiro ≥ 0 (fim do "-").
- Data de conferência entre 01/01/2026 e hoje; validade entre 2020 e 2035 (pega "20026").
- Amarelo: linha iniciada com campo obrigatório vazio, ou NF ≠ recebido sem motivo da divergência.
- Vermelho: NF + código + lote repetidos.

Unifiquei: AVARIA DE TRANSPÓRTE → AVARIA DE TRANSPORTE; PEDIDO VENCIDO e VENCIMENTO → VENCIDOS/VENCIMENTO PROXIMO (a confirmar com a 06); DEVOLUÇÃO FALTA → FALTA. As listas de motivo da divergência são uma sugestão, a validar no Gemba.

Para virar oficial: 06 valida as listas; 01 aplica na planilha real (VBA) e no Robô de KPIs.
