# Mapa · Armazenagem e movimentação (thread 08)

> **23/10/2026:** recebimento (TRANSF. EG-GLP lado GLP, terceiros, controle_de_entrada_michele) passou para a thread 09 · Recebimento. Os itens 1–5 e 11 da seção 6 e os passos 1 (TRANSF) e 3 da seção 7 ficam como referência para a 09.

Levantamento de 22/10/2026. Fontes: cópias na pasta do projeto (só leitura) de `armazenagem_.xlsx`, `movimentações.xlsx`, `arm40_unid.xlsx`, `controle_estoque_marketing_oficial.xlsx`, `controle_de_entrada_michele.xlsx`, `TRANSF. EG-GLP 2026.xlsx` e `retenção_vaga.xlsx`; painel `saida/mapa_ocupacao`; Vistoria de 21/10 (`saida/vistoria`); repositórios processsupplydata, Controle_Geral, Analogffkt e Exx.

## 1. Fluxo físico e de dados
1. **Transferência EG → GLP:** carreta sai do EG com NFT, lacre e paletes; a GLP confere e lança DATA RECEBIDA / QTDA RECEB. na `TRANSF. EG-GLP` (aba CONTROLE). Fornecedores externos entram no `controle_de_entrada_michele` (uma aba por mês).
2. **Guarda:** cada palete guardado vira STOCKENTRY no Bihands; troca de posição = par TRANSFERLOCATION_OUT/ENTRY; saída = STOCKOUT.
3. **Foto do estoque:** o robô Badarasxmen baixa Posições Ocupadas (GLP, ARM 40, Bloqueados) do Bihands e cola nas bases da `armazenagem_`; o robô de downloads baixa a Movimentação dos últimos 60 dias. Baratheon envia tudo ao Controle Geral.
4. **ARM40 em unidades** (caixas de amostra fracionadas) e **estoque de marketing** (brindes, vestuário) são controles manuais à parte, fora do WMS.

## 2. Planilhas e colunas-chave
| Fonte | Linhas reais | Colunas-chave |
|---|---|---|
| armazenagem_ › Capacidade | 9.920 posições (1 por endereço) | Corredor · Vaga · Nivel · Codigo (ex. A0101) · Tipo · Ocupado · Status · Inoperante (X) |
| armazenagem_ › base glp / base arm40 / base bloqueados | 7.134 / 33 / 56 paletes | 15 colunas; "Alocado (Normalizado)" = endereço, "Serial" = palete |
| movimentações › GLP / ARM40 / Bloqueados | 16.435 / 278 / 185 | Data criação (texto "dd/mm/aaaa, hh:mm:ss") · Produto ("cód - descrição") · Quantidade (com sinal) · Locação · Lote · Movimentação · Usuário · Serial |
| arm40_unid › BASE (cabeçalho na linha 4) | 167 linhas, 87 caixas | CÓDIGO · DESCRIÇÃO · LOTE · VALIDADE · QUANTIDADE · DATA · CAIXA · OBS |
| controle_estoque_marketing › Mk - Mkt | 979 | Data entrada · CODIGO (MK…) · Categoria · Quantidade · Endereço Prat. · NF |
| controle_estoque_marketing › MR | 357 | igual + N° do palete · N° Caixa · Observação |
| TRANSF › CONTROLE DE TRANSF. EG X GLP | 11.936 paletes (de 46.519 linhas lidas) | DATA · CÓDIGO · QTD. ENVIADA · LOTE · PALETE · LACRE · NFT · DATA RECEBIDA · QTDA RECEB. · DIF. · STATUS |
| TRANSF › ENVIO | 508 NF | ORIGEM · DESTINO · N° NF · TOTAL R$ NF · QTD PALETES |
| controle_de_entrada_michele (12 abas, cabeçalho na linha 3) | 1.705 NF | DATA · NF · FORNECEDOR · DIVERGÊNCIA ("SIM(X)/NÃO(X)") · QUAL DIVERGÊNCIA · VALOR |
| retenção_vaga | 65 endereços, 839 paletes | Endereço (todos rua Z) · Palete · Ano |

