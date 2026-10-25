# Mapa · Devolução e logística reversa (thread 06)

Levantamento de 22/10/2026. Fontes: cópias em `/mnt/project-files` (só leitura), repositórios processsupplydata, Controle_Geral, Exx e Analogffkt, e a Vistoria de 21/10.
Obs.: a cópia de `controle_devolucao.xlsx` da pasta é anterior ao filtro de data que o Breno montou hoje (J2/L2); os números abaixo são dessa cópia.

## 1. Processo (como está hoje)
1. Chega a NFD do cliente → conferente (ELAINE, VALDECI, LUCAS) lança na aba **DEVOLUÇÃO** item a item: NF, motivo, ofensor, SKU, lote, validade, qtd NF × qtd recebida.
2. Classifica **CONDIÇÃO** (BOM / DESCARTE) e **DESTINO** (VENDAS = volta ao estoque, ATERRO = descarte, ARM40 = armazém 40).
3. Avarias e vencidos internos (não ligados a NFD) vão para `avarias_vencidos.xlsx` › **BASE**, com transferência de saldo (TRANSF SALDO = OK).
4. As duas planilhas sobem para o painel Controle Geral (robôs Alfa/Baratheon) e entram no relatório diário Guio e no Robô de KPIs.

## 2. Planilhas e colunas-chave
| Planilha › aba | Linhas reais | Colunas-chave |
|---|---|---|
| controle_devolucao › DEVOLUÇÃO (cabeçalho linha 4, dados B5:Q2079) | 2.075 itens · 406 NF/NFD · 417 CD/ANO | B CD/ANO · C NF/NFD · D MOTIVO · E OFENSOR · F CLIENTE · G CÓDIGO · H DESCRIÇÃO (XLOOKUP) · I LOTE · J VALIDADE · K QTD NF · **L QTD RECEBIDA** · **M CONDIÇÃO** · N OBSERVAÇÃO · **O DESTINO** · **P DATA CONFERÊNCIA** · Q CONFERENTE |
| controle_devolucao › Dashboard Executivo | 8 KPIs | B6 registros, E6 notas, H6 clientes, K6 período, B8 Σ recebida, E8/H8/K8 por destino |
| controle_devolucao › Dados_Graf | estática | valores digitados (maio), sem fórmula |
| controle_devolucao › Produtos | 54.890 | cadastro SB1 (907 linhas duplicadas) |
| avarias_vencidos › BASE | 313 de 1.909 | CÓDIGO · LOTE · VALIDADE · QUANTIDADE · DATA · OFENSOR · MOTIVO · TRANSF SALDO · OBS (tipo da avaria) |
| avarias_vencidos › INDICADORES / DASHBOARD | — | período B3:D3 (01/08 a 28/09) com COUNTIFS/SUMIFS |

Totais conferidos (DEVOLUÇÃO, jun a out/2026): Σ QTD NF = 82.261 · Σ QTD RECEBIDA = 77.926 un · VENDAS 73.763 (94,7%) · ATERRO 3.217 (4,1%) · ARM40 837 (1,1%, somando a grafia "ARMA.40") · "-" 109. Ofensor: COMERCIAL 62.763 · LOGÍSTICA 9.029 · TRANSPORTE 3.826 · FISCAL 1.236 · QUALIDADE 1.068. Motivo nº 1: DESACORDO COMERCIAL (1.253 itens, 60%). Nenhuma linha inteira duplicada.
Avarias (19/08 a 16/10/2026, mais 1 data em 2027*): 313 ocorrências, 3.565 un; OBS: VENCIDO 164, AMASSADO 78, FURADO 28.

## 3. Robôs e código que já tocam devolução
| Onde | O que faz | Dono |
|---|---|---|
| processsupplydata `robos/kpis/robo_kpis.py` › `kpis_devolucoes` | NFDs, % VENDAS/ATERRO, divergência NF × físico, Pareto motivo/ofensor/cliente, por mês; avarias por tipo/motivo/ofensor/SKU | 01 |
| processsupplydata `robos/vistoria` | aponta datas inválidas e texto em coluna de data | 01 |
| Analogffkt `relatorio_geral.py` (Guio) › `devolucao()` e `avarias()` | relatório do dia anterior, alerta de alta de avarias 30 d | 01 |
| Analogffkt `upload.py` / Baratheon | envia as planilhas ao painel (`--so devolucao`) | 01 |
| Controle_Geral `server/ingest/devolucaoAvarias.ts` | grava no MySQL: devolução acumulada por CD/ANO + NF/NFD; avarias substitui por dia | 05 |
| Controle_Geral `server/kpis/devolucaoAvarias.ts` + `dashboard.html` | abas Devolução, Devolução × pedidos B2B (índice por cliente), Avarias, Conferentes | 05/04 |
| Exx `webapp/` e `src/` | versão antiga do mesmo painel (substituída pelo Controle_Geral) | — |

