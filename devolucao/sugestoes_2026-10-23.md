# Sugestões · Controle de Devoluções (planilha, processo e visual)
23/10/2026 · thread 06. Base: [análise de 23/10](analise_2026-10-23.md) e [diagnóstico da 10](../melhoria/diagnostico_2026-10-23.md). Fórmulas em Excel português.

## Prioridade
| # | O quê | Esforço | Ganho |
|---|---|---|---|
| 1 | Listas suspensas + travas na aba DEVOLUÇÃO (item A) | 1 h | Pareto confiável; fim do "-" e do ARMA.40 |
| 2 | Bloquear DESCARTE → VENDAS (A4) | 5 min | Produto ruim não volta ao estoque |
| 3 | `=HOJE()` em L2 e K6 ligado ao filtro (A7) | 2 min | Cartões sempre até hoje |
| 4 | Cartões E6/H6 compatíveis com qualquer Excel (A8) | 10 min | Fim do 0 silencioso fora do 365 |
| 5 | Coluna "motivo da divergência" (B1) | 15 min | Explica os −14% NF × físico |
| 6 | Novo layout do dashboard (C) | com a 04 | Leitura em 10 segundos pela liderança |

## A. Estrutura da planilha
1. **Aba LISTAS** (nova, oculta) com 4 colunas: MOTIVO, OFENSOR, CONDIÇÃO, DESTINO. Em DEVOLUÇÃO › Dados › Validação de dados › Lista apontando para elas, com "Mostrar alerta de erro = Parar".
   - **MOTIVO (18):** DESACORDO COMERCIAL · ACORDO COMERCIAL · ACORDO COMERCIAL - VENCIDOS · DECURSO DE PRAZO · VALIDADE CURTA · VENCIMENTO PRÓXIMO · VENCIDO · ERRO DE SEPARAÇÃO · ERRO DE EXPEDIÇÃO · INVERSÃO · FALTA · AVARIA DE TRANSPORTE · EXTRAVIO · SINISTRO - ROUBO · DIVERGÊNCIA FISCAL · DUPLICIDADE/SOBRAS · NO SHOW · TROCA SAC.
   - De-para do histórico: VENCIDOS, VENCIMENTO, PEDIDO VENCIDO → VENCIDO; SINISTRO- ROUBO → SINISTRO - ROUBO; AVARIA DE TRANSPÓRTE → AVARIA DE TRANSPORTE; DEVOLUÇÃO FALTA → FALTA; "DECURSO DE PRAZO " → sem espaço.
   - **OFENSOR:** COMERCIAL · LOGÍSTICA · TRANSPORTE · QUALIDADE · FISCAL. **CONDIÇÃO:** BOM · DESCARTE. **DESTINO:** VENDAS · ATERRO · ARM40.
2. **Vazio no lugar de "-"**. Quantidade, validade e destino ficam em branco quando não houver. Validação de número inteiro ≥ 0 em K e L impede texto.
3. **Datas com trava**: P (DATA CONFERÊNCIA) entre 01/01/2026 e `=HOJE()`; J (VALIDADE) entre `=P5-730` e `=P5+1825`. Isso teria barrado o 2027, o 2127 e o 2037.
4. **DESCARTE → VENDAS bloqueado**: validação personalizada em O5 → `=NÃO(E(M5="DESCARTE";O5="VENDAS"))`.
5. **Campos obrigatórios** por formatação condicional (fundo vermelho claro) em B:G, L, M, O, P quando a linha tem NF e a célula está vazia: `=E($C5<>"";B5="")`.
6. **Tabela do Excel** (Ctrl+T) na base: os cartões passam a usar `Tabela1[QUANTIDADE RECEBIDA]` e crescem sozinhos, sem intervalos de 1844 ou 11844. Proteger a coluna H (fórmula da descrição) e o cabeçalho.
7. **Filtro de período**: L2 = `=HOJE()`. K6 = `=TEXTO($J$2;"dd/mm/aaaa")&" a "&TEXTO($L$2;"dd/mm/aaaa")`.
8. **Excel 365**: ÚNICO/FILTRO viram 0 em Excel 2016/2019. Troque E6 por (funciona em todos):
   `=SOMARPRODUTO((B5:B3000<>"")*(P5:P3000>=$J$2)*(P5:P3000<=$L$2)/(CONT.SES(B5:B3000;B5:B3000&"";P5:P3000;">="&$J$2;P5:P3000;"<="&$L$2)+((B5:B3000="")+(P5:P3000<$J$2)+(P5:P3000>$L$2)>0)))`
   Para H6, a mesma fórmula com F no lugar de B. Use um intervalo até 3000 (ou a Tabela) para não ficar lento.