## 3. Fórmulas em uso (Controle Geral)
| Indicador | Fórmula | Onde |
|---|---|---|
| Taxa de ocupação | ocupadas operantes ÷ (posições − inoperantes) | `server/kpis/armazenagem.ts` |
| Ocupação por corredor e por origem (GLP/ARM40/Bloq.) | mesma, cruzando capacidade × estoque.alocado | idem |
| ABC de estoque | acumulado ≤ 80% A, ≤ 95% B, resto C | idem |
| Giro aproximado | Σ STOCKOUT do período ÷ estoque atual (por produto) | idem |
| Cadência do operador | mediana do intervalo entre movimentos do mesmo usuário no dia (corta > 2 h) | `kpis/movimentacao.ts` |
| Palete padrão (estimativa) | quantidade mais frequente por palete do produto (mín. de amostras) | `kpis/paletes.ts` |
| Mapa do marketing | Σ quantidade e SKUs por Endereço Prat. (só ocupados, sem layout) | `kpis/mapaEstoqueMarketing.ts` |
| Transferências | paletes, NFT, lead time recebida − envio, por mês/turno/transportadora | robô `robos/kpis/robo_kpis.py` (linhas 157–240) |

## 4. Totais conferidos
- **Ocupação (WMS, 20/10, só Lado A):** 9.920 posições, 1.054 inoperantes, 8.866 operantes, **7.135 ocupadas (80,5%)**. Lado B (4.061 ocupadas / 4.472 operantes) vem do mapa, sem base.
- **Movimentações GLP (21/08 a 19/10, 44 dias):** entradas 6.631 movimentos / 4.100.237 un; saídas 6.690 / 14.744.598 un; transferências internas 1.557 pares (958.811 un, OUT = ENTRY, fecha). 289 SKUs, 9 usuários, 0 duplicados. ARM40: 278 movimentos, 66 SKUs. Bloqueados: 185 movimentos, 17 SKUs.
- **ARM40 em unidades:** 167 linhas, 1.062 caixas/un, 70 SKUs, 87 caixas físicas; **97 linhas vencem até 21/12/2026**, nenhuma vencida.
- **Marketing:** Mk - Mkt 979 linhas, 165.121 un, 840 SKUs, 169 endereços (ruas A–E e Z), entradas de 14/09 a 13/10. MR 357 linhas, 6.792 un, 180 SKUs, 13 endereços, todos na **rua Y**.
- **Transferências EG → GLP (01/07 a 20/10):** 11.936 paletes, 567 NFT; enviado 5.956.303 un × recebido 5.778.245 un; 315 paletes sem recebimento lançado (STATUS FALTA 332); 37 paletes com diferença (falta 2.951, sobra 2.220). ENVIO: 508 NF, R$ 107.319.161,43.
- **Entrada de fornecedores (jan–set):** 1.705 NF, 79 com divergência (4,6%), R$ 277,9 mi.

## 5. Código que já toca armazenagem
| Onde | O que faz | Dono |
|---|---|---|
| Analogffkt `rotinas/posicoes_*.py`, `movimentacao_*.py`, `robo.py` | baixa posições e movimentações do Bihands (GLP, ARM40, Bloqueados) | 01 |
| Analogffkt Badarasxmen, Espelho, Recebedor, Analista | atualiza armazenagem_, copia a TRANSF, recebido do dia, giro e vencimento | 01 |
| processsupplydata `robos/kpis/robo_kpis.py` | KPIs de transferência, armazenagem, movimentação, ARM40 e marketing | 01 |
| processsupplydata `robos/vistoria` | auditoria das planilhas (erros abaixo) | 01 |
| Controle_Geral `server/ingest/{armazenagem,movimentacao,arm40Unidades,estoqueMarketing,recebimento}.ts` | carga no MySQL | 05 |
| Controle_Geral `server/kpis/{armazenagem,mapaArmazenagem,movimentacao,buscarMovimentacao,buscarProduto,arm40Unidades,estoqueMarketing,mapaEstoqueMarketing,paletes,digitalTwin}.ts` | KPIs, busca, mapas e gêmeo digital | 05 |
| `saida/mapa_ocupacao` (`gerar_mapa_ocupacao.py`) | painel Mapa do Galpão + Ocupação | 02/04 |
| `laboratorio/dev/galpao_3d` | galpão 3D | 05 |
| Exx `src/kpis.py`, `cube.py` | versão antiga do painel estático | — |

