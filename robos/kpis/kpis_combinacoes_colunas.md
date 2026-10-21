# KPIs por combinação de colunas — Filial GLP

Levantado em 20/10/2026 a partir dos cabeçalhos reais das planilhas em `/mnt/project-files` (somente leitura). Nenhum valor foi calculado aqui; é o catálogo do que dá para medir com o que existe.
Notação: `Planilha › Aba › Coluna`. ⚠ = coluna que falta para o KPI ficar completo.

---

## 1. Transferências EG → GLP
Fonte: `TRANSF. EG-GLP 2026.xlsx` › **CONTROLE DE TRANSF. EG X GLP** (PA, 1 linha por palete) e **MP-ME GLP** (mesmas 22 colunas) e **CONTROLE DE TRANSF - ENVIO** (1 linha por NF/carreta).

| KPI | Combinação de colunas | Fórmula |
|---|---|---|
| Acuracidade de recebimento (qtd) | QTD. ENVIADA + QTDA RECEB. | Σ QTDA RECEB. ÷ Σ QTD. ENVIADA |
| % paletes com divergência | DIF. + PALETE | nº linhas DIF. ≠ 0 ÷ nº linhas |
| Divergência por SKU/lote (Pareto) | CÓDIGO + DESCRIÇÃO + LOTE + DIF. | Σ \|DIF.\| por CÓDIGO, ordenado, % acumulado |
| % NF recebidas OK | NFT + STATUS | NF distintas com todas as linhas STATUS = OK ÷ NF distintas |
| Lead time de transferência (dias) | DATA + DATA RECEBIDA | média(DATA RECEBIDA − DATA) por NFT ⚠ sem hora de chegada, só em dias |
| Paletes por carreta | NFT/PLACA + PALETE | nº PALETE distintos por NFT (ou QTD PALETES da aba ENVIO) |
| Carretas por dia / turno | DATA + TURNO + PLACA + NFT | nº NFT distintas por DATA × TURNO |
| Distribuição de saída por hora | HORA SAIDA + TURNO | nº NFT por faixa horária |
| Volume transferido por transportadora / veículo | TRANSPORTADORA + VEICULO + QTD. ENVIADA | Σ QTD. ENVIADA por TRANSPORTADORA × VEICULO |
| Produtividade de expedidor / recebedor | RESPONSÁVEL / RESPONSÁVEL RECEB. + PALETE | nº paletes por responsável por dia |
| Valor transferido (R$) e R$ por carreta | aba ENVIO: N° NF + TOTAL R$ NF + DATA | Σ TOTAL R$ NF por mês; ÷ nº NF |
| Carro extra | aba ENVIO: SOLICITANTE CARRO EXTRA | nº NF com solicitante ≠ "N/A" ÷ nº NF |
| Conferência lacre | LACRE (CONTROLE) × LACRE (ENVIO) via NFT = N° NF | % NF com lacre igual nas duas abas |
| Conferência paletes NF × físico | ENVIO.QTD PALETES × nº PALETE no CONTROLE (por NF) | diferença por NF |

⚠ Faltam: hora de chegada no GLP, hora início/fim de descarga, capacidade da carreta (paletes) para taxa de ocupação do veículo.

## 2. Ocupação e armazenagem (WMS)
Fonte: `armazenagem_.xlsx` › **Capacidade** (9.920 posições, Lado A) + **base glp / base arm40 / base bloqueados** (15 colunas); `retenção_vaga.xlsx`; `inventário_ciclico_rua.xlsx`.

