# Mapa · Inventário (thread 07)

Levantamento de 22/10/2026. Fontes: `inventário_ciclico_rua.xlsx` (cópia na pasta, só leitura), HTML exportado `controle-geral-glp_2026-10-21_inventario_dashboard.html` (enviado pelo Breno), repositórios processsupplydata, Controle_Geral, Analogffkt e Exx, e a Vistoria de 21/10.

## 1. Processos (dois tipos de inventário hoje)
**A. Inventário cíclico por rua (planilha)**
1. Conferente (hoje só RAFAEL) conta uma rua inteira por vez, na ordem A → R, Z, e recomeça.
2. Lança na aba **BASE**: TOTAL de posições conferidas, LIMPAR (posição com saldo no sistema e vazia no físico) e DAR ENTRADA (físico sem saldo). DIVERGÊNCIA = soma das duas.
3. A planilha sobe para o Controle Geral (Baratheon/`upload.py`), entra no Guio e no Robô de KPIs.

**B. Contagem por posição de baixa (ficha no Controle Geral, desde 15/10)**
1. No Controle Geral › Controles › **Contagem**, escolhe-se de 1 a 100 posições de baixa (ex. A01). A ficha é montada do estoque atual (última carga de armazenagem): por posição, 1 linha PICKING (posição + nível 01, ex. A0101), 1 linha GRANEL (picking do B2C) e 1 linha por palete (endereço, lote, validade, qtd sistema).
2. Conferente conta na tela ou no Excel da ficha (coluna F Contado, H Obs.) e reimporta; registra início/término.
3. Finalizada, gera relatório HTML da ficha; o **Dashboard geral das contagens** (aba Controles) consolida todas e exporta HTML offline (o enviado em 21/10).

## 2. Planilhas, tabelas e colunas-chave
| Fonte | Linhas reais | Colunas-chave |
|---|---|---|
| inventário_ciclico_rua › BASE (título A1:J1 mesclado, cabeçalho linha 2, dados A3:J126) | 43 de 124 | A DATA · B RUA · C TOTAL · D LIMPAR · E DAR ENTRADA · **F DIVERGÊNCIA `=E+D`** · **G ACURACIDADE `=1-F/C`** · H CONFERENTE · I STATUS · J HORÁRIO |
| Controle_Geral MySQL `inventario_ciclico` | espelho da BASE | data, rua (maiúscula), total, limpar, dar_entrada, divergencia, acuracidade, conferente, status. Reenvio substitui o período min–max da carga |
| Controle_Geral `inventario_contagens` | 30 fichas (ids 3–33) | titulo, faixa, data_contagem, status (aberta/finalizada), conferente, hora_inicio/término, estoque_em |
| Controle_Geral `inventario_itens` | 4.245 linhas | posicao_baixa · codigo · tipo (PICKING/GRANEL/PALETE) · endereco · lote · validade · origem (GLP/BLOQUEADOS/ARM40) · **sistema** · **contado** · obs |

## 3. Fórmulas em uso
| Indicador | Fórmula | Onde |
|---|---|---|
| Acurácia cíclico (linha) | `1 − DIVERGÊNCIA ÷ TOTAL` | planilha col. G |
| Acurácia cíclico (período/rua) | `1 − Σ DIVERGÊNCIA ÷ Σ TOTAL` (ponderada, não média de %) | Controle_Geral `kpis/inventarioCiclico.ts`, `resumo.ts`; robô `robo_kpis.py` |
| Diferença do palete | `contado − sistema` (|dif| > 0 = divergente) | `ivdCalcular()` em `dashboard.html` |
| Contado do produto | **picking + granel + paletes**; dif. do produto só com a posição completa | `kpis/inventarioContagem.ts` |
| **Acurácia da contagem** | **paletes contados sem divergência ÷ paletes contados** | idem e `ivdCalcular()` |
| Falta / sobra | Σ dif < 0 / Σ dif > 0 nos paletes | `ivdCalcular()` |
| Tempo da ficha | término − início (vira o dia se negativo) | idem |

## 4. Totais conferidos
**Cíclico (01/09 a 20/10/2026):** 43 contagens, Σ TOTAL 16.853 posições, LIMPAR 79, DAR ENTRADA 157, DIVERGÊNCIA 236 → **acurácia 98,60%**. 2 ciclos completos (A–R + Z, 19 ruas: 01–21/09 e 21/09–16/10) e o 3º em andamento (A–F). Pior linha: rua I em 04/09 (94,2%); ruas J e Z em 100%. Sem duplicado DATA+RUA.
**Contagens (HTML de 21/10, 15 a 20/10):** 30 fichas (29 finalizadas, 1 aberta: Z07–Z86), 116 posições, 3.973 paletes, 3.935 contados, **74 divergentes → acurácia 98,1%**. Sistema 1.736.750 un × contado nos paletes 1.699.338 (falta 37.412, sobra 0). Picking + granel: 68.007 un. 8 conferentes (Johnata, Lucas, Janaina, Herbert, Agata, Bryan, Augusto, Elaine).

