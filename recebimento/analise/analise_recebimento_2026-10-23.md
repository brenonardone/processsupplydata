# Análise do recebimento · GLP (23/10/2026)

Bases da pasta do projeto, todas salvas em **20/10/2026** (não há versão mais nova). EG → GLP vai de 01/07 a 20/10, terceiros de 01/09 a 19/10 e o controle da Michele de jan a 29/09. Tabelas completas em [analise_recebimento_2026-10-23.xlsx](analise_recebimento_2026-10-23.xlsx), com 11 abas. Inconsistências de base estão no [MAPA](../MAPA.md).

## Resumo
| Indicador | EG → GLP | Terceiros |
|---|---|---|
| Período | 01/07–20/10 (16 semanas) | 01/09–19/10 (7 semanas) |
| Notas | 567 NFT | 67 NF |
| Unidades | 5.956.303 | 1.056.673 |
| Paletes | 11.935 (contados) | 241 informados em 42 de 139 linhas (o resto vazio) |
| Ritmo médio por dia útil | 6,3 NFT · 133 paletes · 66 mil un | 2,5 NF · 39 mil un |
| Tempo | 86% recebidas no mesmo dia do envio; 95% em até 1 dia | 11 min de mediana na doca (chegada → saída) |
| Acurácia | 96,4% pela TRANSF; **94,1% somando as divergências da Michele** | não dá para medir: a base não tem quantidade conferida nem divergência |
| Pendentes em 20/10 | 23 NFT, 249.674 un | sem campo de status |

Comparando o mesmo período (01/09 a 20/10), terceiros somam **35% das unidades recebidas**: 1,06 mi de un em 67 NF, contra 1,97 mi de un em 185 NFT do EG. Na prática, IM CREATINA 300G (65% do volume de terceiros) entra quase toda pela Nutrisenior.

## 1. EG → GLP

**Tempo (envio → recebimento, 532 NFT com data válida)**
- Mesmo dia: 456 · 1 dia: 49 · 2 dias: 19 · 3 dias: 7 · 4 dias: 1.
- **Sábado é o gargalo:** só 41% das NFT enviadas no sábado são recebidas no mesmo dia (de segunda a sexta, 81% a 87%). Elas ficam para segunda.
- **2º turno:** 70% no mesmo dia, contra 91% no 1º turno e 84% no 3º. As carretas do fim da tarde dormem no pátio.
- **Outubro piorou:** 65% no mesmo dia, contra 83% a 84% de julho a setembro.
- Transferência feita por transportadora terceira foi recebida mais rápido que a BRG: 86% × 80% no mesmo dia.

**Volume (por data de recebimento)**
- 84 dias com recebimento. Média de 133 paletes por dia; p90 de 206; pico de **266 paletes em 10/07** (13 NFT).
- Por dia da semana, em paletes por dia: seg 106 · ter 130 · qua 152 · qui 149 · **sex 164** · sáb 70. A sexta é o dia mais cheio, e a segunda, que recebe a sobra do sábado, é o mais leve.
- Por semana: julho e agosto ficaram entre 800 e 1.000 paletes por semana; **setembro caiu para 330 a 540** (fluxo cerca de 45% menor); outubro voltou a 516 a 781.
- Por turno de envio: 2º 41% dos paletes · 1º 31% · 3º 27%.

**Notas sem recebimento (23 NFT, 249.674 un)**
| Idade em 20/10 | NFT |
|---|---|
| até 2 dias | 6 |
| 3 a 7 dias | 7 |
| 8 a 30 dias | 3 |
| **mais de 30 dias** | **7** (430894, 430895, 430896, 430969, 431055, 431359, 431428) |
Lista completa na aba Pendentes. As 7 com mais de 30 dias são quase certamente recebimentos que não foram lançados.

**Acurácia real (jul–set, 478 NFT recebidas)**
| Mês | Pela TRANSF | Somando a Michele |
|---|---|---|
| Jul | 97,6% | 95,1% |
| Ago | 94,7% | 93,5% |
| Set | 97,1% | 93,2% |
| **Total** | **96,4%** | **94,1%** |
Das 28 NFT com divergência no período, a TRANSF só registra 17. As 15 da Michele são em sua maioria divergências que a TRANSF lançou como OK. É um piso: desde agosto a Michele registra quase só as divergências, então o número real pode ser pior.