Não há VBA de devolução nos repositórios.

## 4. Problemas encontrados
**Erros que mudam número**
1. **41 itens com DATA CONFERÊNCIA 05/10/2027** (linhas 1787–1834; NF 252668, 259580, 2669875). Quase certo 05/10/2026. Esticam o período até 2027 e quebram filtro por data.
2. **Dashboard B6 conta só até a linha 1844** (`COUNTA(B5:B1844)`): ficam de fora 235 itens. Os demais KPIs usam até 11644 e K6 até 11844: intervalos misturados. Sugestão: tabela estruturada ou intervalo único (ex.: 5:20000).
3. **Destino com grafias diferentes**: "ARMA.40" (12 un) fica fora de K8 (que usa "ARM40" exato). "BOM " e "bom" em CONDIÇÃO.
4. **Motivo duplicado por digitação**: SINISTRO- ROUBO × SINISTRO - ROUBO; AVARIA DE TRANSPÓRTE; "DECURSO DE PRAZO " com espaço; VENCIMENTO × VENCIMENTO PROXIMO × VENCIDOS × PEDIDO VENCIDO. Pareto de motivo sai fragmentado.
5. **NF digitada com dígito a menos/a mais**: o mesmo CD/ANO aparece com duas NFs (930/26: 1417898 × 141789; 1094/26: 11314 × 1314; 977/26: 1304948 × 1304848; 916/26 usa fórmula `=$C$983`). 10 NFs aparecem em mais de um CD/ANO.
6. **"-" no lugar de vazio, com espaços**: 240 em QTD NF (+5 vazias), 70 em QTD RECEBIDA, 99 em DESTINO, 165 em VALIDADE. Ficam fora das somas sem aviso.

**Atenção**
7. Divergência NF × físico: em 1.782 itens com as duas quantidades, NF 81.320 × recebido 69.757 (−14%); 316 itens divergem.
8. 2 itens CONDIÇÃO = DESCARTE com DESTINO = VENDAS; 1 BOM sem destino.
9. Validade: 2 datas absurdas (anos 2127 e 2037, linhas 1452 e 1674); 203 itens já vencidos na conferência (coerente com motivos de vencimento).
10. 13 itens "NÃO CADASTRADO" e 6 sem código.
11. Dados_Graf é estático (maio, motivo STOCKOUT e destino ARMAZ.40 que nem existem na base): gráficos que usem essa aba estão desatualizados.
12. avarias_vencidos: OFENSOR e MOTIVO vazios ou "-" em 85–90% das linhas; Operador × OPERADOR, Manuseio × MANUSEIO; 1 DATA em 24/08/2027 (linha 42); 29 PRODUTO NÃO CADASTRADO; 1.596 linhas só com fórmula.
13. Controle_Geral lê a coluna "QUANTIDADE    NF" pelo nome com 4 espaços: se alguém corrigir o cabeçalho, a coluna some do painel sem erro. E não importa VALIDADE nem OBSERVAÇÃO.

## 5. Próximos passos (06 é dona; peças pedidas às threads)
1. **Breno, na original:** corrigir as 41 datas 2027 → 2026, "ARMA.40" → ARM40, as NFs do item 5 e o intervalo de B6. Posso entregar uma lista linha a linha para corrigir.
2. **Padronizar listas**: lista fechada de MOTIVO (≈15), OFENSOR, CONDIÇÃO, DESTINO como validação de dados na planilha; mapa de-para para o histórico.
3. **06 → 01**: regra de limpeza de devolução no Robô de KPIs/Guio (trim, maiúsculas, de-para de motivo, data futura vira inconsistência).
4. **06 → 04**: novo Dashboard de Devolução (Excel/HTML) com filtro de período em tabela estruturada, Pareto motivo/ofensor, destino, NF × físico, tempo até conferência.
5. **06 → 05**: no Controle_Geral, achar coluna por nome normalizado (sem espaços duplos) e importar VALIDADE/OBSERVAÇÃO.
6. Indicadores novos da reversa: % reaproveitamento, perdas (ATERRO) por ofensor, índice de devolução por cliente, SKU × lote recorrente, avaria ppm sobre movimentação.

\* linha 42 com DATA 24/08/2027 (provável 24/08/2026).
