# Mapa · Recebimento de produto (thread 09)

Levantamento de 23/10/2026. Complementa o [mapa da 08](../armazenagem/MAPA.md), que já tem colunas da TRANSF, 362 datas "20026", 8 #REF!, 132 paletes repetidos, 412 recebimentos antes do envio e enviado × recebido. Aqui só o que é novo pelo lado do recebimento.

Fontes (só leitura): `TRANSF. EG-GLP 2026.xlsx` (abas CONTROLE, ENVIO e **MP-ME GLP**), `recebimento_terceiros.xlsx`, `controle_de_entrada_michele.xlsx`, Vistoria de 21/10 (`saida/vistoria`), robôs Recebedor e Espelho (repo Analogffkt).

## 1. Três fontes de recebimento
| Fonte | Cobre | Período | Quem lança |
|---|---|---|---|
| TRANSF › CONTROLE DE TRANSF. EG X GLP | 1 linha por palete de PA vindo do EG (BRG) ou de terceiro via transferência | 01/07 a 20/10 | conferentes Johnata, Hebert, Lucas, Valdeci (95% das linhas) |
| TRANSF › MP-ME GLP | matéria-prima, embalagem e PI vindos do EG (aba que a 08 não mapeou) | 06/07 a 19/10 | idem |
| recebimento_terceiros › BASE | fornecedores externos: NF, empresa, transportadora, placa, chegada/saída, doca, lote, validade, conferente | 01/09 a 19/10 | Herbert, Johnata, Lucas |
| controle_de_entrada_michele (1 aba/mês) | toda NF que entra (transferência + fornecedor), com divergência e NF de correção | jan a 29/09 | Michele |

O controle da Michele parou de receber fornecedores em setembro, exatamente quando começou o recebimento_terceiros (01/09). Hoje não há uma base única de "tudo que entrou".

## 2. Robôs que já leem recebimento
- **Recebedor** (Analogffkt `recebedor.py`, dono 01): cargas, paletes, unidades e volumes do dia, EG→GLP + terceiros. Atenção: conta o dia pela **DATA do envio**, não pela DATA RECEBIDA; terceiros têm paletes estimados (unidades ÷ palete padrão) e excluem ME/MP; não lê a aba MP-ME GLP.
- **Espelho** (Analogffkt `espelho.py`): cópia da TRANSF sem macros para o Controle Geral, de hora em hora via Alfa.
- **Robô de KPIs** (processsupplydata `robos/kpis`): lead time e paletes por mês/turno/transportadora.
- **Controle_Geral** `server/ingest/recebimento.ts` (05): carga no MySQL.

## 3. Totais conferidos
**Transferências EG → GLP (CONTROLE, 01/07 a 20/10)**
| Mês (data de envio) | NFT | Paletes (linhas) | Unidades enviadas |
|---|---|---|---|
| Jul | 211 | 4.417 | 2.141.434 |
| Ago | 171 | 3.743 | 1.841.977 |
| Set | 105 | 2.100 | 1.050.368 |
| Out (até 20) | 80 | 1.675 | 922.524 |
| **Total** | **567** | **11.935** | **5.956.303** |

- Bate com a 08 (5.956.303 un). 488 NFT pela BRG, 81 por TERCEIRO; 566 carretas e 1 caminhão. Turnos: 2º 4.954 linhas, 1º 3.740, 3º 3.241.
- **Lead time limpo** (NFT com recebimento entre 0 e 30 dias após o envio, tratando "20026" como 2026 só na análise): 532 NFT, **86% no mesmo dia, 95% em até 1 dia**, máximo 4 dias.
- **Acurácia por NFT** (todas as linhas recebidas = enviadas): **96,4%**. 38 linhas em 20 NFT com diferença: falta 2.951 un, sobra 2.220 un. Maior falta: NFT 431036, cód. 76961, −1.620.
- **Pendentes de recebimento: 23 NFT, 314 linhas.** 13 NFT de 16 a 20/10 (146.515 un, provável atraso de lançamento) e **10 antigas** (06/07 a 07/10), entre elas 430894, 430895, 430896 (06/07), 431055 (16/07), 431428 (14/08, 17 paletes, 16.683 un).
- **MP-ME GLP:** 118 linhas, 65 NFT, enviado 36.875 × recebido 16.998; **97 linhas (82%) sem recebimento lançado**.