| KPI | Combinação de colunas | Fórmula |
|---|---|---|
| Taxa de ocupação | Capacidade: Status + Inoperante (marque X) | Ocupadas ÷ (Total − Inoperantes) |
| Ocupação por rua / nível / setor / tipo | Capacidade: Corredor + Nivel + Setor + Tipo + Ocupado | mesma taxa agrupada |
| Paletes fora do cadastro | bases: Alocado (Normalizado) × Capacidade: Codigo | nº Alocado sem correspondência |
| Paletes em posição inoperante | Alocado (Normalizado) × Codigo com Inoperante = X | contagem |
| Endereço com mais de 1 palete | Alocado (Normalizado) + Serial | endereços com nº Serial > 1 |
| Vagas por SKU (curva ABC de espaço) | Codigo do produto + Alocado (Normalizado) | nº endereços por SKU, % acumulado |
| Aging do palete (dias armazenado) | Data Requisição | hoje − Data Requisição; faixas 0–30/31–90/>90 |
| Shelf life / risco de vencimento | Data Validade + Quantidade + Codigo | Σ Quantidade com validade < hoje+90 d; FEFO |
| % estoque bloqueado | base bloqueados × base glp: Quantidade / Serial | paletes bloqueados ÷ paletes totais |
| Distância picking × pulmão | Posicao Baixa (Normalizada) × Alocado (Normalizado) | corredor/vaga de diferença (proxy de deslocamento) |
| Retenção CQ | retenção_vaga: Endereço + Palete + Ano | nº vagas retidas; % da capacidade |
| Acuracidade do inventário cíclico | inventário: TOTAL + DIVERGÊNCIA (+ ACURACIDADE) | 1 − DIVERGÊNCIA ÷ TOTAL por RUA/DATA |
| Ajustes de inventário | inventário: LIMPAR + DAR ENTRADA | Σ por rua e conferente |
| Cobertura do cíclico | inventário: DATA + RUA | ruas contadas no mês ÷ ruas cadastradas |

⚠ Faltam: base do Lado B (só número informado), rua Y no cadastro, data de entrada no endereço (Data Requisição é proxy).

## 3. Movimentações e produtividade (WMS)
Fonte: `movimentações.xlsx` › **GLP / ARM40 / Bloqueados** (15 colunas).

| KPI | Combinação de colunas | Fórmula |
|---|---|---|
| Movimentos por tipo | Movimentação + Quantidade | nº e Σ Quantidade por STOCKENTRY/STOCKOUT/… |
| Produtividade por operador | Usuário + Data criação | nº movimentos por usuário por hora/dia |
| Pico horário | Data criação (hora) | nº movimentos por hora do dia |
| Giro por endereço / SKU | Locação + Produto | nº movimentos por endereço e por SKU |
| Fluxo entre depósitos | Filial (GLP / ARM 40 / BLOQUEADO) + Serial | seriais que aparecem em mais de uma aba |
| Rastreabilidade de ordem | Ordem Bihands + Ordem Outro Sistema | % movimentos com as duas ordens preenchidas |

## 4. Recebimento (terceiros e entrada interna)
Fontes: `recebimento_terceiros.xlsx` › **BASE**; `controle_de_entrada_michele.xlsx` › abas mensais (JAN–DEZ).

| KPI | Combinação de colunas | Fórmula |
|---|---|---|
| Tempo de permanência do veículo (dock time) | HORÁRIO CHEGADA + HORÁRIO SAIDA | média(SAIDA − CHEGADA) por TRANSPORTADORA / DOCA |
| Ocupação de doca | DOCA + DATA DO RECEBIMENTO + horários | minutos ocupados ÷ minutos do turno |
| Volume recebido | NF + QUANTIDADE + QT DE PALETES + DATA | nº NF, Σ qtd e Σ paletes por dia/EMPRESA |
| Shelf life no recebimento | VALIDADE − DATA DO RECEBIMENTO | dias de vida remanescente por lote; % < limite |
| Produtividade do conferente | CONFERENTE + QT DE PALETES | paletes por conferente por dia |
| % NF com divergência na entrada | (entrada) DIVERGÊNCIA + NF | NF com "SIM(X)" ÷ NF |
| Valor com divergência | (entrada) DIVERGÊNCIA + VALOR + NUMERO NF CORREÇÃO | Σ VALOR das NF divergentes; % com NF de correção |
| Entrada por fornecedor | (entrada) FORNECEDOR + VALOR | Σ VALOR por fornecedor (TRANSFERENCIA × externo) |

⚠ DIVERGÊNCIA está como texto livre "SIM ( ) NÃO (X)"; FORNECEDOR tem grafias diferentes (TRANSFERENCIA / TRANSFERNCIA / com espaço). Precisa padronizar antes.

## 5. Expedição e ciclo do pedido (B2B / B2C)
Fonte: `expedição_geral.xlsx` › **BASE B2B / BASE B2C** (105 e 98 colunas, 1 linha por pedido) e **PROD B2B / PROD B2C** (1 linha por item da ordem de separação). Ligação: PEDIDO = Pedido.