## 5. Código que já toca inventário
| Onde | O que faz | Dono |
|---|---|---|
| processsupplydata `robos/kpis/robo_kpis.py` (linhas 324–336) | acurácia cíclico, ruas contadas, tabela por rua | 01 |
| processsupplydata `robos/vistoria` | apontou os 81 #DIV/0! e cabeçalho fora da linha 1 | 01 |
| Analogffkt `upload.py` / `egberto.py` | envia a BASE ao painel ("INVENTARIO CICLICO POR RUA") | 01 |
| Controle_Geral `server/ingest/inventarioCiclico.ts` | carga da BASE no MySQL | 05 |
| Controle_Geral `server/kpis/inventarioCiclico.ts`, `resumo.ts`, `cube.ts` | KPIs, resumo mensal, cubo | 05 |
| Controle_Geral `server/kpis/inventarioContagem.ts` + `routes/inventario.ts` | fichas: criar, lançar, importar/exportar Excel, finalizar | 05 |
| Controle_Geral `kpis/inventarioDashboard.ts` + `ivdCalcular()` em `views/dashboard.html` | Dashboard geral das contagens (tela e HTML offline) | 04/05 |
| Controle_Geral `export/inventarioHtml.ts` | relatório HTML de uma ficha | 05 |
| Exx | nada de inventário (versão antiga do painel) | — |

Sem VBA de inventário nos repositórios.

## 6. Problemas encontrados
**Erros que mudam número**
1. **81 #DIV/0! na ACURACIDADE** (G46:G126): linhas pré-formatadas sem TOTAL. Não afetam a acurácia ponderada, mas quebram média simples, gráfico e Power Query. Correção: `=SE(C3="";"";1-F3/C3)`.
2. **Todas as 74 divergências da contagem são contado = 0** (palete não achado); nenhuma diferença parcial. Ou o palete está mesmo fora do endereço (11 em "CHAO A/B"), ou o 0 está sendo usado para "não contei". Precisa de regra: vazio = não contado, 0 = não encontrado, com Obs. obrigatória (hoje nenhuma Obs. foi preenchida).
3. **Paletes recontados entram duas vezes na acurácia**: 19 posições aparecem em 2–3 fichas (D73 em 3) e 702 pares endereço+lote se repetem. O dashboard soma tudo; uma recontagem que acha o palete não "apaga" o 0 da primeira.
4. **Rua "j" minúscula** (09/09): o Controle_Geral corrige, mas o Robô de KPIs conta 20 ruas em vez de 19.

**Atenção**
5. Ficha 33 (Z07–Z86) aberta com 38 paletes sem contagem; 32 linhas de picking/granel vazias nas fichas.
6. Ids 1, 2 e 5 não existem (fichas excluídas): sem trilha do motivo.
7. HORÁRIO do cíclico em série de hora cheia + 1 min (07:01, 08:01, 09:01…): parece arrastado, não hora real. Última linha (20/10, rua F) sem STATUS.
8. Só um conferente no cíclico: sem contagem cega / segunda contagem.
9. Cíclico não diz quais posições divergiram (só quantidade): não dá para cruzar com a contagem por posição nem com saldo fantasma.
10. Rua Y e as 70 paletes fora do cadastro (ver `armazenagem_.xlsx`) não entram em nenhum dos dois inventários.

## 7. Próximos passos (07 é dona; peças pedidas às threads)
1. **Breno, na original:** trocar a fórmula da col. G pela versão com `SE` (item 1), "j" → "J", preencher STATUS de 20/10. Mexe só na planilha dele.
2. **Regra de contagem:** vazio = não contado, 0 = não encontrado + Obs. obrigatória; recontagem substitui a anterior do mesmo endereço+lote.
3. **07 → 05:** no Controle_Geral, exigir Obs. quando contado = 0 e marcar a última contagem por endereço+lote como a válida.
4. **07 → 04:** acurácia "última contagem" ao lado da atual, Pareto de divergência por rua/corredor/produto e lista de paletes não achados.
5. **07 → 01:** no Robô de KPIs, `RUA.str.upper()`; acurácia das fichas a partir do HTML/JSON exportado.
6. Indicadores novos: acurácia por endereço e por SKU, % do galpão contado no mês, idade da última contagem por rua, unidades em falta valorizadas (quando houver custo).