9. **Nomes de cliente**: aplicar `ARRUMAR` (ou validação) para tirar o espaço do fim. Hoje 2 clientes contam em dobro.
10. **Não renomear o cabeçalho "QUANTIDADE    NF"** antes de avisar a 05: o Controle Geral lê esse nome com os 4 espaços.
11. **Dados_Graf**: apagar ou trocar por fórmulas; hoje é estática (maio) e mostra motivo e destino que nem existem.

## B. Processo
1. **Motivo da divergência** (nova coluna R): obrigatória quando QTD RECEBIDA ≠ QTD NF. Lista: NF ERRADA · DEVOLUÇÃO PARCIAL · FALTA FÍSICA · SOBRA · OUTRO. É a contramedida do A3 da 10 para os 333 itens divergentes (−14,4% em unidades, 01/06 a 22/10).
2. **Contagem cega**: o conferente conta o físico antes de ver a QTD NF. Evita copiar a NF no recebido.
3. **Padrão de 1 página** na bancada: o que lançar quando não sabe (deixar vazio e marcar OBS), quando é DESCARTE, para onde vai cada destino. Os 3 conferentes assinam.
4. **Foto obrigatória no DESCARTE** (pasta por NFD): evidência para cobrar transporte e qualidade.
5. **Nova coluna DATA DE CHEGADA**: com a DATA CONFERÊNCIA dá o tempo de fila da devolução, hoje invisível.
6. **Reunião semanal de 15 min com o Comercial**: o ofensor COMERCIAL responde por 82% das unidades e DESACORDO COMERCIAL por 61% dos itens (01/06 a 22/10). Levar o Pareto da semana e o top 5 clientes.
7. **Custo unitário por SKU** (pedir ao financeiro): transforma ATERRO e faltas em R$.
8. Medir por 30 dias (meta da 10): 100% das linhas dentro da lista, 0 DESCARTE → VENDAS e 100% dos itens divergentes com motivo.

## C. Visual e layout do dashboard
**Tema proposto: #39 Teal Executivo** (Poppins + Lato, fundo `#F2F8F8`, principal `#0F766E`, destaque `#E11D48`). Modo claro, que é bom para imprimir e projetar. A cor carrega o significado: teal = reaproveitado (VENDAS e BOM), vermelho = perda (ATERRO e DESCARTE), cinza = ARM40 e sem destino. Assumi esse em vez do Orion: a devolução fala de perda e reaproveitamento, e duas cores com sentido fixo leem mais rápido que um tema neon.

Esboço (uma tela, 16:9):
```
┌──────────────────────────────────────────────────────────────────────┐
│ CONTROLE DE DEVOLUÇÕES        Período [01/06/26] a [=HOJE()]  Ofensor▾│
├──────────┬──────────┬──────────┬──────────┬──────────┬───────────────┤
│ Itens    │ NFDs     │ Unidades │ % Reapro-│ % Aterro │ NF × físico   │
│ 2.124    │ 430      │ 84.269   │ veitado  │ 3,8%     │ −14,4%        │
│          │          │          │ 95,1%    │  (verm.) │ 333 itens     │
├──────────┴──────────┴─────────┬┴──────────┴──────────┴───────────────┤
│ Pareto de motivos             │ Unidades por ofensor                 │
│ barras horizontais + % acum.  │ barras horizontais (Comercial 1º)    │
├───────────────────────────────┼──────────────────────────────────────┤
│ Evolução semanal              │ Destino (barra 100% empilhada)       │
│ colunas = unidades            │ VENDAS | ATERRO | ARM40 | sem destino│
│ linha = % aterro              │                                      │
├───────────────────────────────┼──────────────────────────────────────┤
│ Top 10 clientes que devolvem  │ Qualidade do registro (alertas)      │
│ NFDs, unidades, motivo nº 1   │ "-" · DESCARTE→VENDAS · datas fora   │
└───────────────────────────────┴──────────────────────────────────────┘
```
Regras: 6 cartões no máximo na faixa de cima; sem pizza (barra 100% no lugar); números com separador de milhar; cada cartão com a fórmula do período; o bloco "Qualidade do registro" mostra o que ficou fora das somas (hoje 121 unidades), para ninguém ser enganado.
