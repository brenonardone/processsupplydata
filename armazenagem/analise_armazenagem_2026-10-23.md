# Análise · Armazenagem GLP (thread 08)

23/10/2026. Bases: `armazenagem_.xlsx` (foto do WMS de 20/10, 09:38), `movimentações.xlsx` (21/08 a 19/10, 60 dias), `arm40_unid.xlsx` e `controle_estoque_marketing_oficial.xlsx`. Tabelas completas em [analise_armazenagem_2026-10-23.xlsx](analise_armazenagem_2026-10-23.xlsx).

## 1. Ocupação por rua e lado
| Rua | Operantes | Ocupadas | Livres | Taxa |
|---|---:|---:|---:|---:|
| Q | 258 | 256 | 2 | **99,2%** |
| P | 498 | 484 | 14 | **97,2%** |
| K | 516 | 482 | 34 | 93,4% |
| G · A · J · D | 432–498 | 390–453 | 38–45 | 90–91% |
| C · N · E · L | 432–516 | 370–441 | 48–75 | 86–89% |
| M · I · H | 432–516 | 344–425 | 88–98 | 80–82% |
| O · F · B | 417–516 | 296–383 | 116–133 | 71–74% |
| R (drive-in) | 676 | 358 | 318 | **53,0%** |
| Z | 432 | 130 | 302 | **30,1%** |
| **Lado A (WMS)** | **8.866** | **7.135** | **1.731** | **80,5%** |
| Lado B (mapa, sem base) | 4.472 | 4.061 | 411 | 90,8% |
| **Galpão A+B** | **13.338** | **11.196** | **2.142** | **83,9%** |

As ruas Z e R concentram 620 das 1.731 vagas livres do Lado A (36%), enquanto P e Q estão praticamente cheias.

## 2. Saldo por armazém e saldo fantasma
| Armazém (WMS) | Paletes | Unidades | SKUs |
|---|---:|---:|---:|
| GLP | 7.134 | 4.129.661 | 267 |
| ARM40 | 33 | 24.164 | 19 |
| Bloqueados | 56 | 28.569 | 7 |
| ARM40 em unidades (planilha) | 87 caixas | 1.062 | 70 |

**Saldo fantasma no lado WMS: limpo.** Nenhum palete que aparece na posição tem a saída como última movimentação, nenhuma vaga livre tem palete e não há serial repetido. Os pontos de atenção são os seguintes:
- 259 vagas aparecem com "Ocupado = 1" e não têm palete. Todas são picking inoperante, então não é fantasma, mas quem somar a coluna Ocupado chega a 7.410 em vez de 7.135.
- 20 paletes têm a última movimentação num endereço "…OLD" (I1002OLD e outros) e estão hoje no endereço sem o sufixo, ou seja, o cadastro antigo ficou no histórico.
- 70 paletes estão fora do cadastro (56 na rua Y, 13 no chão e 1 em TESTE-POSICAO).
- **Não dá para comparar com o ERP (armazéns 01 e 10).** A única base de ERP na pasta é a aba CODIGOS da TRANSF, com saldo de 12/01/2026 e só do armazém 01. Sem um extrato atual do ERP, o saldo fantasma ERP × físico não é calculável.

## 3. Giro, cobertura e ABC (GLP, pelas saídas dos 60 dias)
| Classe | SKUs | Saídas 60 d (un) | Estoque (un) | Paletes | Cobertura |
|---|---:|---:|---:|---:|---:|
| A (80% das saídas) | 20 | 11.746.385 | 1.801.514 | 2.768 | **9 dias** |
| B | 85 | 2.259.021 | 1.490.841 | 2.990 | 40 dias |
| C | 154 | 739.192 | 557.011 | 1.237 | 45 dias |
| Sem saída em 60 d | 46 | 0 | 280.295 | 139 | parado |

Considerando todo o GLP, as saídas dos 60 dias equivalem a 3,6 vezes o estoque atual, o que dá uma cobertura de 16,8 dias.
- **Excesso:** 10 SKUs têm mais de 180 dias de cobertura e ocupam 367 paletes. O caso maior é a IM Creatina Hardcore 500 g pouch, com 168 paletes e 398 dias; depois vêm Nutri Whey 2,4 kg (82 paletes, 225–431 dias), Prime MD (50 paletes, ~300–400 dias) e linha ON.
- **Parado:** 46 SKUs sem nenhuma saída somam 139 paletes. Os maiores são etiqueta Zebra (27), fita contra violação (9), void film (8), DK Coqueteleira 1L (7) e caldinho de feijão (7).
- **Aperto:** 52 SKUs têm menos de 7 dias de cobertura. A IM Creatina 300 g sozinha tem 873 paletes, ou 6,4 dias, e é o item que mais gira. Além disso, 38 SKUs tiveram saída e hoje estão com saldo zero no WMS.
- **Idade do palete:** 164 paletes estão parados há mais de 180 dias, 106 deles da linha ON. Outros 21 passam de 1 ano.

## 4. Movimentações (GLP, 21/08 a 19/10)
| Tipo | Movimentos | Média por dia útil | Unidades |
|---|---:|---:|---:|
| Entrada (STOCKENTRY) | 6.631 | 151 | 4.100.237 |
| Saída (STOCKOUT) | 6.690 | 152 | 14.744.598 |
| Troca de posição (par OUT/ENTRY) | 1.557 | 35 | 958.811 |