## 6. Problemas encontrados
**Erros que mudam número**
1. **TRANSF: 362 datas com ano "20026"** (01 a 04/09: 34, 84, 116, 127 linhas). Ficam fora de qualquer filtro por mês; o Recebedor descarta. Corrigir na original.
2. **TRANSF: 8 linhas com #REF! em DIF. e STATUS** (linhas 4348, 4368–4371 da NFT 431237; 6331 NFT 431433; 6899 NFT 431493; 7148 NFT 431514). Em todas enviado = recebido, então a diferença real é 0; só a fórmula quebrou. Mais 2 #VALUE! em DIF./STATUS.
3. **TRANSF: 132 paletes repetidos** (NFT+PALETE+CÓDIGO+LOTE; 129 linhas idênticas). Somam em dobro paletes e unidades.
4. **TRANSF: 412 recebimentos com data anterior ao envio e 20 com data futura** (> 22/10): DATA RECEBIDA arrastada. Quebra o lead time.
5. **TRANSF: Σ DIF. = −174.332** não fecha com enviado − recebido (178.058): DIF. tem 15 células não numéricas e linhas sem recebimento.
6. **Movimentação ≠ saldo:** no GLP, saídas (14,7 mi un) são 3,6× as entradas (4,1 mi) porque a janela de 60 dias não traz o saldo inicial. Não serve para reconstruir estoque sem a foto da armazenagem_.

**Atenção**
7. **Lado B do galpão sem base no WMS** e **rua Y fora do cadastro**: 56 paletes GLP na rua Y, e todo o MR de marketing (357 linhas) mora na rua Y. 70 paletes fora de posição (56 Y, 13 CHÃO, 1 TESTE-POSICAO).
8. **Locações fora do padrão nas movimentações:** "CHAO A/B" 475 movimentos, "CHAO B/C" 94, endereços com sufixo "OLD" (I1701OLD etc.). Paletes no chão giram muito sem posição.
9. **Marketing:** 23 linhas duplicadas na Mk - Mkt e 35 código+endereço repetidos; 2 sem quantidade; 3 sem endereço; 4 códigos fora do catálogo; catálogo com 96 códigos repetidos; NF sempre "ESTOQUE" na Mk - Mkt (sem rastreio de nota); MR com data "14/072026" (3 linhas) e 1 quantidade ≤ 0. Endereços do marketing (A0101…) usam o mesmo padrão do WMS, mas são prateleiras: risco de confusão no cruzamento.
10. **ARM40 unidades:** 1 data "10/09/2027" (deveria ser 2026), 1 linha duplicada, 9 códigos sem cadastro na aba Produtos (que tem 45 códigos repetidos), 1.725 linhas vazias formatadas.
11. **Entrada (Michele):** setembro tem só 7 NF, todas com divergência (parece que só divergência foi lançada); out–dez vazias; FORNECEDOR "TRANSFERENCIA" × "TRANSFERNCIA" (53); 14 linhas duplicadas; VALOR em texto em 10 células.
12. **Peso dos arquivos:** TRANSF com ~34,6 mil linhas só de fórmula e ~1 mi de linhas "usadas" vazias (CODIGOS e CONTROLE); 49.416 fórmulas de coluna inteira. Deixa o arquivo de 14 MB lento.
13. **Retenção (CQ):** 65 endereços na rua Z com 839 paletes, 34 de 2025 e 2 de 2022–2023; 4 endereços repetidos. Vaga presa há mais de 1 ano.

## 7. Próximos passos (08 é dona; peças pedidas às threads)
1. **Breno, na original:** trocar "20026" por "2026" (01–04/09), refazer DIF./STATUS das 8 linhas com #REF!, tirar os 132 repetidos e revisar as DATA RECEBIDA arrastadas. Na ARM40, 10/09/2027 → 2026.
2. **Regras da 08:** endereço do marketing com prefixo próprio (ex. MKT-A0101) ou coluna "área"; palete no chão só com locação CHÃO + rua; retenção CQ com data de entrada e prazo.
3. **08 → 01:** no Robô de KPIs, tratar ano de 5 dígitos como inconsistência listada (não descartar calado), deduplicar NFT+PALETE+CÓDIGO+LOTE e alertar recebimento antes do envio.
4. **08 → 02:** base do Lado B e cadastro da rua Y (posições, níveis, quem ocupa: GLP ou marketing MR).
5. **08 → 04:** painel de armazenagem único: ocupação A+B, paletes fora de posição, vencimento ARM40 (≤ 60 dias), giro ABC, transferências pendentes de recebimento e retenção CQ por idade.
6. Indicadores novos: dias de cobertura por SKU, idade do palete na posição, % de movimentos em CHÃO, acurácia da transferência (recebido = enviado por NFT), lead time EG → GLP limpo.
