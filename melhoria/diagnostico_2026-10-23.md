# Diagnóstico inicial · Melhoria contínua (thread 10)
23/10/2026. Base: mapas das threads 06 (devolução), 07 (inventário), 08 (armazenagem) e 09 (recebimento). Nenhum dado novo foi medido aqui; todo número abaixo vem desses mapas.

## 1. Leitura transversal (o padrão que se repete)
Nos 4 processos o maior desperdício é o mesmo: **defeito no registro na origem**. O dado nasce em texto livre, sem regra, e alguém corrige depois (retrabalho) ou o indicador sai errado sem aviso.

| Processo | Fato medido (fonte) | Desperdício Lean |
|---|---|---|
| Devolução | Divergência NF × físico: NF 81.320 × recebido 69.757 un (−14%), 316 itens divergem (06) | Defeito |
| Devolução | Motivo escrito de vários jeitos (SINISTRO- ROUBO × SINISTRO - ROUBO; 4 variações de vencido); "-" em 240 QTD NF, 99 DESTINO (06) | Defeito, processamento extra |
| Devolução | 2 itens DESCARTE com destino VENDAS (06) | Defeito (risco de produto ruim voltar ao estoque) |
| Inventário | 74 de 74 divergências são contado = 0; nenhuma Obs. preenchida; 19 posições recontadas entram 2–3 vezes (07) | Defeito, retrabalho |
| Recebimento | Em 13 de 17 NFT com divergência física (Michele), a TRANSF mostra DIF. = 0 (09) | Defeito: acurácia de 96,4% está otimista |
| Recebimento | MP-ME: 97 de 118 linhas (82%) sem recebimento lançado (09) | Espera, informação faltando |
| Armazenagem | 70 paletes fora de posição; 475 movimentos em "CHAO A/B" (08) | Transporte, movimentação, estoque sem endereço |

Fato × hipótese: os números acima são fatos medidos. **Hipótese (não testada):** a causa comum é a falta de campos fechados e de regra escrita na ficha/planilha, não falha das pessoas. Validar com Gemba Walk de 1 turno em cada ponto de registro.

## 2. A3 · Processo assumido: conferência de devolução (NFD)
Escolhido por ter a maior base (2.149 itens, 01/06 a 23/10) e risco de qualidade (descarte voltando a VENDAS).

**Contexto.** A NFD chega, o conferente lança item a item em `controle_devolucao › DEVOLUÇÃO` (motivo, ofensor, qtd NF × recebida, condição, destino). Os dados alimentam Controle Geral, Guio e Robô de KPIs.

**Situação atual (fatos, jun–out).** 2.075 itens, 406 NFD; Σ recebido 77.926 un; VENDAS 94,7%, ATERRO 4,1%, ARM40 1,1%. Ofensor COMERCIAL 62.763 un; motivo nº 1 DESACORDO COMERCIAL (60% dos itens). Divergência NF × físico −14% em unidades.

**Problema.** O registro não é confiável o bastante para decidir: motivo fragmentado quebra o Pareto, "-" some das somas sem aviso e a divergência de 14% não tem causa registrada.

**Meta (proposta, a validar com o Breno).** Em 30 dias: 0 linha com motivo/ofensor/destino fora da lista; 0 DESCARTE com destino VENDAS; 100% dos itens divergentes com motivo da divergência.

**Análise de causa (Ishikawa resumido, hipóteses).**
- Método: não há lista fechada nem regra de "o que lançar quando não sei".
- Material: a NF do cliente pode vir com quantidade diferente do físico (precisa confirmar com 30 casos).
- Máquina/sistema: planilha aceita qualquer texto; cabeçalho com espaços quebra o Controle Geral.
- Medida: "-" e vazio têm o mesmo uso.
- Mão de obra: 3 conferentes, sem padrão escrito (não é culpa, é falta de padrão).

5 Porquês (divergência −14%): por que diverge? NF ≠ físico → por quê? (hipótese) cliente devolve parcial ou NF errada → por que não sabemos? não há campo "motivo da divergência" → por quê? a planilha nunca pediu. **Causa provável:** falta de campo e regra. Confirmar lendo a OBSERVAÇÃO dos 316 itens divergentes.

**Contramedidas.** Ver quick win 1 abaixo, depois padrão de trabalho de 1 página.

**Acompanhamento.** % linhas válidas por semana; nº DESCARTE→VENDAS; % divergentes com motivo. Dono: líder da conferência (a definir).

## 3. Top 3 quick wins (baixo custo, até 1 semana, sem automação)
| # | O quê (ferramenta) | Onde | Ganho esperado | KPI | Quem faz |
|---|---|---|---|---|---|
| 1 | **Poka-yoke na planilha de devolução**: lista suspensa em MOTIVO, OFENSOR, CONDIÇÃO, DESTINO; regra que bloqueia DESCARTE + VENDAS; nova coluna "motivo da divergência" obrigatória quando recebido ≠ NF | controle_devolucao › DEVOLUÇÃO | Pareto confiável; fim do descarte indo a VENDAS | % linhas válidas (meta 100%) | 06 define listas; 01 faz o VBA/validação |
| 2 | **Regra de contagem do inventário**: vazio = não contado, 0 = não encontrado com Obs. obrigatória; recontagem substitui a anterior | Fichas de contagem e dashboard | Acurácia real, sem dupla contagem | % divergências com Obs.; acurácia "última contagem" | 07 escreve a regra; 04 ajusta o painel |
| 3 | **Contagem cega no recebimento**: QTDA RECEB. = contado no físico, sem olhar a NF; NF de correção vai em OBSERVAÇÕES | TRANSF › CONTROLE | Acurácia por NFT verdadeira (hoje otimista) | Divergências Michele × TRANSF (meta 0 sem registro) | 09 escreve o padrão; conferentes aplicam |

Critério de escolha: impacto alto em qualidade do dado, custo zero de investimento, reversível, não exige sistema novo. Todos são "eliminar a causa" (erro na origem) em vez de inspeção depois.

## 4. Matriz de priorização (primeira versão)
- **A. Quick wins:** os 3 acima.
- **B. Estruturais:** base única de recebimento (proposta da 09); endereçar rua Y e Lado B no WMS (08); de-para de motivo no Robô de KPIs (01).
- **C. Estratégicos:** VSM do ciclo do pedido (faturamento → entrega) quando houver dado de horário por etapa.
- **D. Obrigatórias:** bloquear DESCARTE → VENDAS (produto não conforme voltando ao estoque); validade na entrada de devolução (165 sem validade).

## 5. Pendências (o que falta para ir além do diagnóstico)
- Confirmar o processo prioritário e o problema que mais dói hoje.
- Ler a OBSERVAÇÃO dos 316 itens divergentes para confirmar ou derrubar a causa provável.
- Volume por turno e tempo de conferência por NFD (não existe hoje; coletar com folha de tempo por 5 dias).
- Custo unitário por SKU para valorizar perdas (ATERRO e faltas).