- Em média são 373 movimentos por dia útil. O pico foi 27/08, com 709, e o dia mais fraco teve 61. Quinta-feira é o dia mais cheio (428 por dia) e sábado aparece só 3 vezes.
- Por horário, os picos são 9h–11h e 14h–15h. O 2º turno movimenta das 19h às 21h, e às 18h quase nada acontece (21 movimentos), na troca de turno.
- A operação depende de 3 usuários, que fazem 87% dos movimentos: Rafael (5.103), Brian (4.674) e Sérgio (4.599).
- As trocas de posição caíram de 403 na semana 38 para 30 na semana 42, sinal de que o remanejamento parou.

## 5. Estoque de marketing parado
- **No WMS:** 245 paletes de marketing (MR, MK e ME) ocupam vagas de porta-palete, com 167.498 unidades. Desses, **173 paletes (71%) não tiveram movimentação em 60 dias.** Eles se concentram na **rua B (205 paletes)**, e é por isso que a B está só 71% ocupada e cheia de itens lentos.
- O caso maior é a **MR3096 IM Coqueteleira Nacional 600 ml: 163 paletes e 107.580 unidades**, 130 deles parados. Também há coqueteleiras com mais de 500 dias no galpão: MR2802 (736 d), MR2573 (726 d), MK4932 (796 d) e MK4471 (511 d).
- **Na planilha de marketing (prateleiras):** são 838 itens e 165.121 unidades, sem registro de saída, então não dá para medir giro. Os 20 maiores itens concentram 58% da quantidade, e 325 itens têm 5 unidades ou menos (sobra de evento ou pontas). Na aba MR (vestuário, rua Y), 123 linhas (4.272 unidades) entraram há mais de 60 dias.

## 6. Ações recomendadas
1. **Tirar o marketing parado da rua B.** Sugiro consolidar os 163 paletes da coqueteleira MR3096 e as coqueteleiras com mais de 1 ano na rua Z (302 livres) ou no drive-in R (318 livres). Isso libera cerca de 170 vagas na B para produto classe A, perto de onde ele gira. Em paralelo, cobrar do marketing um destino (evento, doação ou descarte) para os itens sem saída.
2. **Agir nos vencimentos desta semana.** No ARM40, 7 paletes vencem entre 20 e 28/10 (R2201 e R2901: gel C30, maltodextrina, collagen, Evora e Huger). Nos Bloqueados, 2 paletes ON Amino Energy (800 unidades) estão vencidos desde 20/08. É baixa ou descarte com a 06.
3. **Frear a reposição do que sobra.** Os 10 SKUs com mais de 180 dias de cobertura (367 paletes) e os 46 sem saída (139 paletes) somam 506 vagas, ou 7% do Lado A. Sugiro levar a lista ao planejamento e segurar as transferências EG→GLP desses SKUs.
4. **Proteger a classe A.** Os 20 SKUs que fazem 80% das saídas têm só 9 dias de cobertura, e a Creatina 300 g tem 6,4 dias. Proponho estoque mínimo e alerta diário para os 52 SKUs com menos de 7 dias, e guarda da classe A nas vagas que a ação 1 liberar, já que P, Q e K estão entre 93% e 99%.
5. **Pedir o extrato do ERP (armazéns 01 e 10).** Sem ele, o saldo fantasma fica só pela metade, do lado do WMS. Com o extrato, a comparação SKU × lote entre ERP e WMS sai num robô (01).

## Fechamento
**(a) Feito:** ocupação por rua e lado, saldo por armazém, checagem de saldo fantasma no WMS, ABC com cobertura, movimentações por tipo, dia e hora, e marketing parado. O xlsx tem 5 abas: Ocupacao_por_rua, Giro_ABC_GLP, Validade_ate_90d, Paletes_mais_180d e Marketing_no_WMS.

**(b) Totais conferidos:**
- As 9.920 posições da Capacidade são 1.054 inoperantes, 1.731 livres e 7.135 ocupadas, e a soma fecha.
- Nas bases há 7.223 paletes (7.134 GLP, 33 ARM40 e 56 Bloqueados), sem serial repetido.
- São 16.898 movimentos, sem duplicados, e as trocas de posição OUT e ENTRY fecham em 958.811 unidades nos dois lados.
- O ABC cobre 305 SKUs, que são a união de estoque e saídas.

**(c) Inconsistências:**
- O Lado B continua sem base no WMS, então o número dele vem do mapa.
- A coluna Ocupado marca 259 vagas de picking inoperante.
- Ficam 20 endereços "OLD" no histórico e 70 paletes fora do cadastro.
- Não há saldo de ERP atual.
- A planilha de marketing não registra saídas.
- A STOCKOUT inclui o abastecimento do picking, então "saída" aqui quer dizer saída da armazenagem, não venda.

**(d) Próximos passos:**
- Validar as ações 1 a 3 com a operação.
- Pedir ao 04 um painel com estas 5 visões (ocupação A+B, ABC e cobertura, vencimentos, marketing parado e movimentos por dia).
- Pedir ao 01 o cruzamento ERP × WMS quando houver extrato.