| KPI | Combinação de colunas | Fórmula |
|---|---|---|
| Lead time pedido → faturamento | PED.EMISSAO + NF EMISSAO | média(dias) por canal (ORIGEM PV) |
| Lead time liberação → faturamento | DT.LIB.PED. + NF EMISSAO (ou XDTFAT) | média(dias) |
| Lead time faturamento → entrega | NF EMISSAO + DATA.ENTREGA.TRANSP | média(dias) por NOME.TRANSP e UF_ENTREGA |
| OTD — % entregue no prazo | DATA.ENTREGA.TRANSP + DT.SUGERIDA.ENTREGA.C5 (ou PRAZO_MEDIO) | entregas ≤ data sugerida ÷ entregas |
| Fill rate do pedido | QTD.PEDIDO + QTD.ENTREGUE (+ QTD.PENDENTE) | Σ QTD.ENTREGUE ÷ Σ QTD.PEDIDO |
| % bloqueio de estoque / crédito | QTD.BLOQ.EST, QTD.BLOQ.CRED, QTD.PEDIDO | Σ bloqueado ÷ Σ pedido |
| Aging da carteira | STATUS.PEDIDO + DIAS.CARTEIRA | pedidos não faturados por faixa de dias |
| Faturamento expedido | FAT.BRUTO / FAT.LIQ + NF EMISSAO | Σ por dia/mês, MARCA, Descri Segmento |
| Peso e volume expedidos | PESO BRUTO + VOLUME + DT.ROMANEIO | Σ por dia e transportadora |
| Frete sobre faturamento | FRETE + FAT.LIQ | Σ FRETE ÷ Σ FAT.LIQ por transportadora/UF |
| Mix por canal / UF | ORIGEM PV + UF_ENTREGA + PEDIDO | nº pedidos e % por canal e UF |
| Pedidos com agendamento | AGENDA ENTREGA? + AGENDAMENTO | % pedidos agendados; OTD separado |
| Acuracidade de separação | (PROD) Qtd Liberada + Qtd Apontada | Σ Apontada ÷ Σ Liberada |
| % conferência concluída | (PROD) Status + Ord. Separac | ordens concluídas ÷ ordens |
| Tempo liberação → apontamento | (PROD) Data Liberac + Dt Apontamet + Hr Apontamen | média(horas) por Tipo OS |
| Produtividade do conferente | (PROD) Conferente + ITEM + Qtd Apontada + Hr Apontamen | itens/hora por conferente |
| Linhas por pedido | (PROD) Pedido + ITEM | nº itens por pedido (B2B × B2C) |
| Separação por armazém | (PROD) Arm. + Qtd Apontada | Σ por armazém (01, 04, 10…) |

⚠ Faltam: placa/carreta, lacre, palete e turno do carregamento B2B/B2C (o controle de carretas só existe nas transferências); hora de saída do veículo da doca.

## 6. Devoluções, avarias e descarte
Fontes: `controle_devolucao.xlsx` › **DEVOLUÇÃO**; `avarias_vencidos.xlsx` › **BASE**; `arm40_unid.xlsx` › **BASE**.

| KPI | Combinação de colunas | Fórmula |
|---|---|---|
| Pareto de motivos de devolução | MOTIVO DA DEVOLUÇÃO + QUANTIDADE RECEBIDA | Σ qtd por motivo, % acumulado |
| Pareto de ofensores | OFENSOR (+ MOTIVO) | nº NF/NFD e Σ qtd por ofensor (TRANSPORTE, COMERCIAL…) |
| Clientes que mais devolvem | CLIENTE + NF/NFD | nº NFD distintas por cliente |
| Divergência NF × físico na devolução | QUANTIDADE NF + QUANTIDADE RECEBIDA | Σ (RECEBIDA − NF) ÷ Σ NF |
| % reaproveitamento × descarte | CONDIÇÃO + DESTINO DO PRODUTO + QUANTIDADE RECEBIDA | Σ qtd VENDAS ÷ Σ total; Σ ATERRO ÷ Σ total |
| Devoluções por conferente / dia | CONFERENTE + DATA CONFERÊNCIA | contagem |
| Validade na devolução | VALIDADE − DATA CONFERÊNCIA | % devolvido com < 90 d de vida |
| Avarias por motivo e ofensor | (avarias) MOTIVO + OFENSOR + QUANTIDADE + OBS | Σ qtd por motivo/ofensor |
| Vencidos | (avarias) VALIDADE + DATA + QUANTIDADE | Σ qtd com VALIDADE < DATA |
| SKUs mais avariados | (avarias) CÓDIGO + DESCRIÇÃO + QUANTIDADE | ranking |
| Saldo transferido após avaria | (avarias) TRANSF SALDO | % linhas OK |
| Avaria ÷ volume movimentado | (avarias) Σ QUANTIDADE ÷ (movimentações) Σ Quantidade STOCKOUT | ppm por SKU |
| Saldo unitário ARM40 | (arm40_unid) CÓDIGO + LOTE + VALIDADE + QUANTIDADE + CAIXA | Σ por SKU; vencendo em 90 d |