**Terceiros (recebimento_terceiros, 01/09 a 19/10)**
- 139 linhas reais (de 3.691 com fórmula), **67 NF**, **1.056.673 un** (set 632.826, out 423.847). Nutrisenior 102 linhas, WBM 22, mais 7 fornecedores.
- IM CREATINA 300G = 691.292 un (65% do volume).
- Permanência na doca (saída − chegada): mediana **11 min**, média 13 min, nenhuma acima de 4 h.
- Validade na chegada: mediana 532 dias; 2 lotes com menos de 180 dias e **1 já vencido** no recebimento.

**Controle de entrada (Michele, jan a set)**
- 1.705 NF, R$ 277,96 mi (transferências R$ 247,18 mi). 1.221 NF de transferência, 484 de fornecedores.
- 69 NF com divergência (4,0%), 64 delas de transferência; 47 com NF de correção. (A 08 contou 79; recontei célula a célula: 1.636 "NÃO(X)" e 69 "SIM(X)".) Texto típico: "cód. X recebemos no físico N, NF emitida com M".

## 4. Inconsistências (novas, além das da 08)
**Mudam número**
1. **Divergência da Michele não aparece na TRANSF.** Das 17 NFT com divergência física em jul–set que existem no CONTROLE, **13 têm DIF. = 0** (ex.: 431055, físico 1.120 × NF 560; 431820, físico 13.056). A QTDA RECEB. parece repetir a NF (ou a NF de correção), não o contado. A acurácia de 96% está otimista.
2. **Paletes do ENVIO ≠ paletes do CONTROLE** em 341 de 464 NF: ENVIO soma 10.292 paletes, CONTROLE tem 8.499 paletes distintos. ENVIO quase sempre traz 24 (lotação da carreta), e o número do PALETE no CONTROLE pula (NF com 18 paletes e número máximo 40).
3. **NF fora de uma das abas:** 99 NFT no CONTROLE sem linha no ENVIO (45 em julho) e 25 NF no ENVIO sem item no CONTROLE (ex.: 431341 e 431342, que a Michele marcou "sem saldo no sistema"). ENVIO tem 18 NF repetidas.
4. **4 NFT compostas** em texto ("431994/431995" e mais 3): robô que lê NFT como número descarta.
5. **MP-ME sem recebimento** (82% das linhas) e TP com "-", "0" e #N/A em 47 linhas.
6. **Recebedor conta pela data de envio:** carreta enviada às 23h e recebida no outro dia entra no dia errado (14% das NFT não são recebidas no mesmo dia).

**Atenção**
7. **Terceiros:** NF com várias notas na mesma célula ("21643 / 21644 / 21657", 71 linhas em texto); 9 linhas repetidas (NF+código+lote+qtde); QT DE PALETES vazia em 97 de 139; DOCA "N/R" em 17 e vazia em 13; 6 sem validade; 3 linhas com DESCRIÇÃO = 0 (cód. 77960 sem cadastro); conferente "LUCAS " com espaço.
8. **Michele:** nenhum fornecedor lançado depois de agosto (setembro só tem 7 NF, todas divergências); out–dez vazias; 5 divergências sem descrição; fornecedor escrito de jeitos diferentes (TRANSFERENCIA/TRANSFERNCIA, WBM/WBM ALIMENTOS, GROWLABEL/GROW LABEL).
9. **Lançamento do CONTROLE:** 13.716 células de TP e DESCRIÇÃO com #N/A (fórmula arrastada), 84 HORA SAIDA em texto, conferente "JANAINA"/"JANANA".

## 5. Próximos passos
1. **Breno, na original:** lançar ou baixar as 10 NFT antigas sem recebimento; na TRANSF, gravar em QTDA RECEB. o **contado no físico** (e a NF de correção em OBSERVAÇÕES), não o da NF; uma NFT por linha.
2. **Regra da 09:** uma base única de recebimento (transferência + MP-ME + terceiros) com chave NF+código+lote, data e hora de recebimento, contado, NF, diferença e motivo. Assumi que a Michele segue só como registro de divergência; se for para manter tudo lá, me avise.
3. **09 → 01:** Recebedor contar pela DATA RECEBIDA (com aviso quando vazia), ler a MP-ME, quebrar NF composta e listar pendentes > 2 dias.
4. **09 → 04:** painel de recebimento: cargas e paletes por dia/turno, pendentes por idade, acurácia por NFT, divergências Michele × TRANSF, permanência na doca e validade na chegada.
5. Indicadores novos: dock-to-stock (recebimento → STOCKENTRY, cruzando com a movimentação da 08), % NF com divergência por fornecedor/código, shelf life na entrada.