## 2. Terceiros (fornecedores)
- **Fornecedores:** Nutrisenior 51 NF / 773 mil un (73%); WBM 6 NF / 185 mil un (18%); outros 7 fornecedores com 10 NF.
- **Ritmo:** 27 dias com recebimento, cerca de 2,5 NF por dia. Terça e quinta são os dias mais cheios (17 NF cada); nada no fim de semana.
- **Doca:** 32 NF em até 10 min, 25 entre 10 e 20 min, 6 entre 20 e 30 min, 4 entre 30 e 60 min, nenhuma acima de 1 h. Carreta: 18 min de mediana; truck: 9 min. Maior permanência: Makerpro, 47 min.
- **Horário de chegada:** pico das 10h às 11h (22 NF) e outro às 19h (10 NF, Nutrisenior com Rodonaves).
- **Validade na chegada:** mediana de 532 dias. **1 lote chegou vencido** (NF 21910 Nutrisenior, IM CREATINA 300G, lote 84730, validade 01/03/2026, recebido em 22/09) e 1 com 123 dias (NF 17931/17932 WBM, cód. 77834). 19 lotes chegaram com 6 a 12 meses de validade.
- **Conferentes:** Herbert 30 NF, Johnata 23, Lucas 12.
- **O que falta na base de terceiros** para fechar a análise: quantidade conferida (ou campo de divergência), NF original × NF de correção, paletes em todas as linhas e status (recebido, pendente, recusado). Desde setembro os fornecedores também saíram do controle da Michele, então hoje **nenhuma divergência de terceiros é registrada**.

## 3. Pareto de divergências
**Por fornecedor (Michele, jan–set, 1.705 NF)**
| Fornecedor | NF | Com divergência | Taxa | % acumulado |
|---|---|---|---|---|
| TRANSFERÊNCIA (EG) | 1.221 | 64 | 5,2% | 93% |
| TEGUI | 5 | 2 | 40% | 96% |
| HBOU Confecções | 7 | 1 | 14% | |
| WBM | 26 | 1 | 3,8% | |
| Nutrisenior | 232 | 1 | 0,4% | 100% |
**93% das divergências vêm da transferência do EG.** Fornecedor externo quase não diverge, mas é medido só até agosto.

**Por produto (TRANSF + Michele, 102 ocorrências, 59 códigos)**
| Código | Produto | Ocorrências | Un. divergentes |
|---|---|---|---|
| 77707 | IM CRISP BAR OVOMALTINE 12 UN 540G | **23** | 801 |
| 77328 | IM CRISP BAR DUO CRUNCH 12 UN 540G | 5 | 2.242 |
| 77710 | DK VASCULOR POWDER MORANGO C/ LIMÃO 300G | 3 | 3.432 |
| 77218 | IM WHEY 100% PURE MORANGO 900G POUCH | 3 | 2.870 |
| 77569 | IM CRISP BAR CREME DE COCO 12 UN 540G | 3 | 1.626 |
| 77544 | IM CREAMASS BAUNILHA 3KG POUCH | 3 | 248 |
- **A família Crisp Bar** (77707, 77328, 77569, 76189) concentra 33 de 102 ocorrências (32%).
- 77707 sozinho responde por 23% das ocorrências.
- O resto é cauda longa: são precisos 39 códigos para chegar a 80%.
- Tipos de divergência na Michele (77 itens): 56 de quantidade (34 sobras, 18.737 un; 22 faltas, 5.967 un), 6 de "sem saldo ou não consta na NF", 2 de produto trocado, 5 sem descrição, 7 outros e 1 para ler à mão. **Sobra é mais comum que falta**: o EG fatura menos do que embarca.

## 4. Ações
1. **Baixar as 7 NFT com mais de 30 dias e lançar as 16 restantes** (lista na aba Pendentes). Daí em diante, NFT sem recebimento em D+2 vira alerta diário.
2. **Lançar o contado físico na QTDA RECEB.** e registrar a divergência na própria TRANSF (motivo e NF de correção em OBSERVAÇÕES). Assim a acurácia de 94% passa a ser medida na fonte, e não por cruzamento.
3. **Crisp Bar com o EG:** 77707 e família somam 32% das divergências. Vale conferir 100% desses códigos na expedição do EG e revisar a paletização ou o fator de caixa no cadastro.
4. **2º turno e sábado:** combinar janela de recebimento para carretas que saem depois das 16h e aos sábados (ou equipe mínima no sábado). Isso leva o "mesmo dia" de 70% e 41% para perto dos 85% dos outros turnos e dias.
5. **Terceiros com conferência:** acrescentar no recebimento_terceiros as colunas QTD CONFERIDA, DIVERGÊNCIA e STATUS, e bloquear lote com menos de 180 dias de validade (ou vencido) na doca.

## Precisa de arquivo mais recente?
Sim, para outubro. Todas as bases são de 20/10, e 13 das 23 pendentes são de 16 a 20/10, provavelmente já recebidas. Suba a TRANSF. EG-GLP 2026 e o recebimento_terceiros de hoje para fechar as pendências e o mês. O controle da Michele só vale para o histórico (jan–ago).