⚠ Faltam: valor R$ por item (não há custo unitário em nenhuma planilha), então perdas só em unidades. OFENSOR/MOTIVO em avarias vêm com "-" e espaços em várias linhas.

## 7. Saldo por armazém e saldo fantasma
Fonte: `TRANSF. EG-GLP 2026.xlsx` › **CODIGOS** (ERP, snapshot de 12/01/2026: CODIGO, TP, GRUPO, DESCRICAO, U.M., FL, ARMZ, SALDO EM ESTOQUE, Requisitar) × bases WMS.

| KPI | Combinação de colunas | Fórmula |
|---|---|---|
| Saldo por armazém (01, 10, 40) | CODIGOS: ARMZ + FL + SALDO EM ESTOQUE | Σ saldo por ARMZ e TP/GRUPO |
| Saldo fantasma (ERP × WMS) | CODIGOS.CODIGO + SALDO (ARMZ 01) × base glp: Codigo do produto + Σ Quantidade | ERP − WMS por SKU; nº SKUs com diferença ≠ 0 |
| Saldo fantasma ARM40 | CODIGOS ARMZ 40 × base arm40 + arm40_unid.QUANTIDADE | idem |
| SKUs sem saldo | SALDO EM ESTOQUE = 0 | nº e % de códigos ativos zerados |
| Necessidade de reposição | Requisitar + SALDO EM ESTOQUE | Σ Requisitar por GRUPO |

⚠ O CODIGOS é de 12/01/2026 e o WMS é de 20/10/2026: o saldo fantasma só vale com os dois extraídos no mesmo dia. Pedir um saldo ERP atual.

## 8. Marketing e condições ambientais
| KPI | Combinação de colunas | Fórmula |
|---|---|---|
| Estoque de marketing por categoria/marca | `controle_estoque_marketing_oficial` › Mk-Mkt e MR: Categoria + Marca + Quantidade | Σ qtd |
| Endereços usados por marketing | Endereço Prat. × armazenagem Capacidade.Codigo | nº vagas ocupadas por MK/MR |
| Itens sem cadastro | CODIGO × Catálogo.Código | nº códigos fora do catálogo |
| % medições fora da faixa | `relatório_de_condições_ambientais` › Temperatura (°C) + Umidade Relativa (%) + Rua + Local | medições fora do limite ÷ total |
| Pior ponto do galpão | Ponto de Medição (Rua/Local) + Temperatura | máx. e média por rua |

⚠ Faltam: faixa-limite de temperatura/umidade (coluna Status vazia nas primeiras linhas); temperatura vem como texto "13°C".

---

## Cruzamentos entre planilhas (chaves)
| Chave | Liga | Para quê |
|---|---|---|
| NFT = N° NF | CONTROLE × ENVIO (transferências) | lacre, paletes e R$ por carreta |
| NF / NFT | controle_de_entrada (FORNECEDOR = TRANSFERENCIA) × CONTROLE DE TRANSF. | divergência registrada nos dois lados |
| Codigo do produto / CÓDIGO / Produto | WMS × ERP × devolução × avarias × expedição | saldo fantasma, ppm de avaria, giro |
| Serial | bases WMS × movimentações | histórico do palete |
| Alocado (Normalizado) / Locação / Endereço | WMS × Capacidade × retenção × marketing | ocupação real por uso |
| PEDIDO = Pedido | BASE B2x × PROD B2x | ciclo completo do pedido |
| LOTE | transferências × recebimento × devolução × avarias | rastreio do lote ponta a ponta |
